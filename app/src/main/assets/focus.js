/* One local HTMLAudioElement. No stream URLs, remote services, analytics, timers or autoplay. */
(() => {
 'use strict';
 const $ = id => document.getElementById(id);
 if (!$('focusDesk')) return;
 const audio = new Audio(), bridge = window.DiaryBridge;
 const key = 'nz-study-mix-v1', builtin = {name:'Тихая орбита',src:'focus-study.mp3',mine:false};
 let track = builtin, objectUrl = '', revision = 0, pending = false, fault = '', loadingFile = false;
 let volume = 28, repeat = true;
 try {
  const x = JSON.parse(bridge?.studyMix ? bridge.studyMix() : localStorage.getItem(key) || '{}');
  if (Number.isInteger(x.volume) && x.volume >= 0 && x.volume <= 100) volume = x.volume;
  if (typeof x.repeat === 'boolean') repeat = x.repeat;
 } catch (_) {}
 audio.id='focusAudio'; audio.hidden=true; $('focusDesk').append(audio); audio.preload='none'; audio.volume=volume/100; audio.loop=repeat;
 // No 'src' is assigned until the user actually presses Play.
 function save(){
  try {if(bridge?.setStudyMix) bridge.setStudyMix(volume,repeat);
       else localStorage.setItem(key,JSON.stringify({volume,repeat}));} catch (_) {}
 }
 function render(){
  const playing = !audio.paused && !audio.ended, resumed = audio.currentTime > .05 && !audio.ended;
  $('focusName').textContent=track.name;
  $('focusPlay').textContent=playing || pending ? 'Ⅱ Пауза' : resumed ? '▶ Продолжить' : '▶ Включить музыку';
  const inline=document.querySelector('#list .study-lesson-toggle');
  if(inline){inline.textContent=playing||pending?'Ⅱ Пауза музыки':'♫ Включить музыку';inline.setAttribute('aria-pressed',String(playing||pending));}
  $('focusDefault').hidden=!track.mine;
  $('focusStatus').textContent=fault || (loadingFile ? 'Выбери аудиофайл на устройстве' : pending ? 'Начинаю воспроизведение…' : playing ? 'Играет' : audio.ended ? 'Трек закончился' : resumed ? 'На паузе' : track.mine ? 'Твой файл · только на этом устройстве' : 'Встроенная мелодия · без слов');
  $('focusMiniName').textContent=track.name;
  $('focusMini').hidden=!(playing || pending) || (document.documentElement.dataset.page || 'home') === 'home';
  $('focusLoop').setAttribute('aria-pressed',String(repeat));
  $('focusVolume').value=String(volume); $('focusPercent').value=volume+'%';
 }
 function pause(){
  ++revision; pending=false; audio.pause(); render();
 }
 function select(next){
  pause(); audio.removeAttribute('src'); audio.load();
  if(objectUrl) URL.revokeObjectURL(objectUrl); objectUrl='';
  track=next; if(next.src.startsWith('blob:')) objectUrl=next.src;
  loadingFile=false;fault='';render();
 }
 async function toggle(){
  if(!audio.paused || pending){pause();return;}
  const rev=++revision; pending=true;fault='';
  if(!audio.hasAttribute('src') || audio.error) audio.src=track.src;
  if(audio.ended) audio.currentTime=0;
  render();
  try{await audio.play();}
  catch(e){if(rev===revision && e?.name!=='AbortError') fault=track.mine?'Не удалось воспроизвести файл. Попробуй MP3 или WAV.':'Мелодия не открылась. Можно выбрать свой файл.';}
  finally{if(rev===revision){pending=false;render();}}
 }
 function safeName(s){return String(s||'Мой трек').replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,120)||'Мой трек';}
 $('focusPlay').onclick=toggle;
 $('focusMiniPause').onclick=pause;
 $('focusChoose').onclick=()=>{
  if(bridge?.chooseStudyMusic){
   loadingFile=true;fault='';render();
   try{bridge.chooseStudyMusic();}catch(_){loadingFile=false;fault='Не удалось открыть список аудиофайлов.';render();}
  } else $('focusFile').click();
 };
 $('focusFile').onchange=e=>{
  const f=e.currentTarget.files[0];e.currentTarget.value='';if(!f)return;
  if(!f.size || !(f.type.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|flac|opus)$/i.test(f.name))){
   fault='Выбери аудиофайл, например MP3 или WAV.';render();return;
  }
  select({name:safeName(f.name),src:URL.createObjectURL(f),mine:true});
 };
 window.nzStudyPicked=(id,name,error)=>{
  loadingFile=false;
  if(error){fault='Не удалось открыть этот аудиофайл. Попробуй MP3 или WAV.';render();return;}
  if(typeof id!=='string'||!/^([a-f0-9]{32})$/.test(id)){render();return;}
  select({name:safeName(name),src:'focus-local/'+id,mine:true});
 };
 $('focusDefault').onclick=()=>select(builtin);
 $('focusVolume').oninput=e=>{volume=Math.max(0,Math.min(100,Number(e.target.value)||0));audio.volume=volume/100;$('focusPercent').value=volume+'%';};
 $('focusVolume').onchange=save;
 $('focusLoop').onclick=()=>{repeat=!repeat;audio.loop=repeat;save();render();};
 audio.addEventListener('error',()=>{if(!audio.error||!audio.hasAttribute('src'))return;
  pending=false;fault=track.mine?'Не удалось воспроизвести файл. Попробуй MP3 или WAV.':'Мелодия не открылась. Можно выбрать свой файл.';render();
 });
 for(const evt of ['playing','pause','ended','loadedmetadata']) audio.addEventListener(evt,render);
 // Pause once on entry to gaming, never touch the model and never resume automatically.
 let game=document.documentElement.dataset.game==='on';
 new MutationObserver(()=>{const now=document.documentElement.dataset.game==='on';if(!game && now)pause();game=now;render();}).observe(document.documentElement,{attributes:true,attributeFilter:['data-game','data-page']});
 // Each expanded assignment gets the same player control, without duplicating playback.
 function attachLesson(){
  const open=document.querySelector('#list .lesson-body:not([hidden])');
  if(!open || !open.querySelector('.assignment') || open.querySelector('.study-lesson-toggle'))return;
  const foot=open.querySelector('.lesson-foot');if(!foot)return;
  const button=document.createElement('button');button.type='button';button.className='secondary study-lesson-toggle';
  button.onclick=toggle;foot.prepend(button);render();
 }
 new MutationObserver(attachLesson).observe($('list'),{childList:true});
 attachLesson();
 window.nzStudyPause=pause;
 window.addEventListener('pagehide',pause);
 // Android: no background playback service or unexpected resume after closing the app.
 if(bridge)document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
 render();
})();
