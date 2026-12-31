/* Local-only conversation UI. The explicitly composed bounded transcript is the
   entire request; school records, pairing code and other chats never enter it. */
(function(){
'use strict';
const $=id=>document.getElementById(id),KEY='nazavtra-chat-v1',MAX_CHATS=16,MAX_MESSAGES=100,MAX_STORE=500000,MAX_USER=1500,MAX_REPLY=16000;
const id=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const blank=()=>({id:id(),title:'Новый диалог',updated:Date.now(),messages:[]});
const copy=x=>JSON.parse(JSON.stringify(x));
function node(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
function validate(raw){
 if(!raw){const t=blank();return {version:1,active:t.id,threads:[t]};}
 if(typeof raw!=='string'||raw.length>MAX_STORE)throw Error('История слишком большая.');
 const x=JSON.parse(raw);
 if(x.version!==1||!Array.isArray(x.threads)||!x.threads.length||x.threads.length>MAX_CHATS)throw Error('Некорректная история.');
 const ids=new Set();
 for(const t of x.threads){
  if(typeof t.id!=='string'||!/^[a-zA-Z0-9_-]{4,80}$/.test(t.id)||ids.has(t.id)||typeof t.title!=='string'||!t.title.trim()||t.title.length>80||!Number.isFinite(t.updated)||!Array.isArray(t.messages)||t.messages.length>MAX_MESSAGES)throw Error('Некорректный диалог.');
  ids.add(t.id);
  for(const m of t.messages)if(!['user','assistant'].includes(m.role)||typeof m.content!=='string'||!m.content.trim()||m.content.length>(m.role==='user'?MAX_USER:MAX_REPLY)||!Number.isFinite(m.at)||(m.model!==undefined&&(typeof m.model!=='string'||m.model.length>160)))throw Error('Некорректное сообщение.');
 }
 if(!ids.has(x.active))throw Error('Диалог не найден.');
 return x;
}
const utf8=s=>new TextEncoder().encode(s).length;
function context(messages){
 const latest=messages[messages.length-1];
 if(!latest||latest.role!=='user')throw Error('Нет вопроса.');
 let out=[{role:'user',content:latest.content.trim()}];
 for(let i=messages.length-2;i>0;i--){
  if(messages[i].role!=='assistant'||messages[i-1].role!=='user')continue;
  const pair=[{role:'user',content:messages[i-1].content.trim()},{role:'assistant',content:messages[i].content.trim().slice(0,2500)}],next=pair.concat(out);
  if(next.length>13||next.reduce((n,m)=>n+m.content.length,0)>4000||next.reduce((n,m)=>n+utf8(m.content),0)>10000||utf8(JSON.stringify({messages:next}))>19000)break;
  out=next;i--;
 }
 return out;
}
function create({B,isPc,api,checkAi,notify,getState,onChange}){
 let state,storageFault=false,pending=null,feedback='',kind='normal',opened=false;const drafts=new Map();
 try{state=validate(B?B.chatRead():localStorage.getItem(KEY));}catch(e){const t=blank();state={version:1,active:t.id,threads:[t]};storageFault=true;feedback='Не удалось открыть локальную историю. Она не будет перезаписана.';kind='error';}
 const current=()=>state.threads.find(t=>t.id===state.active);
 const threadById=k=>state.threads.find(t=>t.id===k);
 const last=t=>t.messages[t.messages.length-1];
 function setFeedback(t,k='normal'){feedback=String(t||'').slice(0,450);kind=k;showFeedback();}
 function showFeedback(){const e=$('chatFeedback');e.hidden=!feedback;e.textContent=feedback;e.dataset.kind=kind;}
 function store(next){
  try{const raw=JSON.stringify(next);if(storageFault||raw.length>MAX_STORE||next.threads.length>MAX_CHATS)throw Error('Хранилище переполнено.');
   if(B){if(!B.chatWrite(raw))throw Error('Ошибка сохранения.');}else localStorage.setItem(KEY,raw);
   state=next;return true;
  }catch(e){setFeedback(storageFault?'Локальная история недоступна, она не изменена.':'Не удалось сохранить сообщение. Освободи место или удали ненужный диалог.','error');return false;}
 }
 function newThread(){
  if(storageFault)return;
  const empty=state.threads.find(t=>!t.messages.length);
  if(empty){select(empty.id);$('chatInput').focus();return;}
  if(state.threads.length>=MAX_CHATS){setFeedback('Можно хранить 16 диалогов. Удали ненужный, чтобы создать новый.','error');return;}
  const t=blank(),next=copy(state);next.active=t.id;next.threads.unshift(t);drafts.set(state.active,$('chatInput').value);if(store(next)){setFeedback('');$('chatInput').value='';render(true);$('chatInput').focus();}
 }
 function select(k){if(state.active===k)return;drafts.set(state.active,$('chatInput').value);const next=copy(state);next.active=k;if(store(next)){setFeedback('');$('chatInput').value=drafts.get(k)||'';render(true);}}
 function remove(){
  const t=current();if(storageFault||pending&&pending.thread===t.id)return;
  if(!confirm('Удалить диалог «'+t.title+'»? Его сообщения будут удалены только с этого устройства. Расписание и другие диалоги останутся.'))return;
  const next=copy(state);next.threads=next.threads.filter(x=>x.id!==t.id);if(!next.threads.length)next.threads=[blank()];next.active=next.threads[0].id;
  if(store(next)){drafts.delete(t.id);setFeedback('Диалог удалён.');$('chatInput').value=drafts.get(state.active)||'';render(true);}
 }
 function timestamp(x){try{return new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit'}).format(new Date(x));}catch(_){return '';}}
 function sidebar(){
  const box=$('chatThreads');box.replaceChildren();
  for(const t of [...state.threads].sort((a,b)=>b.updated-a.updated)){
   const btn=node('button','chat-thread');btn.type='button';const selected=t.id===state.active;btn.classList.toggle('selected',selected);if(selected)btn.setAttribute('aria-current','true');
   btn.append(node('span','thread-title',t.title),node('small','thread-meta',t.messages.length?t.messages.length+' сообщ.':'Пустой диалог'));btn.onclick=()=>select(t.id);box.append(btn);
  }
  $('chatTitle').textContent=current().title;
 }
 function renderLog(scroll=false){
  const t=current(),log=$('chatLog');log.replaceChildren();
  if(!t.messages.length){const empty=node('div','chat-welcome'),sig=node('div','chat-orbit');sig.setAttribute('aria-hidden','true');empty.append(sig,node('h2','','Что разберём?'),node('p','','Напиши вопрос или выбери пример ниже.'));log.append(empty);}
  else for(const m of t.messages){const bubble=node('article','chat-message '+m.role),label=node('div','chat-msg-meta');label.append(node('b','',m.role==='user'?'Ты':'Локальный ИИ'),node('time','',timestamp(m.at)));bubble.append(label,node('p','chat-text',m.content));log.append(bubble);}
  if(pending&&pending.thread===t.id&&!pending.cancelled){const bubble=node('article','chat-message assistant waiting');bubble.append(node('div','chat-msg-meta','Локальный ИИ'),node('p','chat-text',pending.sent?'Думаю… Модель отвечает на твоём ПК.':'Проверяю доступность локальной модели…'));log.append(bubble);}
  if(scroll)requestAnimationFrame(()=>{log.scrollTop=log.scrollHeight;});
  $('chatIdeas').hidden=!!t.messages.length||!!pending;
 }
 function render(scroll=false){sidebar();renderLog(scroll);update();}
 function availability(){const g=getState(),a=g.ai||{};if(storageFault)return{ok:false,label:'История недоступна',detail:'Локальная переписка не будет перезаписана.',style:'error'};
  if(g.phoneOff)return{ok:false,label:'На телефоне выключен ИИ',detail:'Включи клавишу питания, чтобы разрешить запросы.',style:'off'};
  if(a.paused||g.modePending)return{ok:false,label:'Режим игры / пауза',detail:'Включи локальный ИИ на ПК. Новые запросы не выполняются.',style:'off'};
  if(a.connectionError)return{ok:false,label:'ПК недоступен',detail:'Запусти приложение на ПК и проверь Wi-Fi и сопряжение в настройках.',style:'off'};
  if(a.installed===false)return{ok:false,label:'Модель не установлена',detail:'На ПК запусти Install-AI.cmd и проверь ИИ.',style:'off'};
  if(g.homeBusy||a.busy&&!pending)return{ok:false,label:'Локальный ИИ занят',detail:'Дождись завершения другого запроса и нажми «Проверить ИИ».',style:'busy'};
  if(!a.ready)return{ok:false,label:'ИИ недоступен',detail:'Проверь, что модель готова и ПК работает.',style:'off'};
  return{ok:!g.blocked,label:'Можно общаться',detail:'Модель запустится только для твоего сообщения.',style:'ready'};
 }
 function update(){
  const g=getState(),av=availability();
  if(pending&&(g.epoch!==pending.epoch||g.phoneOff||g.ai?.paused)&&!pending.cancelled){pending.cancelled=true;setFeedback('Запрос остановлен настройкой ИИ. Сохранённый вопрос можно повторить после включения.','normal');renderLog(false);}
  let label=av.label,detail=av.detail,style=av.style;
  if(pending){label=pending.cancelled?'Ожидаю завершения':'ИИ отвечает';detail=pending.cancelled?(B?'Телефон больше не ждёт ответ. ПК может завершить ранее отправленный запрос.':'Остановка локального запроса.'):pending.sent?'Локальная модель выполняет запрос.':'Проверка соединения…';style=pending.cancelled?'off':'busy';}
  $('chatStatus').textContent=label;$('chatStatusDetail').textContent=detail;$('chatStatusDot').dataset.state=style;
  $('chatSend').disabled=!!pending||!av.ok||!$('chatInput').value.trim()||storageFault||current().messages.length>=MAX_MESSAGES;
  $('chatCheck').disabled=!!pending;
  const l=last(current());$('chatRetry').hidden=!!pending||!l||l.role!=='user';$('chatRetry').disabled=!av.ok||storageFault||current().messages.length>=MAX_MESSAGES;
  $('chatStop').hidden=!pending||pending.cancelled;$('chatStop').textContent=isPc?'Остановить ответ':'Не ждать ответ';
  $('chatDelete').disabled=storageFault||!!(pending&&pending.thread===state.active);$('chatNew').disabled=storageFault;
  $('chatCount').textContent=$('chatInput').value.length+' / '+MAX_USER;showFeedback();
 }
 async function start(retry=false){
  const av=availability();if(pending||!av.ok||storageFault)return;
  let t=current();let question=retry?last(t)?.content:$('chatInput').value.trim();
  if(!question||question.length>MAX_USER||retry&&last(t)?.role!=='user')return;
  if(t.messages.length+(retry?1:2)>MAX_MESSAGES){setFeedback('Этот диалог достиг предела. Создай новый: старый сохранится.','error');return;}
  if(!retry){const next=copy(state),n=next.threads.find(x=>x.id===t.id);n.messages.push({role:'user',content:question,at:Date.now()});if(n.messages.length===1)n.title=question.replace(/\s+/g,' ').slice(0,64);n.updated=Date.now();if(!store(next))return;drafts.delete(t.id);$('chatInput').value='';t=current();}
  const mine={thread:t.id,epoch:getState().epoch,cancelled:false,sent:false};
  pending=mine;setFeedback('');render(true);onChange?.();
  try{
   const st=await checkAi(true);
   if(mine.cancelled||getState().epoch!==mine.epoch||getState().blocked)throw Error('Запрос остановлен.');
   if(!st?.ready||st.paused||st.connectionError||st.busy||getState().homeBusy)throw Error(st?.busy?'ИИ уже выполняет другой запрос. Повтори позже.':'Локальная модель недоступна. Проверь подключение.');
   const transcript=context(threadById(mine.thread).messages);mine.sent=true;update();renderLog(true);
   const answer=await api('/api/chat',{messages:transcript});
   if(mine.cancelled||getState().epoch!==mine.epoch||getState().blocked)return;
   if(!answer||typeof answer.answer!=='string'||!answer.answer.trim()||answer.answer.length>MAX_REPLY||typeof answer.model!=='string'||answer.model.length>160)throw Error('Ответ модели неполный. Повтори вопрос.');
   const next=copy(state),dest=next.threads.find(x=>x.id===mine.thread);if(!dest)return;
   dest.messages.push({role:'assistant',content:answer.answer.trim(),model:answer.model,at:Date.now()});dest.updated=Date.now();
   if(store(next))setFeedback('');
  }catch(e){if(!mine.cancelled)setFeedback((e?.message||'Не удалось получить ответ.')+' Вопрос сохранён; можно повторить.','error');}
  finally{if(pending===mine){pending=null;render(true);onChange?.();await checkAi(true);update();}}
 }
 async function stop(){
  const mine=pending;if(!mine||mine.cancelled)return;mine.cancelled=true;
  setFeedback(isPc?'Останавливаю ответ. Вопрос сохранён.':'Телефон не сохранит этот ответ. ПК может завершить уже отправленный запрос.');renderLog(false);update();
  if(isPc&&mine.sent)try{await api('/api/cancel',{});}catch(e){setFeedback('Не удалось подтвердить остановку. Ответ не будет сохранён. '+(e?.message||''),'error');}
 }
 $('chatNew').onclick=newThread;$('chatDelete').onclick=remove;$('chatCheck').onclick=()=>checkAi(true);$('chatRetry').onclick=()=>start(true);$('chatStop').onclick=stop;
 $('chatForm').onsubmit=e=>{e.preventDefault();start(false);};
 $('chatInput').oninput=update;
 $('chatInput').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();if(!$('chatSend').disabled)start(false);}};
 $('chatIdeas').querySelectorAll('[data-prompt]').forEach(x=>x.onclick=()=>{$('chatInput').value=x.dataset.prompt;update();$('chatInput').focus();});
 return {open(){opened=true;render(true);},update(){if(opened)update();},get busy(){return !!pending;}};
}
window.NZChat={create,context};
})();
