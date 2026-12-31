import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,chmod,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {validateChat,normalizeChatCompletion,makeEngine,MODEL,CHAT_LIMITS} from './engine.mjs';
import {handler,launch} from './server.mjs';

const user=content=>({role:'user',content}),assistant=content=>({role:'assistant',content});
const invalid=[[{role:'system',content:'x'}],[assistant('x')],[user('x'),assistant('y')],[user('x'),user('y'),user('z')],[user(' ')],[user('x'.repeat(1501))],[user('a'),assistant('x'.repeat(2501)),user('b')],[user('x'.repeat(1500)),assistant('x'.repeat(2500)),user('x')],[user('漢'.repeat(1500)),assistant('漢'.repeat(1600)),user('漢'.repeat(500))],Array.from({length:15},(_,i)=>(i%2?assistant:user)('x'))];
test('chat role and size limits: valid ordered context, trimming, no extra fields forwarded',()=>{
 const messages=[user('  Скажи привет  '),assistant('Привет'),{role:'user',content:'А теперь пока',metadata:'do not send'}];
 assert.deepEqual(validateChat({messages}),{messages:[user('Скажи привет'),assistant('Привет'),user('А теперь пока')]});
 assert.equal(CHAT_LIMITS.total,4000);
 for(const messages of invalid)assert.throws(()=>validateChat({messages}),e=>e.status===400);
 for(const bad of [{},{messages:[]},null,{messages:[null]},{messages:[]},{messages:[{role:'user',content:7}]}])assert.throws(()=>validateChat(bad),e=>e.status===400);
});

test('chat completion returns only final text and rejects empty, unfinished or oversized outputs',()=>{
 const wrap=(content,finish_reason='stop')=>({choices:[{finish_reason,message:{content,reasoning_content:'never expose'}}]});
 assert.deepEqual(normalizeChatCompletion(wrap('<think>Синтетическое рассуждение</think>\nГотовый ответ')), {answer:'Готовый ответ',model:MODEL});
 assert.equal(normalizeChatCompletion(wrap('hidden without start</think>Visible')).answer,'Visible');
 for(const bad of [wrap('<think>не готово'),wrap('   '),wrap('a'.repeat(12001)),wrap('partial','length'),{},wrap(null)])assert.throws(()=>normalizeChatCompletion(bad),e=>e.status===502);
});

test('desktop route checks origin and body before passing bounded chat to shared engine',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'nz-chat-route-'));await writeFile(path.join(tmp,'index.html'),'<!doctype html>');
 let received=[];const stub={status:()=>({ready:true}),chat:async body=>{received.push(body);return {answer:'fixture response',model:'synthetic test fixture'};},close:async()=>{}};
 const app=await launch({assets:tmp,port:0,engine:stub}),url='http://127.0.0.1:'+app.desktop.address().port;
 const messages=[user('Первый'),assistant('Второй'),user('Третий')],post=(body,headers={origin:url,'content-type':'application/json'})=>fetch(url+'/api/chat',{method:'POST',headers,body});
 try{
  let r=await post(JSON.stringify({messages}));assert.equal(r.status,200);assert.equal((await r.json()).answer,'fixture response');assert.deepEqual(received,[{messages}]);assert.equal(r.headers.get('cache-control'),'no-store');
  for(const headers of [{'content-type':'application/json'},{origin:'https://example.invalid','content-type':'application/json'},{origin:url,'content-type':'application/json','sec-fetch-site':'cross-site'}])assert.equal((await post(JSON.stringify({messages}),headers)).status,403);
  assert.equal((await post('{}',{origin:url,'content-type':'text/plain'})).status,415);
  assert.equal((await post('{')).status,400);
  assert.equal((await post(JSON.stringify({messages:[user('x'.repeat(21000))]}))).status,413);
  assert.equal((await post(JSON.stringify({messages:[assistant('forbidden')]}))).status,400);
  assert.equal((await fetch(url+'/api/chat')).status,404);assert.equal(received.length,1);
 }finally{await app.close();await rm(tmp,{recursive:true,force:true,maxRetries:4});}
});

test('LAN handler requires token, denies browser Origin and remote mode/cancel, allows only validated chat',async()=>{
 // Isolated loopback HTTP fixture exercises handler authorization; production LAN transport is HTTPS.
 let received=[];const engine={status:()=>({ready:true}),chat:async body=>{received.push(body);return {answer:'fixture',model:'synthetic'};},mode:()=>{throw Error('must not reach mode');},cancel:()=>{throw Error('must not reach cancel');}};
 const token='test-token-only';const server=http.createServer(handler({engine,lan:true,token,host:()=> '127.0.0.1:'+server.address().port}));
 await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok)});
 const url='http://127.0.0.1:'+server.address().port,body={messages:[user('Проверка')]};
 const req=(route='/api/chat',headers={},data=body)=>fetch(url+route,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(data)});
 try{
  assert.equal((await req()).status,403);assert.equal((await req('/api/chat',{authorization:'Bearer wrong'})).status,403);
  assert.equal((await req('/api/chat',{authorization:'Bearer '+token,origin:url})).status,403);
  assert.equal((await req('/api/chat',{authorization:'Bearer '+token},{messages:[{role:'system',content:'x'}]})).status,400);
  const auth={authorization:'Bearer '+token};assert.equal((await(await req('/api/chat',auth)).json()).answer,'fixture');assert.deepEqual(received,[body]);
  assert.equal((await req('/api/mode',auth,{paused:false})).status,404);assert.equal((await req('/api/cancel',auth,{})).status,404);assert.equal(received.length,1);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});

