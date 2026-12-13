/* Browser fixture for G02. Real same-origin iframe bridge; synthetic points/words. */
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
  send({type:'episode-games:init',episodeKey:'bookbinder-smoke:1',title:'测试课程词库',ids:['G02','G03','G06'],words:${JSON.stringify(words.map(([en,zh])=>({en,zh})))},admin:false});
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
 // Make the original unmodified crossword generator reproducible for this fixture.
 await page.addInitScript(()=>{Math.random=()=>.4142});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(`http://127.0.0.1:${port}/`);
 const f=page.frameLocator('#game'),game=page.frames().find(x=>x.url().includes('/arcade/'));
 const launch=f.locator("button[onclick=\"play('G02')\"]");
 await launch.waitFor({state:'visible'});
 if(process.env.GAME_ASSET_CHECK!=='skip')await f.locator('.episode-game-lobby article:has(button[onclick="play(\'G02\')"]) img').evaluate(async img=>{await img.decode();if(!img.naturalWidth||!img.src.endsWith('/v2/crossword-cover.webp'))throw Error('Missing matching cover');});
 if(mobile)await launch.tap();else await launch.click();
 assert.ok(await f.locator('body').evaluate(b=>b.scrollWidth<=b.clientWidth+2));
 if(mobile)assert.ok(await game.evaluate(()=>innerWidth<=390), 'Fixture did not enter true CSS mobile viewport');
 assert.ok(await f.locator('#current-clue').innerText());
 if(process.env.GAME_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.GAME_SCREENSHOT_DIR,mobile?'g02-mobile.png':'g02-desktop.png')});
 let expectedScore=0;
 for(let level=0;level<3;level++){
  const board=await game.evaluate(()=>{const c=ArcadeCampaign.current();return ArcadeRules.crossword(c.levels[c.index].waves[c.wave]);});
  assert.equal(board.entries.length,3);assert.ok(board.entries.some(x=>x.axis==='down'));
  const elements=[];
  for(let r=0;r<board.rows;r++)for(let c=0;c<board.cols;c++)if(board.grid[r][c])elements.push([r,c,board.grid[r][c]]);
  if(!level){
   const first=f.locator(`input[data-r="${elements[0][0]}"][data-c="${elements[0][1]}"]`);
   if(mobile)await first.tap();else await first.focus();
   await first.fill(elements[0][2]==='x'?'q':'x');
   await f.locator('#check').click();
   assert.equal(await first.getAttribute('aria-invalid'),'true');
   assert.match(await f.locator('#result').innerText(),/有 1 格/);
   if(!mobile){
    const last=f.locator('.classic-cross input').last();await last.press('Tab');
    assert.equal(await game.evaluate(()=>document.activeElement.closest('.classic-cross')===null),true,'Tab must reach clues outside grid');
   }
  }
  for(const [r,c,v] of elements)await f.locator(`input[data-r="${r}"][data-c="${c}"]`).fill(v);
  expectedScore+=300;
  await f.locator('#campaign-next').click();
  if(level<2)await f.locator('#campaign-next').click();
 }
 await f.locator('.result-banner').waitFor({state:'visible'});
 assert.equal(await page.evaluate(()=>window.charges.length),1);
 const ledger=await page.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:bookbinder-smoke:1')||'[]'));
 assert.equal(ledger.length,1);assert.equal(ledger[0].id,'G02');assert.equal(ledger[0].score,expectedScore);
 assert.deepEqual(errors,[]);await page.close();
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--disable-gpu'],headless:true});
  await one(browser,server.address().port,false);
  await one(browser,server.address().port,true);
  console.log('PASS: G02 three levels with original shared grid, wrong-letter feedback, tab exit, 390px touch layout, single debit and record.');
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1});
