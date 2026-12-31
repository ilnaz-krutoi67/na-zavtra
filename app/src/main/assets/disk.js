/* One local optical sequence at a time. If H.264 cannot start, an independent
   animated WebP shows the same orbit. Never download or animate either offscreen. */
(() => {
 'use strict';
 function launch() {
  const d=document, html=d.documentElement, intro=d.getElementById('intro'), entrance=intro?.querySelector('.nz-intro-image-frame'), hero=d.querySelector('.nz-blackhole');
  if(!entrance&&!hero)return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer:coarse)');
  const v=d.createElement('video');v.muted=true;v.defaultMuted=true;v.loop=true;v.playsInline=true;v.preload='none';
  v.setAttribute('muted','');v.setAttribute('playsinline','');v.setAttribute('webkit-playsinline','');v.setAttribute('aria-hidden','true');
  v.tabIndex=-1;v.disablePictureInPicture=true;v.disableRemotePlayback=true;
  const android=!!window.DiaryBridge;
  const levels=['mobile','hd','uhd'], failed=new Set(), candidates=[entrance,hero].filter(Boolean);
  for(const h of candidates)h.dataset.diskRunning='false';
  const hint=d.createElement('span');hint.className='nz-orbit-hint';hint.hidden=true;intro?.querySelector('.nz-intro-stage')?.append(hint);
  // Share one light layer between the splash and the diary.
  const light=d.createElement('div');
  light.setAttribute('aria-hidden','true');
  light.innerHTML=`<i></i><svg viewBox="0 0 1600 900" fill="none">
   <defs>
    <linearGradient id="prism"><stop stop-color="#6ffff0"/><stop offset=".48" stop-color="#fff"/><stop offset="1" stop-color="#ff9046"/></linearGradient>
    <path id="stream" pathLength="100" d="M470 685 C535 794 980 548 1160 514 S1510 442 1570 282 C1580 211 1480 262 1320 285 M860 432 C730 462 405 625 470 685"/>
   </defs>
   <g stroke="url(#prism)" stroke-linecap="round">
    <use href="#stream" class="wake" stroke-width="2" stroke-dasharray="14 86"/>
    <use href="#stream" class="dust" stroke-width="4" stroke-dasharray=".03 2 .02 5 .04 1 .01 10"/>
   </g>
   <g fill="#fff">
    <path d="M-25 0Q-2 -1 0 -12Q2 -1 25 0Q2 1 0 12Q-2 1 -25 0"/>
    <animateMotion dur="5s" repeatCount="indefinite"><mpath href="#stream"/></animateMotion>
    <animate attributeName="opacity" values="0;.85;.35;.92;0" dur="5s" repeatCount="indefinite"/>
   </g>
  </svg>`;
  const trail=light.querySelector('svg');
  trail.setAttribute('aria-hidden','true');
  let active=null,tier=null,playing=false,blocked=false,preferImage=false,suspended=false,sinceStop=0,decoded=0,epoch=0;
  let mediaAbort=null,watch=0,fallback=null;
  const palette=[['#c2c6cc','#41454c','#111215'],['#d1c6b8','#574b41','#181512'],
   ['#c5bfce','#4b4659','#15131a'],['#b5c5ce','#394b55','#0c151a'],['#bfc9c4','#42514c','#101714']];
  const base=light.querySelector('i');
  let color=0,taps=[],burst=null;
  function paint(node){
   const [hot,mid,cold]=palette[color];
   node.style.background='radial-gradient(ellipse 32% 54% at 68.1% 49.7%,'+hot+' 24%,'+mid+' 54%,'+cold+' 94%)';
  }
  paint(base);
  function cleanBurst(){
   if(burst){
    clearTimeout(burst.idle);cancelAnimationFrame(burst.frame);burst.canvas.remove();
    burst.target.classList.remove('ready-burst');
    if(burst.target.hasPointerCapture(burst.id))burst.target.releasePointerCapture(burst.id);
   }
   burst=null;taps=[];
   active?.classList.remove('bursting','forming');
  }
  function scatter(e,box,cx,cy){
   const canvas=d.createElement('canvas'),ctx=canvas.getContext('2d');
   if(!ctx)return;
   canvas.className='nz-burst';canvas.setAttribute('aria-hidden','true');
   canvas.width=innerWidth;canvas.height=innerHeight;d.body.append(canvas);
   const ox=box.left+cx,oy=box.top+cy,r=Math.min(box.height*.27,innerWidth*.35);
   const start=performance.now();
   const state=burst={canvas,x:e.clientX,y:e.clientY,id:e.pointerId,target:e.currentTarget,down:start,released:0,frame:0};
   const random=(min,max)=>min+Math.random()*(max-min);
   const dots=Array.from({length:android?68:116},(_,i)=>({
    delay:i===0?0:random(0,.64),angle:random(0,Math.PI*2),kick:random(.48,1.42),
    spin:random(1.3,4.8)*(Math.random()<.5?-1:1),bend:random(-1.6,1.6),
    life:random(.32,.68),radius:random(7,42),size:random(.7,2.1),
    z:random(0,Math.PI*2),follow:random(12,34),x:ox,y:oy,alive:false
   })).sort((a,b)=>a.delay-b.delay);
   let last=start;
   active.classList.add('bursting');
   const ease=t=>Math.max(0,Math.min(1,t));
   const mix=(a,b,t)=>a+(b-a)*t;
   function draw(now){
    const age=(now-start)/1000;
    const time=state.released?Math.max(0,(now-state.released)/1000):0;
    if(time>2.1){cleanBurst();return;}
    const join=ease((time-.28)/.56),collapse=ease((time-1.22)/.42);
    const flash=Math.max(0,1-Math.abs(time-1.64)/.36);
    if(time>=1.64)active.classList.add('forming');
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.globalCompositeOperation='lighter';
    const dt=Math.min(.05,(now-last)/1000);last=now;
    const edge=Math.max(16,Math.min(state.x,state.y,canvas.width-state.x,canvas.height-state.y));
    for(const dot of dots){
     const t=age-dot.delay;
     if(t<0)break;
     // Stagger the impulses, then bend each trajectory into the same orbit.
     const flight=ease(t/dot.life),pulse=Math.sin(flight*Math.PI)*(1-flight*.45);
     const phase=dot.angle+dot.spin*t+dot.bend*Math.sin(5*t+dot.z)*pulse+time*time*6;
     const depth=Math.sin(dot.z+t*dot.spin);
     const drift=dot.radius+Math.min(r*dot.kick,edge*.86)*pulse;
     const radius=mix(drift,r,join)*(1-collapse);
     const x=mix(state.x,ox,join)+Math.cos(phase)*radius;
     const y=mix(state.y,oy,join)+Math.sin(phase)*radius*(1-.65*join)-Math.cos(phase)*radius*.22*join;
     const px=dot.x,py=dot.y;
     const follow=dot.alive?1-Math.exp(-dt*dot.follow):1;
     dot.alive=true;
     dot.x=mix(px,x,mix(follow,1,join));dot.y=mix(py,y,mix(follow,1,join));
     const size=dot.size*(1+.29*depth);
     const tail=Math.min(1,32/(Math.hypot(dot.x-px,dot.y-py)||1));
     ctx.globalAlpha=.64+.32*depth;
     ctx.lineWidth=size*.8;ctx.strokeStyle='rgba(185,202,223,.46)';
     ctx.beginPath();ctx.moveTo(mix(dot.x,px,tail),mix(dot.y,py,tail));ctx.lineTo(dot.x,dot.y);ctx.stroke();
     ctx.fillStyle=palette[color][0];
     ctx.beginPath();ctx.arc(dot.x,dot.y,size,0,Math.PI*2);ctx.fill();
     ctx.globalAlpha=.09;ctx.beginPath();ctx.arc(dot.x,dot.y,size*2.7,0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha=1;
    if(flash>0){
     const glow=ctx.createRadialGradient(ox,oy,0,ox,oy,r*2.4);
     glow.addColorStop(0,'rgba(255,255,255,'+flash+')');
     glow.addColorStop(.38,'rgba(217,229,255,'+flash*.72+')');
     glow.addColorStop(1,'transparent');ctx.fillStyle=glow;ctx.fillRect(0,0,canvas.width,canvas.height);
    }
    state.frame=requestAnimationFrame(draw);
   }
   state.frame=requestAnimationFrame(draw);
  }
  function release(e){
   if(!burst||burst.released||(e.pointerId!==undefined&&e.pointerId!==burst.id))return;
   burst.released=performance.now();
   burst.quick=e.type==='pointerup'&&burst.released-burst.down<180;
  }
  addEventListener('pointermove',e=>{
   if(!burst||burst.id!==e.pointerId)return;
   // A quick mouse click can finish before the first movement event.
   if(burst.released&&e.pointerType==='mouse'&&burst.quick&&performance.now()-burst.released<420){
    burst.released=0;
    burst.quick=false;
   }
   if(!burst.released){
    burst.x=e.clientX;burst.y=e.clientY;
    if(e.pointerType==='mouse'&&!e.buttons){
     clearTimeout(burst.idle);
     burst.idle=setTimeout(()=>release(e),420);
    }
   }
  },{passive:true,capture:true});
  for(const name of ['pointerup','pointercancel','lostpointercapture'])addEventListener(name,release,true);
  addEventListener('blur',release);
  function tap(e){
   if(!active||!playing||reduced.matches||!e.isPrimary||e.button!==0||e.target.closest('button,input,a,select,textarea'))return;
   if(burst){
    if(burst.target!==e.currentTarget||(!burst.released&&!burst.idle)||(burst.released&&performance.now()-burst.released>1200))return;
    clearTimeout(burst.idle);
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    Object.assign(burst,{down:performance.now(),idle:0,released:0,id:e.pointerId,x:e.clientX,y:e.clientY});
    return;
   }
   const box=light.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top;
   const cx=box.width*.681,cy=box.height*.497;
   if(Math.hypot((x-cx)/.56,(y-cy)/.42)>box.height)return;
   e.preventDefault();
   const now=performance.now();
   taps=taps.filter(t=>now-t<1500);taps.push(now);
   color=(color+1)%palette.length;
   const wash=d.createElement('i');paint(wash);
   wash.style.setProperty('--x',x+'px');wash.style.setProperty('--y',y+'px');
   wash.className='wash';light.append(wash);
   wash.onanimationend=()=>{base.style.background=wash.style.background;wash.remove();};
   if(taps.length===4){
    const target=e.currentTarget;
    target.classList.add('ready-burst');
    setTimeout(()=>{if(!burst)target.classList.remove('ready-burst');},1500);
   }
   if(taps.length<5)return;
   // A full cycle must not restore the starting palette.
   color=(color+1)%palette.length;paint(wash);
   e.currentTarget.classList.add('ready-burst');
   e.currentTarget.setPointerCapture(e.pointerId);
   scatter(e,box,cx,cy);
  }
  intro?.addEventListener('pointerdown',tap);
  hero?.closest('.cosmic-hero')?.addEventListener('pointerdown',tap);
  function vis(h){if(!h||!h.isConnected||h.closest('[hidden]'))return false;const r=h.getBoundingClientRect();
   const w=Math.min(r.right,innerWidth)-Math.max(r.left,0),b=Math.min(r.bottom,innerHeight)-Math.max(r.top,0);
   return w>=Math.min(32,r.width*.15)&&b>=Math.min(36,r.height*.13)&&r.width>1&&r.height>1;}
  function policy(){if(reduced.matches)return 'Диск на паузе: уменьшение движения в системе';if(html.dataset.motionPref==='off')return 'Диск на паузе: движение выключено в настройках';return '';}
  function choose(){
   if(suspended||d.hidden||policy()||html.dataset.space==='off')return null;
   if(html.classList.contains('nz-intro-active')&&vis(entrance))return entrance;
   if(html.dataset.page&&html.dataset.page!=='home')return null;
   if(html.dataset.motion==='off'||html.dataset.visibility==='hidden')return null;
   return vis(hero)?hero:null;
  }
  function ideal(h){
   const dpr=Math.min(devicePixelRatio||1,3);
   if(android||innerWidth<=700||(coarse.matches&&Math.min(innerWidth,innerHeight)<=700))return 0;
   const pixels=(h===entrance?innerWidth:h.clientHeight*1.78)*dpr;
   return pixels>2050?2:pixels>1060?1:0;
  }
  function level(h){if(blocked||preferImage)return -1;for(let i=ideal(h);i>=0;i--)if(!failed.has(i))return i;return -1;}
  function stats(){return v.getVideoPlaybackQuality?.().totalVideoFrames||v.webkitDecodedFrameCount||0;}
  function detach(){
   cleanBurst();light.replaceChildren(base);paint(base);
   epoch++;clearTimeout(watch);if(mediaAbort){mediaAbort();mediaAbort=null;}
   if(active){active.dataset.diskRunning='false';delete active.dataset.diskQuality;}
   if(fallback){fallback.onload=fallback.onerror=null;fallback.remove();fallback.removeAttribute('src');fallback=null;}
   if(v.hasAttribute('src')){if(Number.isFinite(v.currentTime))sinceStop=v.currentTime;decoded+=stats();v.pause();v.removeAttribute('src');v.load();}
   trail.remove();light.remove();v.remove();active=null;tier=null;playing=false;
  }
  function speed(){if(!active||fallback)return;const t=active===entrance?Number(intro.dataset.progress)||0:0;v.playbackRate=android?1:1.5+Math.min(100,t)*.004;}
  function refresh(){
   const reason=policy();if(hint.textContent!==reason)hint.textContent=reason;hint.hidden=!reason;
   const next=choose(), nextTier=next?level(next):null;
   if(next===active&&(next===null||tier===nextTier))return;
   detach();if(!next)return;
   const id=epoch, mediaClass='nz-disk-media nz-'+(next===entrance?'intro':'hero')+'-disk';
   light.className='nz-spectrum '+(next===entrance?'nz-intro-disk':'nz-hero-disk');
   trail.setAttribute('class',light.className+' nz-trail');
   next.append(light,trail);
   active=next;tier=nextTier;next.dataset.diskQuality=tier===-1?'animated-webp':levels[tier];
   if(tier===-1){
    const pic=d.createElement('img');fallback=pic;pic.className=mediaClass;pic.alt='';pic.draggable=false;pic.setAttribute('aria-hidden','true');
    pic.onload=()=>{if(id===epoch&&pic.naturalWidth){playing=true;next.dataset.diskRunning='true';}};
    pic.onerror=()=>{if(id===epoch){playing=false;next.dataset.diskRunning='false';pic.remove();}};
    next.append(pic);pic.src='orbit-loop.webp';return;
   }
   v.className=mediaClass;next.append(v);speed();
   const listeners=[];function on(n,f){v.addEventListener(n,f);listeners.push([n,f]);}
   mediaAbort=()=>{for(const [n,f] of listeners)v.removeEventListener(n,f);};
   function reject(err){
    if(id!==epoch)return;
    if(err?.name==='AbortError')return; // Common during navigation; watchdog covers a genuine stale start.
    if(err?.name==='NotAllowedError')blocked=true;else failed.add(tier);
    refresh();
   }
   let lastTime=null,movedAt=performance.now();
   function progress(){
    if(id!==epoch)return;
    if(choose()!==next){refresh();return;}
    const now=v.currentTime;
    if(lastTime!==null&&Math.abs(now-lastTime)>.009&&v.readyState>=2&&!v.paused&&!v.seeking){
     movedAt=performance.now();playing=true;next.dataset.diskRunning='true';
    }
    lastTime=now;
   }
   function check(){
    if(id!==epoch)return;progress();if(id!==epoch)return;
    if(performance.now()-movedAt>=4400){preferImage=true;refresh();return;}
    watch=setTimeout(check,1500);
   }
   on('error',()=>reject(v.error));on('timeupdate',progress);
   on('loadedmetadata',()=>{if(id===epoch&&sinceStop>.08&&Number.isFinite(v.duration)&&v.duration>0){try{v.currentTime=sinceStop%v.duration;}catch(_){}}});
   on('playing',progress);
   on('pause',()=>{if(id===epoch){playing=false;next.dataset.diskRunning='false';}});
   v.src='orbit-'+levels[tier]+'.mp4';lastTime=0;watch=setTimeout(check,1500);v.play()?.catch(reject);
  }
  function gesture(){if(blocked){blocked=false;refresh();}}
  d.addEventListener('pointerdown',gesture,{passive:true});d.addEventListener('keydown',gesture);
  if('IntersectionObserver'in window){const io=new IntersectionObserver(refresh,{threshold:[0,.02,.08,.15,.4,.7,1]});for(const h of candidates)io.observe(h);}
  else addEventListener('scroll',refresh,{passive:true});
  if(intro){new MutationObserver(refresh).observe(intro,{attributes:true,attributeFilter:['hidden']});
   if(!android)new MutationObserver(speed).observe(intro,{attributes:true,attributeFilter:['data-progress']});}
  new MutationObserver(refresh).observe(html,{attributes:true,attributeFilter:['class','data-motion-pref','data-motion','data-space','data-game','data-visibility','data-page']});
  addEventListener('resize',refresh,{passive:true});d.addEventListener('visibilitychange',refresh);
  addEventListener('pagehide',()=>{suspended=true;detach();});addEventListener('pageshow',()=>{suspended=false;refresh();});
  if(reduced.addEventListener)reduced.addEventListener('change',refresh);else reduced.addListener(refresh);
  window.NaZavtraDisk={refresh,get running(){return playing&&(!!fallback||!v.paused);},get target(){return active===null?null:active===entrance?'intro':'hero';},get draws(){return decoded+(active&&!fallback?stats():0);},get quality(){return tier===-1?'animated-webp':tier===null?null:levels[tier];},get state(){return fallback?(playing?'animated-image':'poster'):playing?'playing':active?'loading':'still';}};
  refresh();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',launch,{once:true});else launch();
})();
