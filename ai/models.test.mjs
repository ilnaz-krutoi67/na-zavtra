import {test} from 'node:test';
import assert from 'node:assert/strict';
import {select,profile} from './models.mjs';
import {makeEngine} from './engine.mjs';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';

const pick=overrides=>select('test',{ram:16000,free:9000,cores:8,disk:9e9,vram:0,...overrides});
test('CPU selection respects RAM, CPU threads and disk budget',()=>{
 assert.equal(pick({}).id,'4B');
 assert.equal(pick({ram:7800}).id,'1.7B');
 assert.equal(pick({ram:3600,free:1600,cores:2}).id,'0.6B');
 assert.equal(pick({disk:1.3e9}).backend,'cpu');
 assert.equal(pick({cores:2}).id,'0.6B');
 assert.throws(()=>pick({free:1599}));
 assert.throws(()=>pick({disk:1e9}));
});
test('GPU budget and local cache',()=>{
 assert.equal(pick({vram:7200,free:2050}).id,'8B');
 assert.equal(pick({vram:3900}).id,'4B');
 assert.equal(pick({vram:3900}).backend,'vulkan');
 assert.equal(pick({vram:7200,disk:2.5e9}).id,'1.7B');
 assert.equal(select('test',{ram:16000,free:3000,cores:8,vram:7200,disk:7e8},()=>true).id,'8B');
 assert.throws(()=>profile('test','../invalid'));
 assert.throws(()=>profile('test','8B','other'));
});
test('engine reads selected profile and preserves legacy installations',async()=>{
 const stateDir=await mkdtemp(path.join(tmpdir(),'nz-profile-'));
 try{
  assert.equal((await makeEngine({stateDir})).status().model,'Qwen3-8B Q4_K_M');
  await writeFile(path.join(stateDir,'model.json'),JSON.stringify({id:'0.6B',backend:'cpu'}));
  assert.equal((await makeEngine({stateDir})).status().model,'Qwen3-0.6B Q8_0');
 }finally{await rm(stateDir,{recursive:true,maxRetries:3});}
});
