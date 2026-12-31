import path from 'node:path';import {mkdir,rename,readdir,mkdtemp,unlink} from 'node:fs/promises';import {createReadStream,existsSync} from 'node:fs';import {createHash} from 'node:crypto';import {spawn} from 'node:child_process';import {createInterface} from 'node:readline/promises';import {DIR} from './engine.mjs';import {inspect,select} from './models.mjs';import {writeFile} from 'node:fs/promises';
const system=name=>path.join(process.env.SystemRoot,'System32',name);
async function hash(p){let h=createHash('sha256');for await(const s of createReadStream(p))h.update(s);return h.digest('hex');}
function run(cmd,args,out=false){return new Promise((ok,no)=>{let buf='';let p=spawn(cmd,args,{windowsHide:true,stdio:out?['ignore','pipe','inherit']:'inherit'});if(out)p.stdout.on('data',s=>buf+=s);p.on('error',no);p.on('exit',c=>c===0?ok(buf):no(Error('Команда '+cmd+' завершилась с кодом '+c)));});}
async function download(url,to,sum){if(existsSync(to)){if(await hash(to)===sum)return;throw Error('Существующий файл не прошёл проверку, не перезаписываю: '+to);}let tmp=to+'.part';try{await run(system('curl.exe'),['--disable','--proto','=https','--proto-redir','=https','--tlsv1.2','--fail','--location','--retry','2','--connect-timeout','20','--continue-at','-','--output',tmp,url]);}catch{console.log('Пробую системное сетевое подключение Windows…');const script="$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue';Invoke-WebRequest -UseBasicParsing -Uri $env:NZ_DOWNLOAD_URL -OutFile $env:NZ_DOWNLOAD_FILE";let rc=await new Promise((ok,no)=>{let p=spawn(system('WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-Command',script],{stdio:'inherit',env:{...process.env,NZ_DOWNLOAD_URL:url,NZ_DOWNLOAD_FILE:tmp}});p.on('error',no);p.on('exit',ok);});if(rc!==0)throw Error('Не удалось скачать файл по сети.');}if(await hash(tmp)!==sum){await unlink(tmp);throw Error('Не совпала контрольная сумма. Непроверенный файл не использован.');}await rename(tmp,to);}
async function scan(dir){let list=[];for(const item of await readdir(dir,{withFileTypes:true})){let q=path.join(dir,item.name);if(item.isDirectory())list.push(...await scan(q));else if(item.isFile()&&item.name.toLowerCase()==='llama-server.exe')list.push(q);}return list;}
async function main(){if(process.platform!=='win32'||process.arch!=='x64')throw Error('Нужна Windows x64.');
 const pc=inspect(DIR),selected=select(DIR,pc,existsSync);
 const {id,backend,exe,modelFile,url:mUrl,hash:mHash}=selected;
 const archive='llama-b11193-bin-win-'+backend+'-x64.zip';
 const rUrl='https://github.com/ggml-org/llama.cpp/releases/download/b11193/'+archive;
 const rHash=backend==='cpu'?'1110e183589e0e2ac5b365fb5c3c4a7e149e0760c1989cac18ee426b08e5813a':'a106346b30d79883626bd9cf9f0d787ff949eeaf3feaf6a4f31d41a2ecf9086b';
 console.log('Потоков CPU: '+pc.cores+' · ОЗУ свободно: '+pc.free+' из '+pc.ram+' МиБ · Диск: '+Math.floor(pc.disk/1e9)+' ГБ');
 console.log(pc.vram?'Свободно на NVIDIA: '+pc.vram+' МиБ':'Память NVIDIA не определена. Используем процессор.');
 console.log('ВНИМАНИЕ! Выбраны '+selected.name+' ('+(selected.bytes/1e9).toFixed(2)+' ГБ, Hugging Face) и llama.cpp '+backend+' (GitHub).');
 console.log('Нужно '+(Math.ceil(selected.required/1e7)/100).toFixed(2)+' ГБ на диске. Скачиваются только отсутствующие файлы. Дневник работает и без ИИ.');
 const rl=createInterface({input:process.stdin,output:process.stdout});let ok=await rl.question('Скачать и установить ИИ? [да/N, Enter — отмена]: ');rl.close();if(!/^(?:y|yes|да)$/i.test(ok.trim()))return;
 await mkdir(DIR,{recursive:true});await mkdir(path.dirname(modelFile),{recursive:true});const zip=path.join(DIR,archive);await download(rUrl,zip,rHash);if(!existsSync(exe)){let tmp=await mkdtemp(path.join(DIR,'unpack-'));let entries=(await run(system('tar.exe'),['-tf',zip],true)).split(/\r?\n/).filter(Boolean);if(entries.some(e=>/^[\/\\]|:/.test(e)||e.split(/[\/\\]/).includes('..')))throw Error('Неожиданные пути архива.');await run(system('tar.exe'),['-xf',zip,'-C',tmp]);let hits=await scan(tmp);if(hits.length!==1)throw Error('Не найден исполняемый файл движка.');await rename(path.dirname(hits[0]),path.dirname(exe));}
 await download(mUrl,modelFile,mHash);
 const config=path.join(DIR,'model.json'),tmp=config+'.'+process.pid+'.tmp';
 await writeFile(tmp,JSON.stringify({id,backend}),{flag:'wx'});
 await rename(tmp,config);
 console.log('Готово. SHA-256 проверен. Перезапусти дневник для работы с '+selected.name);}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
