/* Measure rendered particles, not just the presence of the overlay. */
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');

async function checkCloud(page,x,y){
 await page.waitForFunction(([x,y])=>{
  const c=document.querySelector('canvas.nz-burst');
  if(!c)return false;
  const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  let sx=0,sy=0,n=0;
  for(let i=3;i<pixels.length;i+=4){
   if(pixels[i]<160)continue;
   sx+=(i>>2)%c.width;sy+=Math.floor((i>>2)/c.width);n++;
  }
  return n>30&&Math.hypot(sx/n-x,sy/n-y)<25;
 },[x,y],{timeout:1400,polling:50});
}

async function exercise(browser,url,mobile){
 const page=await browser.newPage({viewport:{width:mobile?390:1280,height:800},hasTouch:mobile});
 const client=await page.context().newCDPSession(page);
 const touch=(type,x,y)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
 await page.route('https://**',route=>route.abort());
 await page.goto(url);
 for(const target of ['intro','hero']){
  await page.waitForFunction(t=>window.NaZavtraDisk?.target===t&&window.NaZavtraDisk.running,target);
  const box=await page.locator('.nz-disk-media').boundingBox();
  const x=box.x+.681*box.width,y=box.y+.497*box.height;
  const top=await page.evaluate(()=>scrollY);
  if(mobile){
   for(let i=0;i<4;i++)await page.touchscreen.tap(x,y);
   await touch('touchStart',x,y);
  }else{
   for(let i=0;i<5;i++)await page.mouse.click(x,y);
   if(target==='hero')await page.mouse.down();
  }
  for(const [px,py] of [[110,220],[260,450]]){
   if(mobile)await touch('touchMove',px,py);
   else await page.mouse.move(px,py);
   await checkCloud(page,px,py);
  }
  assert.equal(await page.evaluate(()=>scrollY),top);
  if(mobile)await touch('touchEnd');
  else await page.mouse.up();
  await page.locator('.nz-burst').waitFor({state:'detached',timeout:4500});
  assert.equal(await page.locator('.bursting').count(),0);
  if(target==='intro')await page.locator('#introSkip').click();
 }
 await page.close();
}

(async()=>{
 const {launch}=await import('../ai/server.mjs');
 const engine={async status(){return {ready:false,paused:true};},async close(){}};
 const server=await launch({assets:path.resolve('app/src/main/assets'),port:0,engine});
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM,chromiumSandbox:true});
  const url='http://127.0.0.1:'+server.desktop.address().port+'/';
  for(const mobile of [true,false])await exercise(browser,url,mobile);
  console.log('Particle tracking passed on both surfaces with touch and mouse.');
 }finally{await browser?.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
