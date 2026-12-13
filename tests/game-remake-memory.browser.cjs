/* Browser fixture for G03. Real same-origin iframe bridge; synthetic points/words. */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const words = [
  ['apple','苹果'],['bridge','桥梁'],['forest','森林'],['rabbit','兔子'],
  ['pencil','铅笔'],['photosensitivity','光敏性'],['overflowing','溢出的'],['lantern','灯笼'],
];
const parent = `<!DOCTYPE html><meta charset="UTF-8"><style>body{margin:0}iframe{border:0;width:100%;height:1050px}</style><iframe id="game" src="/arcade/index.html?embedded=1"></iframe><script>
const frame=document.querySelector('#game');window.charges=[];window.ready=false;
window.addEventListener('message',({origin,source,data})=>{
 if(origin!==location.origin||source!==frame.contentWindow)return;
 const send=x=>source.postMessage(x,origin);
 if(data.type==='episode-games:ready'){
  window.ready=true;
  send({type:'episode-games:init',episodeKey:'remake-smoke:1',title:'测试课程词库',ids:['G02','G03','G06'],words:${JSON.stringify(words.map(([en,zh])=>({en,zh})))},admin:false});
  send({type:'episode-games:wallet',unlocked:true,points:20,admin:false});
 }
 if(data.type==='episode-games:play'){
  window.charges.push(data.id);
  send({type:'episode-games:play-result',id:data.id,requestId:data.requestId,ok:true,points:20-2*window.charges.length,admin:false});
 }
});
</script>`;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.json':'application/json; charset=utf-8'};
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/'){res.setHeader('Content-Type',types['.html']);res.end(parent);return;}
 const file=path.resolve(root,'.'+pathname);
 if(!file.startsWith(path.join(root,'arcade')+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
 res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));
});
const wordKey=new Map(words.flatMap(([en,zh])=>[[en,en],[zh,en]]));
async function one(browser,port,mobile){
 const page=await browser.newPage(mobile?{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce'}:{viewport:{width:1280,height:900}});
 const errors=[];page.on('pageerror',x=>errors.push(String(x)));
 await page.goto(`http://127.0.0.1:${port}/`);
 const f=page.frameLocator('#game');
 let launch=f.locator('button[onclick="play(\'G03\')"]');
 await launch.waitFor({state:'visible'});
 await f.locator('.episode-game-lobby article:has(button[onclick="play(\'G03\')"]) img').evaluate(async img=>{await img.decode();if(!img.naturalWidth)throw Error('Missing G03 cover');if(!img.getAttribute('src').endsWith('.webp'))throw Error('Legacy cover unexpectedly used');});
 if(mobile)await launch.tap();else await launch.click();
 const cards=f.locator('.memory-card');
 const hits=new Set();
 let checkedMismatch=false,checkedLayout=false;
 for(let step=0;step<14;step++){
  await cards.first().waitFor({state:'visible'});
  const values=await cards.evaluateAll(bs=>bs.map(b=>({t:(b.querySelector('.card-face')?.textContent||'').trim(),label:b.getAttribute('aria-label')})));
  const by=new Map();
  for(let i=0;i<values.length;i++){
   const t=values[i].t;const k=[...wordKey.keys()].find(s=>t===s||t.split(/\s+/).includes(s));
   assert.ok(k,'Unexpected or truncated card face: '+t);
   const en=wordKey.get(k);hits.add(k);if(!by.has(en))by.set(en,[]);by.get(en).push(i);
   assert.ok(!values[i].label?.includes(k),'Closed accessible label leaks the answer');
  }
  assert.ok([...by.values()].every(a=>a.length===2));
  if(!checkedMismatch&&by.size>=2){
   let [a,b]=[...by.values()].map(x=>x[0]);
   if(mobile){await cards.nth(a).tap();await cards.nth(b).tap();}else{await cards.nth(a).focus();await cards.nth(a).press('Enter');await cards.nth(b).click();}
   await f.locator('.memory-card.open').first().waitFor({state:'hidden'});
   assert.equal(await f.locator('.memory-card.matched').count(),0);
   checkedMismatch=true;
  }
  if(!checkedLayout){
   assert.ok(await f.locator('body').evaluate(b=>b.scrollWidth<=b.clientWidth+2),'Unexpected horizontal overflow');
   assert.ok(await f.locator('.memory-card').first().evaluate(b=>b.getBoundingClientRect().width>=44));
   checkedLayout=true;
  }
  for(const [a,b] of by.values()){
   if(mobile){await cards.nth(a).tap();await cards.nth(b).tap();}else{await cards.nth(a).click();await cards.nth(b).click();}
   await Promise.race([cards.nth(b).evaluate(el=>el.classList.contains('matched')).then(()=>null),new Promise(resolve=>setTimeout(resolve,100))]);
   await Promise.race([f.locator('#campaign-next').waitFor({state:'visible',timeout:1100}).catch(()=>{}),cards.nth(b).locator('span').first().waitFor({state:'visible',timeout:1100}).catch(()=>{})]);
   // A later click must never bypass the previous pair's feedback delay.
   await page.waitForTimeout(850);
  }
  const next=f.locator('#campaign-next');
  if(!await next.count())break;
  await next.click();
  if(await next.count()&&/进入下一关/.test(await next.textContent()))await next.click();
  if(await f.locator('.result-banner').count())break;
 }
 assert.equal(hits.size,words.length*2);
 assert.equal(await page.evaluate(()=>window.charges.length),1,'Continuing waves debited points again');
 const ledger=await page.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:remake-smoke:1')||'[]'));
 assert.equal(ledger.length,1);assert.equal(ledger[0].id,'G03');assert.ok(ledger[0].score>0);
 assert.deepEqual(errors,[]);
 if(process.env.GAME_SCREENSHOT_DIR){
  await page.screenshot({path:path.join(process.env.GAME_SCREENSHOT_DIR,mobile?'g03-mobile.png':'g03-desktop.png'),fullPage:false});
 }
 await page.close();
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--disable-gpu'],headless:true});
  await one(browser,server.address().port,false);
  await one(browser,server.address().port,true);
  console.log('PASS: G03 desktop keyboard/mouse and 390px touch, mismatch, original lesson vocabulary, all campaign waves, one debit and one result each.');
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1});
