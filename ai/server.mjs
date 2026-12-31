import {createTextbooks} from './textbooks.mjs';
import http from 'node:http';import https from 'node:https'; import os from 'node:os';import net from 'node:net';import path from 'node:path';import {readFile,realpath,stat} from 'node:fs/promises';import {createReadStream} from 'node:fs';import {randomBytes,timingSafeEqual,X509Certificate} from 'node:crypto';import {spawnSync} from 'node:child_process';import {fileURLToPath,pathToFileURL} from 'node:url';import {makeEngine,failure,validate,validateChat} from './engine.mjs';
const here=path.dirname(fileURLToPath(import.meta.url));const types={'.mp3':'audio/mpeg','.mp4':'video/mp4','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.ico':'image/x-icon','.json':'application/json','.webmanifest':'application/manifest+json'};
export function private4(s){if(!net.isIPv4(s))return false;let [a,b]=s.split('.').map(Number);return a===10||(a===172&&b>=16&&b<=31)||(a===192&&b===168);}
export function pickAddress(v){const ips=[...new Set(Object.values(os.networkInterfaces()).flat().filter(i=>i&&i.family==='IPv4'&&!i.internal&&private4(i.address)).map(i=>i.address))];if(v&&v!==true&&ips.includes(v))return v;if((!v||v===true)&&ips.length===1)return ips[0];throw Error(ips.length?'Несколько локальных сетей. Укажи адрес домашнего Wi-Fi после --lan.':'Не найден домашний IPv4-адрес. Подключись к Wi-Fi.');}
export function secureEqual(a,b){if(typeof a!=='string'||typeof b!=='string')return false;let x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
async function readJson(req){if((req.headers['content-type']||'').split(';')[0].trim()!=='application/json')throw failure(415,'Требуется JSON.');if(Number(req.headers['content-length']||0)>20000)throw failure(413,'Текст слишком большой.');let n=0,buf=[];for await(const s of req){n+=s.length;if(n>20000)throw failure(413,'Текст слишком большой.');buf.push(s);}try{return JSON.parse(Buffer.concat(buf).toString('utf8'));}catch{throw failure(400,'Некорректный формат данных.');}}
export function movieRange(header,n){
 if(!n)return null;if(header===undefined)return [0,n-1];
 const m=/^bytes=([0-9]{0,15})-([0-9]{0,15})$/.exec(String(header).trim());if(!m||(!m[1]&&!m[2]))return null;
 if(!m[1])return +m[2]>0?[Math.max(0,n-Number(m[2])),n-1]:null;
 const start=+m[1],end=m[2]?Math.min(n-1,Number(m[2])):n-1;return start<n&&start<=end?[start,end]:null;
}
async function streamMovie(file,req,res){
 const n=(await stat(file)).size,h=req.headers.range,r=movieRange(h,n);res.setHeader('content-type',types[path.extname(file)]);res.setHeader('accept-ranges','bytes');
 if(!r){res.writeHead(416,{'content-range':'bytes */'+n});res.end();return;}
 const [start,end]=r;res.statusCode=h?206:200;if(h)res.setHeader('content-range','bytes '+start+'-'+end+'/'+n);
 res.setHeader('content-length',end-start+1);const stream=createReadStream(file,{start,end});res.on('close',()=>stream.destroy());stream.on('error',()=>res.destroy());stream.pipe(res);
}
export function handler({engine,assets,watchWindow,lan=false,host,token,routeInfo=()=>({lanEnabled:false}), textbooks=createTextbooks({assets})}){
 return async(req,res)=>{const send=(status,body)=>{if(res.headersSent||res.destroyed)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8'});res.end(JSON.stringify(body));};
 try{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('referrer-policy','no-referrer');res.setHeader('Cache-Control','no-store');res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=(), usb=()');
 res.setHeader('Cross-Origin-Opener-Policy','same-origin');
 res.setHeader('Cross-Origin-Resource-Policy','same-origin');
 let authority=typeof host==='function'?host():host;if(req.headers.host!==authority)throw failure(403,'Недопустимый адрес.');const origin='http://'+authority;
 if(lan){if(!token||req.headers.origin!==undefined||!secureEqual(req.headers.authorization,'Bearer '+token))throw failure(403,'Нужно подключить приложение к этому ПК.');}else if(['cross-site','same-site'].includes(req.headers['sec-fetch-site'])||(req.headers.origin!==undefined&&req.headers.origin!==origin))throw failure(403,'Открой приложение на этом компьютере.');
 if(!req.url?.startsWith('/')||req.url.startsWith('//'))throw failure(400,'Некорректный путь.');const u=new URL(req.url,'http://127.0.0.1');if(u.search)throw failure(400,'Параметры адреса не принимаются.');
 if(!lan&&u.pathname==='/api/window'&&req.method==='GET'){
  if(!watchWindow){res.writeHead(204);res.end();return;}
  if(req.headers.accept!=='text/event-stream')throw failure(403,'Открой окно приложения.');
  return watchWindow(res);
 }
 if(u.pathname==='/api/textbooks'&&req.method==='GET')return send(200,await textbooks.list());
 const book=/^\/api\/textbooks\/([a-z0-9-]{1,95})\/pdf$/.exec(u.pathname);
 if(book&&['GET','HEAD'].includes(req.method))return await textbooks.serve(req,res,book[1]);
 if(u.pathname==='/api/status'&&req.method==='GET'){const st=await engine.status();const info=lan?{lanEnabled:true}:routeInfo();if(req.headers['x-nazavtra-pair']!=='display')delete info.pairing;return send(200,{...st,...info});}
 if(!lan&&req.method==='POST'&&['/api/mode','/api/cancel'].includes(u.pathname)){if(req.headers.origin!==origin)throw failure(403,'Открой окно на ПК.');let j=await readJson(req);return send(200,u.pathname==='/api/mode'?{...await engine.mode(j?.paused),lanEnabled:routeInfo().lanEnabled}:await engine.cancel());}
 if(req.method==='POST'&&['/api/solve','/api/chat'].includes(u.pathname)){
  if(!lan&&req.headers.origin!==origin)throw failure(403,'Отправь запрос из окна приложения.');
  const chat=u.pathname==='/api/chat',data=(chat?validateChat:validate)(await readJson(req));
  if(res.destroyed)return;
  const controller=new AbortController();
  res.once('close',()=>{if(!res.writableFinished)controller.abort();});
  return send(200,await engine[chat?'chat':'solve'](data,controller.signal));
 }
 if(lan||req.method!=='GET'||u.pathname.startsWith('/api/'))throw failure(404,'Не найдено.');
 let relative=decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname).slice(1);if(!/^[a-zA-Z0-9._/-]+$/.test(relative)||relative.split('/').some(s=>s.startsWith('.')||!s)||!types[path.extname(relative)])throw failure(404,'Не найдено.');let base=await realpath(assets),file=await realpath(path.join(base,relative));if(!file.startsWith(base+path.sep))throw failure(404,'Не найдено.');if(['.mp4','.mp3'].includes(path.extname(file))){return await streamMovie(file,req,res);}let bytes=await readFile(file);
 const frames='frame-src https://open.spotify.com/embed/ https://music.yandex.ru/iframe/ https://w.soundcloud.com/player/ https://www.youtube.com/embed';
 // Only the desktop document may embed providers. Keep Android's bridge page frame-free.
 if(relative==='index.html')bytes=Buffer.from(bytes.toString('utf8').replace("frame-src 'none'",frames));
 res.setHeader('content-type',types[path.extname(file)]);res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; connect-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' blob:; "+frames+"; font-src 'self'; worker-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'");res.end(bytes);
 }catch(e){let s=e.status||(e.code==='ENOENT'?404:500);send(s,{error:e.status?e.message:(s===404?'Не найдено.':'Не удалось выполнить действие.')});}
 };
}
function certOptions(ip){if(process.platform!=='win32')throw Error('Для Wi-Fi требуется Windows и PowerShell 7 (или 5.1 с .NET 4.7.2+).');let r;for(const exe of [path.join(process.env.ProgramFiles,'PowerShell','7','pwsh.exe'),path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')]){r=spawnSync(exe,['-NoLogo','-NoProfile','-NonInteractive','-Command',`& { ${CERT_SCRIPT} }`],{env:{...process.env,NZ_CERT_IP:ip},encoding:'utf8',timeout:30000,windowsHide:true,maxBuffer:64000});if(!r.error&&r.status===0)break;}if(!r||r.status!==0)throw Error('Не удалось создать временный TLS-сертификат. Wi-Fi выключен.');let j=JSON.parse(r.stdout.trim().replace(/^\uFEFF/,''));let cert=new X509Certificate(Buffer.from(j.der,'base64'));if(cert.checkIP(ip)!==ip)throw Error('Не подтверждён локальный адрес сертификата.');return {tls:{pfx:Buffer.from(j.pfx,'base64'),passphrase:j.pass,minVersion:'TLSv1.2'},pin:cert.fingerprint256.replaceAll(':','').toLowerCase()};}
const CERT_SCRIPT=`$ErrorActionPreference='Stop'; $ip=[Net.IPAddress]::Parse($env:NZ_CERT_IP); $rsa=[Security.Cryptography.RSA]::Create(2048); $rq=[Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=NaZavtra Local',[Security.Cryptography.RSA]$rsa,[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pkcs1); $san=[Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new(); $san.AddIpAddress($ip); $rq.CertificateExtensions.Add($san.Build()); $cert=$rq.CreateSelfSigned([DateTimeOffset]::UtcNow.AddMinutes(-5),[DateTimeOffset]::UtcNow.AddDays(12)); $pass=[Guid]::NewGuid().ToString('N'); $pfx=[Convert]::ToBase64String($cert.Export([Security.Cryptography.X509Certificates.X509ContentType]::Pfx,$pass)); $der=[Convert]::ToBase64String($cert.Export([Security.Cryptography.X509Certificates.X509ContentType]::Cert)); @{pfx=$pfx;der=$der;pass=$pass}|ConvertTo-Json -Compress; $cert.Dispose();$rsa.Dispose()`;
function listen(s,p,h){return new Promise((ok,no)=>{s.once('error',no);s.listen(p,h,()=>{s.removeListener('error',no);ok();});});}
export async function launch({assets,port=19475,onLastWindow,lanAddress=false,lanPort=19476,engine,certificateFactory=certOptions}){engine ||= await makeEngine();let pairing=null,lan,desktop;let lanDetail='';
 let windows=0,exitTimer,closing=false;
 function watchWindow(res){
  clearTimeout(exitTimer);
  windows++;
  res.once('close',()=>{
   if(--windows===0&&!closing)exitTimer=setTimeout(onLastWindow,1500);
  });
  res.writeHead(200,{'content-type':'text/event-stream'});
  res.write('retry: 300\n: connected\n\n');
 }
 try{desktop=http.createServer({maxHeaderSize:8192,requestTimeout:30000,headersTimeout:12000},handler({engine,assets,watchWindow:onLastWindow?watchWindow:null,host:()=> '127.0.0.1:'+desktop.address().port,routeInfo:()=>({lanEnabled:!!pairing,lanDetail,...(pairing?{pairing}:{})})}));desktop.maxConnections=96;await listen(desktop,port,'127.0.0.1');
 if(lanAddress){try{const ip=pickAddress(lanAddress);const token=randomBytes(32).toString('base64url'),{tls,pin}=certificateFactory(ip);lan=https.createServer({...tls,maxHeaderSize:8192,requestTimeout:30000,headersTimeout:12000},handler({engine,assets,lan:true,token,host:()=>ip+':'+lan.address().port}));lan.maxConnections=24;await listen(lan,lanPort,ip);pairing='NZ2|https://'+ip+':'+lan.address().port+'|'+pin+'|'+token;}
 catch(e){lanDetail='Проверь адрес домашней сети и доступность порта подключения.';console.error('Wi-Fi выключен:',lanDetail);}}
 return {desktop,lan,close:async()=>{closing=true;clearTimeout(exitTimer);
 const servers=[desktop,lan].filter(s=>s?.listening).map(s=>new Promise(resolve=>{
  s.close(resolve);s.closeAllConnections();
 }));
 await Promise.all([engine.close?.(),...servers]);}};}catch(e){engine.close?.();throw e;}}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){let args=process.argv.slice(2),opt=k=>args[args.indexOf(k)+1];const p=args.includes('--port')?Number(opt('--port')):19475;if(!Number.isInteger(p)||p<1||p>65535){console.error('Неверный порт.');process.exit(1);}let srv;try{srv=await launch({assets:path.resolve(args.includes('--assets')?opt('--assets'):path.join(here,'..','app','src','main','assets')),port:p,lanAddress:args.includes('--lan')?(opt('--lan')&&!opt('--lan').startsWith('--')?opt('--lan'):true):false});console.log('На завтра: http://127.0.0.1:'+p+'/');for(let s of ['SIGINT','SIGTERM'])process.on(s,async()=>{await srv.close();process.exit(0);});}catch(e){console.error(e.code==='EADDRINUSE'?'Порт занят. Закрой предыдущий запуск приложения.':e.message);process.exit(1);}}
