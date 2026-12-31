/* Two adjacent parts of one document: preserve normal wheel, touch and keyboard scrolling. */
(() => {
 'use strict';
 function start() {
  const d=document, html=d.documentElement, intro=d.getElementById('intro'), main=d.querySelector('[data-nz-intro-main]');
  if(!intro||!main)return;
  const skip=d.getElementById('introSkip'), back=d.getElementById('introReturn'), progress=d.getElementById('introProgressText'), stage=intro.querySelector('.nz-intro-stage');
  const media=matchMedia('(prefers-reduced-motion: reduce)'), originalInert=!!main.inert, originalHidden=main.getAttribute('aria-hidden');
  let active=false, frame=0, last=-1, enabled=false;
  const clamp=x=>Math.max(0,Math.min(1,x)), smooth=x=>(x=clamp(x),x*x*(3-2*x));
  function focusMenu(){const target=main.querySelector('main')||main;if(!target.hasAttribute('tabindex'))target.setAttribute('tabindex','-1');target.focus({preventScroll:true});}
  function lock(lockMain) {
   if(lockMain&&main.contains(d.activeElement))skip.focus({preventScroll:true});
   const inert=lockMain||originalInert;if(main.inert!==inert)main.inert=inert;
   const aria=lockMain?'true':originalHidden;
   if(aria===null){if(main.hasAttribute('aria-hidden'))main.removeAttribute('aria-hidden');}
   else if(main.getAttribute('aria-hidden')!==aria)main.setAttribute('aria-hidden',aria);
  }
  function mark(isActive,lockMain) {
   if(!isActive&&intro.contains(d.activeElement)){lock(false);focusMenu();}
   intro.inert=!isActive;
   active=isActive;
   html.classList.toggle('nz-intro-active',isActive);html.classList.toggle('nz-intro-ready',!isActive);
   lock(lockMain);
  }
  function draw(){
   frame=0;if(!enabled||d.hidden)return;
   const r=intro.getBoundingClientRect(),h=stage.clientHeight||innerHeight;
   const p=clamp(-r.top/Math.max(1,r.height-.65*h)), stat=intro.dataset.static==='true';
   if(last!==p){last=p;const n=Math.round(p*100);intro.dataset.progress=String(n);progress.textContent=String(n).padStart(2,'0')+'%';
    const v={'--nz-progress':p.toFixed(5),'--nz-scale':stat?'1':(1+.48*smooth(p)).toFixed(4),'--nz-travel':stat?'0px':(-26*smooth(p)).toFixed(2)+'px','--nz-art-opacity':stat?'1':(1-.55*smooth((p-.74)/.26)).toFixed(4),'--nz-copy-opacity':stat?'1':(1-.94*smooth((p-.26)/.46)).toFixed(4),'--nz-copy-travel':stat?'0px':(-42*smooth(p)).toFixed(2)+'px'};
    for(const [k,val] of Object.entries(v))intro.style.setProperty(k,val);
   }
   // While sections overlap both sets of visible controls remain usable.
   mark(r.bottom>1, r.bottom>=innerHeight-1);
  }
  function schedule(){if(enabled&&!frame&&!d.hidden)frame=requestAnimationFrame(draw);}
  function enter({focus=false}={}){
   if(enabled){const y=scrollY+main.getBoundingClientRect().top;window.scrollTo({top:y,left:0,behavior:'instant'});draw();}
   else {window.scrollTo({top:0,left:0,behavior:'instant'});mark(false,false);}
   if(focus)focusMenu();
  }
  function replay({focus=true}={}){
   if(!enabled)return;intro.inert=false;
   window.scrollTo({top:0,left:0,behavior:'instant'});draw();if(focus)skip.focus({preventScroll:true});
  }
  function refresh(initial=false){
   const next=html.dataset.space!=='off',changed=enabled!==next;
   if(changed){
    // If preferences change below the entrance, preserve the current reading position.
    const before=main.getBoundingClientRect().top;const inApp=!active||!next;
    enabled=next;intro.hidden=!next;back.hidden=!next;
    if(!initial&&inApp)window.scrollBy({top:main.getBoundingClientRect().top-before,left:0,behavior:'instant'});
   }
   if(!enabled){if(frame)cancelAnimationFrame(frame);frame=0;mark(false,false);return;}
   const stat=String(media.matches||html.dataset.motionPref==='off');
   if(intro.dataset.static!==stat){const before=main.getBoundingClientRect().top;intro.dataset.static=stat;
    if(!initial&&!active&&before<=1)window.scrollBy({top:main.getBoundingClientRect().top-before,left:0,behavior:'instant'});last=-1;}
   draw();
  }
  skip?.addEventListener('click',()=>enter({focus:true}));back?.addEventListener('click',()=>replay());
  d.addEventListener('keydown',e=>{if(active&&e.key==='Enter'&&!e.defaultPrevented&&!e.altKey&&!e.ctrlKey&&!e.shiftKey&&!e.metaKey&&(e.target===d.body||e.target===html)){e.preventDefault();enter({focus:true});}});
  window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule,{passive:true});
  d.addEventListener('visibilitychange',()=>{if(d.hidden&&frame){cancelAnimationFrame(frame);frame=0;}else schedule();});
  if(media.addEventListener)media.addEventListener('change',()=>refresh());else media.addListener(()=>refresh());
  new MutationObserver(()=>refresh()).observe(html,{attributes:true,attributeFilter:['data-space','data-motion-pref','data-game']});
  window.NaZavtraIntro={enter,replay,refresh:()=>refresh(),get active(){return active;}};
  refresh(true);
  if(html.dataset.page&&html.dataset.page!=='home')enter(); // e.g. incoming Android shared text
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
