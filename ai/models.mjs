import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {existsSync,statfsSync} from 'node:fs';

export const models=[
 {id:'8B',quant:'Q4_K_M',bytes:5027783488,ram:15000,free:7500,cores:8,vram:6400,rev:'6a569868d07d3bd59e8b97fb001bf8c0b254bb20',hash:'d98cdcbd03e17ce47681435b5150e34c1417f50b5c0019dd560e4882c5745785'},
 {id:'4B',quant:'Q4_K_M',bytes:2497280256,ram:11000,free:4500,cores:6,vram:3800,rev:'bc640142c66e1fdd12af0bd68f40445458f3869b',hash:'7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5'},
 {id:'1.7B',quant:'Q8_0',bytes:1834426016,ram:7000,free:3200,cores:4,vram:2900,rev:'90862c4b9d2787eaed51d12237eafdfe7c5f6077',hash:'061b54daade076b5d3362dac252678d17da8c68f07560be70818cace6590cb1a'},
 {id:'0.6B',quant:'Q8_0',bytes:639446688,ram:3400,free:1600,cores:1,vram:1600,rev:'23749fefcc72300e3a2ad315e1317431b06b590a',hash:'9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031'}
];
export function profile(dir,id='8B',backend='vulkan'){
 const m=models.find(x=>x.id===id);
 if(!m||!['cpu','vulkan'].includes(backend))throw Error('Повтори установку через Install-AI.cmd.');
 const file='Qwen3-'+id+'-'+m.quant+'.gguf';
 return {...m,backend,name:'Qwen3-'+id+' '+m.quant,modelFile:path.join(dir,'models',file),
  exe:path.join(dir,backend==='cpu'?'runtime-cpu':'runtime','llama-server.exe'),
  url:'https://huggingface.co/Qwen/Qwen3-'+id+'-GGUF/resolve/'+m.rev+'/'+file+'?download=true'};
}
export function select(dir,pc,cached=()=>false){
 for(const m of models){
  const gpu=pc.vram>=m.vram;
  if(pc.ram<m.ram||pc.free<(gpu?Math.min(m.free,2000):m.free)||(!gpu&&(m.id==='8B'||pc.cores<m.cores)))continue;
  const p=profile(dir,m.id,gpu?'vulkan':'cpu');
  const required=(cached(p.modelFile)?0:m.bytes)+600000000;
  if(pc.disk>=required)return {...p,required};
 }
 throw Error('Недостаточно ресурсов для ИИ. Нужно от 3400 МиБ ОЗУ, 1600 МиБ свободной памяти и 1,24 ГБ на диске. Закрой лишние программы и повтори установку. Дневник работает без ИИ.');
}
export function inspect(dir){
 let vram=0;
 try{
  const output=execFileSync(path.join(process.env.SystemRoot,'System32','nvidia-smi.exe'),['--query-gpu=memory.free','--format=csv,noheader,nounits'],{encoding:'utf8',timeout:5000,windowsHide:true,stdio:['ignore','pipe','ignore']});
  for(const line of output.trim().split(/\r?\n/))if(/^\d+$/.test(line))vram=Math.max(vram,Number(line));
 }catch{} // Unknown graphics drivers use the CPU build.
 while(!existsSync(dir)&&dir!==path.dirname(dir))dir=path.dirname(dir);
 const fs=statfsSync(dir);
 return {ram:Math.floor(os.totalmem()/1048576),free:Math.floor(os.freemem()/1048576),cores:os.availableParallelism(),vram,disk:fs.bavail*fs.bsize};
}
