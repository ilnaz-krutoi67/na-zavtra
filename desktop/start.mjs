import {launch} from '../ai/server.mjs';
import {fileURLToPath} from 'node:url'; import path from 'node:path'; import {existsSync,mkdirSync} from 'node:fs'; import {spawn} from 'node:child_process';
const here=path.dirname(fileURLToPath(import.meta.url)),url='http://127.0.0.1:19475/';
const args=process.argv.slice(2),lan=args.includes('--lan')?(args[args.indexOf('--lan')+1]?.startsWith('--')?true:args[args.indexOf('--lan')+1]||true):false;
if(+process.versions.node.split('.')[0]<22){console.error('Для «На завтра» нужен Node.js 22+');process.exit(1);}
let srv,stopping=false;async function stop(){if(stopping)return;stopping=true;await srv?.close();process.exit(0);}
try{srv=await launch({onLastWindow:args.includes('--no-window')||process.env.NAZAVTRA_NO_WINDOW==='1'?null:stop,assets:path.join(here,'..','app','src','main','assets'),lanAddress:lan});
 console.log('На завтра · Community — работает локально: '+url);
 if(lan)console.log(srv.lan?.listening?'Wi-Fi включён только на выбранном домашнем интерфейсе. Код — в Настройки.':'Wi-Fi отключён, далее доступен только ПК.');
 console.log('Для полного выхода нажми Ctrl+C. При обычном запуске закрытие последнего окна остановит ИИ и сервер.');
 process.on('SIGINT',stop);process.on('SIGTERM',stop);process.on('SIGHUP',stop);process.on('SIGBREAK',stop);
 if(process.env.NAZAVTRA_NO_WINDOW!=='1'&&!args.includes('--no-window')&&process.platform==='win32'){
  const paths=[process.env['ProgramFiles(x86)'],process.env.ProgramFiles,process.env.LOCALAPPDATA].filter(Boolean).map(d=>path.join(d,'Microsoft','Edge','Application','msedge.exe')),edge=paths.find(existsSync);
  if(edge){const profile=path.join(process.env.LOCALAPPDATA,'NaZavtraCommunity','DesktopProfile');mkdirSync(profile,{recursive:true});const app=spawn(edge,['--app='+url,'--user-data-dir='+profile,'--no-first-run'],{stdio:'ignore',windowsHide:false});app.on('error',()=>console.log('Не удалось открыть окно Edge. Открой '+url));}
  else console.log('Edge не найден. Открой адрес вручную в браузере: '+url);
 }
}catch(e){console.error(e.code==='EADDRINUSE'?'Порт 19475 занят. Останови предыдущий экземпляр «На завтра» и повтори запуск.':e.message);process.exit(1);}
