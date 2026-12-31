import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';import os from 'node:os';import http from 'node:http';import {fileURLToPath} from 'node:url';
import {handler} from './server.mjs';import {createTextbooks,byteRange,DOCUMENTS} from './textbooks.mjs';
const assets=fileURLToPath(new URL('../app/src/main/assets/',import.meta.url));
test('catalogue is bundled offline and matches the ten photographed books',async()=>{
 const {books}=await createTextbooks({assets,bookFolder:path.join(os.tmpdir(),'nz-missing-folder-026')}).list();
 assert.equal(books.length,10);assert.equal(new Set(books.map(b=>b.isbn)).size,10);
 for(const b of books){assert.match(b.isbn,/^978-/);assert.equal(b.localPdf,false);assert.equal(new URL(b.officialUrl).protocol,'https:');assert.equal(new URL(b.solutionUrl).protocol,'https:');assert.ok(b.edition&&b.note);}
 assert.equal(Object.keys(DOCUMENTS).length,2);
});
test('byte ranges: full, partial, suffix and unsatisfiable',()=>{
 assert.deepEqual(byteRange(undefined,17),{start:0,end:16,partial:false});
 assert.deepEqual(byteRange('bytes=4-7',17),{start:4,end:7,partial:true});
 assert.deepEqual(byteRange('bytes=-3',17),{start:14,end:16,partial:true});
 assert.deepEqual(byteRange('bytes=8-',17),{start:8,end:16,partial:true});
 assert.equal(byteRange('bytes=20-30',17),null);assert.equal(byteRange('bytes=-0',17),null);
});
for(const lan of [false,true])test('book route with '+(lan?'paired client':'desktop origin'),async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'nz-books-test-'));let srv;
 const id='social-9-medvedev',body=Buffer.from('%PDF-1.6 original synthetic QA fixture\n%%EOF','utf8'),file='test-book.pdf';
 try{
  await writeFile(path.join(dir,file),body);
  const documents={[id]:{file,size:body.length,sha:createHash('sha256').update(body).digest('hex')}};
  const textbooks=createTextbooks({assets,bookFolder:dir,documents});
  srv=http.createServer(handler({engine:{},lan,host:()=> '127.0.0.1:'+srv.address().port,token:'synthetic-fixture-token',assets,textbooks}));
  await new Promise((ok,no)=>srv.listen(0,'127.0.0.1',ok).on('error',no));const base='http://127.0.0.1:'+srv.address().port;
  const get=(url,options={})=>fetch(base+url,{...options,headers:{...(lan?{authorization:'Bearer synthetic-fixture-token'}:{}),...options.headers}});
  let r=await get('/api/textbooks');assert.equal(r.status,200);assert.deepEqual((await r.json()).books.filter(b=>b.localPdf).map(b=>b.id),[id]);
  const pdf='/api/textbooks/'+id+'/pdf';r=await get(pdf);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'application/pdf');assert.deepEqual(Buffer.from(await r.arrayBuffer()),body);
  r=await get(pdf,{method:'HEAD'});assert.equal(r.headers.get('content-length'),String(body.length));assert.equal((await r.text()).length,0);
  r=await get(pdf,{headers:{range:'bytes=0-4'}});assert.equal(r.status,206);assert.equal(await r.text(),'%PDF-');assert.equal(r.headers.get('content-range'),'bytes 0-4/'+body.length);
  assert.equal((await get(pdf,{headers:{range:'bytes=900-1000'}})).status,416);
  if(lan){assert.equal((await fetch(base+pdf)).status,403);}else{assert.equal((await get('/api/textbooks',{headers:{origin:'https://example.org'}})).status,403);}
  assert.equal((await get('/api/textbooks/english-9-spotlight/pdf')).status,404);
  await writeFile(path.join(dir,file),Buffer.alloc(body.length,0));
  assert.equal((await get(pdf)).status,404);assert.equal((await (await get('/api/textbooks')).json()).books.some(b=>b.localPdf),false);
 }finally{if(srv){srv.closeAllConnections();await new Promise(r=>srv.close(r));}await rm(dir,{recursive:true,force:true,maxRetries:4});}
});
