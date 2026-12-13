/* Browser fixture for G06. Real same-origin iframe bridge; synthetic points/words. */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const words = [
  ['stone','石头'],['note','笔记'],['tone','语气'],['garden','花园'],
  ['danger','危险'],['range','范围'],['photosensitivity','光敏性'],['sensitive','敏感的'],['light','光线'],
];
const parent = `<!DOCTYPE html><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}iframe{border:0;width:100%;height:1050px}</style><iframe id="game" src="/arcade/index.html?embedded=1"></iframe><script>
const frame=document.querySelector('#game');window.charges=[];window.ready=false;
window.addEventListener('message',({origin,source,data})=>{
 if(origin!==location.origin||source!==frame.contentWindow)return;
 const send=x=>source.postMessage(x,origin);
 if(data.type==='episode-games:ready'){
  window.ready=true;
  send({type:'episode-games:init',episodeKey:'canopy-smoke:1',title:'测试课程词库',ids:['G02','G03','G06'],words:${JSON.stringify(words.map(([en,zh])=>({en,zh})))},admin:false});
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
async function one(browser,port,mobile){
 const page=await browser.newPage(mobile?{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce'}:{viewport:{width:1280,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.stack||String(e)));await page.goto(`http://127.0.0.1:${port}/`);
 const f=page.frameLocator('#game');const launch=f.locator("button[onclick=\"play('G06')\"]");
 await launch.waitFor();
 const game=page.frames().find(x=>x.url().includes('/arcade/'));
 await game.evaluate(()=>{const real=ArcadeRules.search;ArcadeRules.search=(words)=>{const x=real(words);window.fixtureBoard=x;return x;};});
 if(process.env.GAME_ASSET_CHECK!=='skip')await f.locator('.episode-game-lobby article:has(button[onclick="play(\'G06\')"]) img').evaluate(async im=>{await im.decode();if(!im.naturalWidth||!im.src.endsWith('wordsearch-cover.webp'))throw Error('Cover mismatch');});
 if(mobile)await launch.tap();else await launch.click();
 assert.ok(await f.locator('body').evaluate(b=>b.scrollWidth<=b.clientWidth+2));
 if(mobile)assert.ok(await game.evaluate(()=>innerWidth<=390),'Need CSS mobile viewport');
 if(process.env.GAME_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.GAME_SCREENSHOT_DIR,mobile?'g06-mobile.png':'g06-desktop.png')});
 const cell=({r,c})=>f.locator(`.classic-search button[data-r="${r}"][data-c="${c}"]`);
 for(let j=0;j<3;j++){
  const board=await game.evaluate(()=>window.fixtureBoard);
  assert.equal(board.entries.length,3);
  if(j===0){
   const a=cell({r:0,c:0}),b=cell({r:1,c:2});
   if(mobile){await a.tap();await b.tap();}else{await a.focus();await a.press('Enter');await b.press('Enter');}
   assert.match(await f.locator('#selection-hint').textContent(),/至少两个字母/);
  }
  for(const [i,w] of board.entries.entries()){
    const from=cell(w.cells.at(-1)),to=cell(w.cells[0]);
    if(mobile){await from.tap();await to.tap();}
    else if(i===0){
     await from.scrollIntoViewIfNeeded();await to.scrollIntoViewIfNeeded();
     const a=await from.boundingBox(),b=await to.boundingBox();
     await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();
     await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:15});await page.mouse.up();
    }else{await from.focus();await from.press('Enter');await to.press('Enter');}
  }
  const n=f.locator('#campaign-next');if(j===2)await n.evaluate(el=>{el.click();el.click();});else{await n.click();await n.click();}
 }
 await f.locator('.result-banner').waitFor();
 assert.equal(await page.evaluate(()=>window.charges.length),1);
 const ledger=await page.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:canopy-smoke:1')||'[]'));
 assert.equal(ledger.length,1);assert.equal(ledger[0].id,'G06');assert.equal(ledger[0].score,900);assert.deepEqual(errors,[]);await page.close();
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--disable-gpu'],headless:true});
  await one(browser,server.address().port,false);
  await one(browser,server.address().port,true);
  console.log('PASS: G06 reverse drag, two-tap, keyboard, wrong selection, all three levels, single debit and record.');
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1});
