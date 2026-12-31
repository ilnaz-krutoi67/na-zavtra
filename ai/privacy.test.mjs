import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {launch} from './server.mjs';

test('Local profile rejects other sites and blocks sensitive browser permissions',async()=>{
 const app=await launch({assets:fileURLToPath(new URL('../app/src/main/assets/',import.meta.url)),port:0,engine:{status:async()=>({ready:false})}});
 try{
  const url='http://127.0.0.1:'+app.desktop.address().port;
  const response=await fetch(url);
  assert.equal(response.status,200);
  assert.match(response.headers.get('permissions-policy'),/microphone=\(\)/);
  assert.match(response.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  assert.equal(response.headers.get('cross-origin-opener-policy'),'same-origin');
  assert.match(await response.text(),/Конфиденциальность/);
  for(const site of ['same-site','cross-site']){
   const res=await fetch(url+'/api/status',{headers:{'Sec-Fetch-Site':site}});
   assert.equal(res.status,403);
  }
  assert.equal((await fetch(url+'/api/status',{headers:{Origin:'https://example.invalid'}})).status,403);
 }finally{await app.close();}
});

test('pairing code is omitted from routine status and mode responses',async()=>{
 const {handler}=await import('./server.mjs');
 const {createServer}=await import('node:http');
 const server=createServer(handler({
  host:()=> '127.0.0.1:'+server.address().port,
  engine:{status:()=>({}),mode:()=>({})},
  routeInfo:()=>({lanEnabled:true,pairing:'fixture'})
 }));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
  const status=async headers=>(await fetch(origin+'/api/status',{headers})).json();
  assert.equal((await status({})).pairing,undefined);
  assert.equal((await status({'X-NaZavtra-Pair':'display'})).pairing,'fixture');
  const mode=await fetch(origin+'/api/mode',{method:'POST',headers:{origin,'content-type':'application/json'},body:'{"paused":true}'});
  assert.equal(mode.status,200);
  assert.equal((await mode.json()).pairing,undefined);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
