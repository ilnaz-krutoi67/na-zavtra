import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {launch} from './server.mjs';

test('disconnect cancels only the generation bound to that request', {timeout:5000}, async()=>{
 let started;
 const ready=new Promise(r=>started=r);
 const engine={chat:async(_,signal)=>{
  started(signal);
  await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));
  return {};
 }};
 const app=await launch({port:0,engine});
 const origin='http://127.0.0.1:'+app.desktop.address().port;
 const controller=new AbortController();
 try{
  const request=fetch(origin+'/api/chat',{method:'POST',signal:controller.signal,headers:{origin,'content-type':'application/json'},body:JSON.stringify({messages:[{role:'user',content:'Тест'}]})}).catch(e=>e);
  const signal=await ready;
  assert.ok(signal instanceof AbortSignal);
  assert.equal(signal.aborted,false);
  controller.abort();
  await request;
  for(let i=0;i<50&&!signal.aborted;i++)await delay(20);
  assert.ok(signal.aborted);
 }finally{await app.close();}
});

test('only closing the last desktop window ends the session, reload is safe',{timeout:9000},async()=>{
 let exits=0;
 const app=await launch({port:0,engine:{},onLastWindow:()=>exits++});
 const url='http://127.0.0.1:'+app.desktop.address().port+'/api/window';
 const open=()=>fetch(url,{headers:{accept:'text/event-stream'}});
 try{
  assert.equal((await fetch(url)).status,403);
  const a=await open(),b=await open();
  assert.equal(a.status,200);
  await a.body.cancel();await delay(1700);
  assert.equal(exits,0);
  await b.body.cancel();await delay(150);
  const c=await open();await delay(1700);
  assert.equal(exits,0);
  await c.body.cancel();await delay(1900);
  assert.equal(exits,1);
 }finally{await app.close();}
});
