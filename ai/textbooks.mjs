import os from 'node:os';
import path from 'node:path';
import {open,readFile,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pipeline} from 'node:stream/promises';

// A private, fixed allow-list. Paths and URLs never come from the request.
// Only metadata is shipped. Local files must match the expected edition.
export const DOCUMENTS=Object.freeze({
  "social-9-medvedev": {
    "file": "social-9-medvedev-2026.pdf",
    "size": 41415729,
    "sha": "164886f7bb7a85751f50b497e9b5d43d264565c2f9160c1b5862065aae85d9b2",
    "pages": 243
  },
  "history-russia-9-medinsky": {
    "file": "history-russia-9-medinsky-2026.pdf",
    "size": 22955243,
    "sha": "f970cfc3e209822ed4d7a0619fc15bb1dac9f463c403ce24fa304832c07d617e",
    "pages": 384
  }
});
const prefix='window.NaZavtraTextbooks=';
const fail=(status,message)=>Object.assign(new Error(message),{status});

export function byteRange(value,total){
 if(value==null)return {start:0,end:total-1,partial:false};
 const m=/^bytes=(\d{0,16})-(\d{0,16})$/i.exec(value);
 if(!m||!(m[1]||m[2]))return null;
 const n=Number(m[1]),v=Number(m[2]);if(!Number.isSafeInteger(n)||!Number.isSafeInteger(v))return null;
 const start=m[1]?n:Math.max(total-v,0), end=m[1]?(m[2]?Math.min(v,total-1):total-1):total-1;
 return start>=0 && start<total && end>=start?{start,end,partial:true}:null;
}
export function createTextbooks({assets,bookFolder=path.join(os.homedir(),'.nazavtra-community','books'),documents=DOCUMENTS}){
 let catalogPromise; const known=new Map();
 function catalog(){return catalogPromise??=(async()=>{
   const raw=(await readFile(path.join(assets,'textbooks-catalog.js'),'utf8')).trim();if(!raw.startsWith(prefix)||!raw.endsWith(';'))throw Error('catalog');
   return JSON.parse(raw.slice(prefix.length,-1)).books;
 })().catch(e=>{catalogPromise=null;throw e;});}
 async function verified(id){
  if(!Object.hasOwn(documents,id))return null;const item=documents[id];let fh;
  try{
   const base=await realpath(bookFolder),expected=path.join(base,item.file),absolute=await realpath(expected);
   if(path.relative(base,absolute)!==item.file || !/^[a-z0-9-]+\.pdf$/.test(item.file))return null;
   fh=await open(absolute,'r');const stat=await fh.stat({bigint:true});
   if(!stat.isFile()||stat.size!==BigInt(item.size)){await fh.close();return null;}
   const sig=[absolute,stat.dev,stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].join('|');
   if(known.get(id)!==sig){
    const hash=createHash('sha256');const block=Buffer.allocUnsafe(128*1024);let off=0;
    while(off<item.size){const {bytesRead}=await fh.read(block,0,Math.min(block.length,item.size-off),off);if(!bytesRead)break;hash.update(block.subarray(0,bytesRead));off+=bytesRead;}
    if(off!==item.size||hash.digest('hex')!==item.sha){await fh.close();return null;}
    known.set(id,sig);
   }
   return {fh,item};
  }catch{if(fh)await fh.close().catch(()=>{});return null;}
 }
 return {
  list:async()=>({books:await Promise.all((await catalog()).map(async b=>{const f=await verified(b.id);if(f)await f.fh.close();return {...b,localPdf:!!f};}))}),
  serve:async(req,res,id)=>{
   const f=await verified(id);if(!f)throw fail(404,'Локальный PDF этого издания не найден.');
   const {fh,item}=f;try{
    const r=byteRange(req.headers.range,item.size);
    res.setHeader('Accept-Ranges','bytes');
    if(!r){res.writeHead(416,{'Content-Range':'bytes */'+item.size,'Content-Length':'0'});res.end();return;}
    res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition','inline; filename="'+item.file+'"');
    res.setHeader('Content-Length',r.end-r.start+1);if(r.partial)res.setHeader('Content-Range','bytes '+r.start+'-'+r.end+'/'+item.size);
    res.writeHead(r.partial?206:200);if(req.method==='HEAD'){res.end();return;}
    await pipeline(fh.createReadStream({start:r.start,end:r.end,autoClose:false}),res);
   }finally{await fh.close().catch(()=>{});}
  }
 };
}