test('chat when local model not installed or paused does not launch a runtime',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'nz-chat-missing-'));const e=await makeEngine({installedCheck:()=>false,stateDir:tmp});
 try{await assert.rejects(e.chat({messages:[user('Привет')]}),x=>x.status===503);assert.equal(e.status().engineLoaded,false);assert.equal(e.status().busy,false);
 await e.mode(true);await assert.rejects(e.chat({messages:[user('Привет')]}),x=>x.status===409);assert.equal(e.status().engineLoaded,false);assert.equal(e.status().busy,false);assert.equal(JSON.parse(await readFile(path.join(tmp,'settings.json'))).paused,true);
 }finally{await e.close();await rm(tmp,{recursive:true,force:true})}
});

test('synthetic runtime: contextual request ordering, plain text, shared busy/cancel/pause and process cleanup', async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'nz-chat-fixture-')),file=path.join(tmp,'fixture.cjs'),pidFile=path.join(tmp,'pid'),mark=path.join(tmp,'seen');
 const script=`#!/usr/bin/env node
const h=require('node:http'), fs=require('node:fs'),path=require('node:path');
const get=k=>process.argv[process.argv.indexOf(k)+1];fs.writeFileSync(path.join(__dirname,'pid'),String(process.pid));
h.createServer((q,s)=>{if(q.headers.authorization!=='Bearer '+process.env.LLAMA_API_KEY){s.writeHead(403);return s.end();}
if(q.url==='/health')return s.end('{}');let b='';q.on('data',x=>b+=x);q.on('end',()=>{let x=JSON.parse(b),m=x.messages,last=m[m.length-1].content;
fs.writeFileSync(path.join(__dirname,'seen'),'1');
if(last.includes('WAIT'))return;
if(last.includes('FAIL')){s.writeHead(500);return s.end('{}');}
if(last.includes('PARTIAL'))return s.end(JSON.stringify({choices:[{finish_reason:'length',message:{content:'partial'}}]}));
if(x.response_format){if(x.response_format.type!=='json_schema')return s.end('{}');return s.end(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify({status:'solved',answer:'synthetic homework',explanation:'fixture'})}}]}));}
if(m[0].role!=='system'||!m[0].content.includes('школьный помощник')||x.chat_template_kwargs.enable_thinking!==false)return s.end('{}');
const roles=m.slice(1).map(z=>z.role).join(',');const context=m.slice(1).map(z=>z.content).join(' → ');
s.end(JSON.stringify({choices:[{finish_reason:'stop',message:{reasoning_content:'synthetic hidden',content:'<think>fixture hidden</think>'+roles+': '+context}}]}));});}).listen(Number(get('--port')),'127.0.0.1');
`;
 await writeFile(file,script);await chmod(file,0o700);
 const e=await makeEngine({installedCheck:()=>true,stateDir:tmp,enginePath:process.execPath,engineArgs:[file],modelPath:'stub'});
 const dead=async()=>{let pid=Number(await readFile(pidFile));assert.throws(()=>process.kill(pid,0));assert.equal(e.status().engineLoaded,false);assert.equal(e.status().busy,false)};
 const waitSeen=async()=>{for(let i=0;i<60&&!existsSync(mark);i++)await new Promise(r=>setTimeout(r,50));assert.ok(existsSync(mark),'fixture received generation input')};
 const resetMark=()=>rm(mark,{force:true});
 try{
  assert.equal(existsSync(pidFile),false,'no process at engine creation');
  assert.equal((await e.chat({messages:[user('Запомни: синтетический факт 17'),assistant('Запомнил'),user('Какое число?')]})).answer,'user,assistant,user: Запомни: синтетический факт 17 → Запомнил → Какое число?');await dead();
  assert.equal((await e.solve({subject:'Тест',homework:'Синтетическое задание'})).answer,'synthetic homework');await dead();
  await resetMark();let pending=e.chat({messages:[user('WAIT')]});let rejected=assert.rejects(pending,x=>x.status===409);await waitSeen();assert.equal(e.status().busy,true);
  await assert.rejects(e.solve({subject:'Тест',homework:'Синтетическое задание'}),x=>x.status===429);
  await assert.rejects(e.chat({messages:[user('Другое сообщение')]}),x=>x.status===429);
  assert.equal((await e.cancel()).cancelled,true);await rejected;await dead();
  await resetMark();pending=e.solve({subject:'Тест',homework:'WAIT синтетическое'});rejected=assert.rejects(pending,x=>x.status===409);await waitSeen();await assert.rejects(e.chat({messages:[user('Другое сообщение')]}),x=>x.status===429);
  await e.mode(true);await rejected;await dead();assert.equal(e.status().paused,true);await assert.rejects(e.chat({messages:[user('Проверка')]}),x=>x.status===409);
  await e.mode(false);
  await resetMark();
  const controller=new AbortController();
  pending=e.chat({messages:[user('WAIT')]},controller.signal);
  rejected=assert.rejects(pending,x=>x.status===409);
  await waitSeen();controller.abort();await rejected;await dead();
  for(const question of ['FAIL','PARTIAL']){await assert.rejects(e.chat({messages:[user(question)]}),x=>x.status===502);await dead()}
  assert.equal((await e.chat({messages:[user('Привет')]})).answer,'user: Привет');await dead();
 }finally{await e.close();await rm(tmp,{recursive:true,force:true})}
});
