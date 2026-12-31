(()=> {
 'use strict';
 const $=id=>document.getElementById(id),panel=$('playlistPanel'),links=window.PlaylistLinks,B=window.DiaryBridge;
 if(!panel)return;
 const key='nz-playlists-v1',limit=15,services={
  youtube:{title:'YouTube Music',placeholder:'https://music.youtube.com/playlist?list=…'},
  spotify:{title:'Spotify',placeholder:'https://open.spotify.com/playlist/…'},
  yandex:{title:'Яндекс Музыка',placeholder:'https://music.yandex.ru/users/…/playlists/…'},
  soundcloud:{title:'SoundCloud',placeholder:'https://soundcloud.com/…/sets/…'}
 };
 let active='spotify',rows=[],renameKey=null,confirmKey=null,storageFault=false;
 const cleanName=(v)=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,80):'';
 const serviceName=p=>services[p]?.title||'сервис';
 const known=p=>Object.prototype.hasOwnProperty.call(services,p);
 function say(txt,error=false){const e=$('playlistStatus');e.textContent=txt;e.dataset.error=String(error);}
 if(!links?.parse||!links?.open){$('playlistForm').querySelectorAll('input,button').forEach(e=>e.disabled=true);say('Плейлисты временно недоступны.',true);return;}
 function normalized(source){
  if(typeof source!=='string'||source.length>100000)return [];
  const data=JSON.parse(source);
  if(!Array.isArray(data))return [];
  const out=[],seen=new Set(),counts={spotify:0,yandex:0,soundcloud:0,youtube:0};
  for(const x of data.slice(0,100)){
   if(!x||!known(x.provider)||typeof x.url!=='string')continue;
   const p=links.parse(x.url);
   if(!p||p.provider!==x.provider||seen.has(p.key)||counts[p.provider]>=limit)continue;
   out.push({provider:p.provider,url:p.url,key:p.key,name:cleanName(x.name)||'Плейлист '+(counts[p.provider]+1)});
   seen.add(p.key);counts[p.provider]++;
  }
  return out;
 }
 try{
  if(B&&!B.playlistRead)throw Error();
  rows=normalized(B?B.playlistRead():localStorage.getItem(key)||'[]');
 }catch(_){storageFault=true;}
 function store(next){
  try{
   if(storageFault)throw Error();
   const raw=JSON.stringify(next.map(({provider,url,name})=>({provider,url,name})));
   if(B){if(!B.playlistWrite?.(raw))throw Error();}else localStorage.setItem(key,raw);
   rows=next;return true;
  }catch(_){say('Не удалось сохранить плейлисты. Проверь доступ к памяти устройства.',true);return false;}
 }
 const elem=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
 function button(label,cls,fn){const b=elem('button',cls,label);b.type='button';b.onclick=fn;return b;}
 function change(provider){
  if(!known(provider)||active===provider)return;
  active=provider;renameKey=null;confirmKey=null;$('playlistUrl').value='';$('playlistName').value='';$('playlistUrl').removeAttribute('aria-invalid');say('');render();
 }
 $('playlistProviders').querySelectorAll('button[data-provider]').forEach(b=>b.onclick=()=>change(b.dataset.provider));
 // Android hosts remote frames outside the WebView with DiaryBridge.
 if(!B){
  const player=elem('aside','playlist-player');
  player.hidden=true;
  const size=button('Свернуть','secondary',()=>{
   const compact=player.classList.toggle('compact');
   size.textContent=compact?'Развернуть':'Свернуть';
  });
  const close=button('Закрыть плеер','secondary',()=>{player.hidden=true;player.replaceChildren();document.body.classList.remove('has-player');});
  player.append(close);document.body.append(player);

  window.nzPlaylistPlayer=src=>{
   const frame=elem('iframe');
   frame.title='Музыкальный плеер';
   frame.setAttribute('sandbox','allow-scripts allow-same-origin');
   frame.allow='encrypted-media; autoplay';
   frame.referrerPolicy='strict-origin';
   frame.src=src;
   player.classList.remove('compact');size.textContent='Свернуть';
   player.replaceChildren(size,close,frame);
   player.hidden=false;document.body.classList.add('has-player');return true;
  };
 }
 function open(row){
  const check=links.parse(row.url);
  if(!check||check.provider!==row.provider||check.key!==row.key){say('Эта ссылка больше не поддерживается.',true);return;}
  try{
   if(check.short){say('Нужна полная ссылка soundcloud.com/…/sets/…',true);return;}
   window.nzStudyPause?.();
   const opened=links.open(check.url);
   say(opened?'Плеер '+serviceName(row.provider)+' · управление внутри приложения.':'Не удалось запустить плеер.',!opened);
  }catch(_){say('Не удалось загрузить плеер.',true);}
 }
 function renameForm(row){
  const f=elem('form','playlist-rename');f.noValidate=true;
  const label=elem('label','','Новое название'),input=elem('input','');input.type='text';input.value=row.name;input.maxLength=80;input.autocomplete='off';input.id='playlistRenameInput';label.htmlFor=input.id;label.append(input);
  const ok=button('Готово','',()=>{});ok.type='submit';const cancel=button('Отмена','',()=>{renameKey=null;render();});f.append(label,ok,cancel);
  f.onsubmit=e=>{e.preventDefault();const name=cleanName(input.value);if(!name){say('Введи новое название.',true);input.focus();return;}
   if(store(rows.map(x=>x.key===row.key?{...x,name}:x))){renameKey=null;render();say('Название сохранено.');}
  };return f;
 }
 function rowNode(row){
  const li=elem('li','playlist-row'),caption=elem('div','playlist-row-text'),actions=elem('div','playlist-row-actions');
  caption.append(elem('strong','playlist-row-name',row.name),elem('small','',serviceName(row.provider)+' · ссылка на плейлист'));
  actions.append(button('▶ Слушать','playlist-open',()=>open(row)),
   button('Переименовать','playlist-rename-button',()=>{renameKey=row.key;confirmKey=null;render();$('playlistRenameInput')?.focus();}),
   button(confirmKey===row.key?'Да, удалить':'Удалить','playlist-remove',()=>{
    if(confirmKey!==row.key){confirmKey=row.key;renameKey=null;render();say('Удалить сохранённую ссылку? Сам плейлист в сервисе останется.');return;}
    if(store(rows.filter(x=>x.key!==row.key))){confirmKey=null;renameKey=null;render();say('Ссылка удалена.');}
   }));
  if(confirmKey===row.key)actions.append(button('Отмена','playlist-cancel',()=>{confirmKey=null;render();say('Удаление отменено.');}));
  li.append(caption,actions);
  if(renameKey===row.key)li.append(renameForm(row));
  return li;
 }
 function render(){
  const mine=rows.filter(x=>x.provider===active);
  const disabled=mine.length>=limit||storageFault;
  for(const b of $('playlistProviders').querySelectorAll('button[data-provider]')){
   b.setAttribute('aria-pressed',String(b.dataset.provider===active));b.querySelector('.playlist-count').textContent=String(rows.filter(x=>x.provider===b.dataset.provider).length);
  }
  $('playlistServiceName').textContent=serviceName(active);$('playlistLimit').textContent=mine.length+' / '+limit;
  $('playlistUrl').placeholder=services[active].placeholder;
  $('playlistExample').textContent=disabled&&!storageFault?'Достигнут лимит. Удали ненужную ссылку, чтобы добавить новую.':'Скопируй ссылку на плейлист из '+serviceName(active)+'.';
  for(const e of $('playlistForm').querySelectorAll('input,button'))e.disabled=disabled;
  $('playlistEntries').replaceChildren(...mine.map(rowNode));$('playlistEmpty').hidden=!!mine.length;
  if(storageFault)say('Хранилище недоступно; сохранение отключено.',true);
 }
 $('playlistUrl').oninput=()=>{$('playlistUrl').removeAttribute('aria-invalid');say('');};
 $('playlistForm').onsubmit=e=>{
  e.preventDefault();if(storageFault)return;
  const p=links.parse($('playlistUrl').value);
  if(!p||!known(p.provider)){say('Нужна ссылка на плейлист из Spotify, Яндекс Музыки, YouTube Music или SoundCloud.',true);$('playlistUrl').setAttribute('aria-invalid','true');$('playlistUrl').focus();return;}
  if(p.short){say('Вставь полную ссылку soundcloud.com/…/sets/…',true);return;}
  if(p.provider!==active){active=p.provider;renameKey=null;confirmKey=null;render();}
  if(rows.some(x=>x.key===p.key)){say('Этот плейлист уже сохранён.',true);return;}
  const mine=rows.filter(x=>x.provider===active);
  if(mine.length>=limit){say('Можно сохранить до 15 плейлистов каждого сервиса.',true);return;}
  let name=cleanName($('playlistName').value),n=1;
  if(!name){while(mine.some(x=>x.name==='Плейлист '+n))n++;name='Плейлист '+n;}
  if(store([...rows,{provider:p.provider,url:p.url,key:p.key,name}])){
   $('playlistUrl').value='';$('playlistName').value='';$('playlistUrl').removeAttribute('aria-invalid');
   renameKey=null;confirmKey=null;render();say('Плейлист сохранён. Нажми «Слушать».');
  }
 };
 render();
})();
