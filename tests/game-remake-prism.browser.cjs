// Optional browser test: node tests/game-remake-prism.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
// All requests are served from the local checkout. No live account, server or balance.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { chromium } = require('playwright');
const arcade = path.resolve(__dirname,'../arcade');
const fixture = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{border:0;margin:0}iframe{display:block;width:100vw;height:100vh}</style>
<script>
let fees=0;
onmessage=({data,origin,source})=>{
  if(origin!==location.origin || source!==document.querySelector('iframe').contentWindow)return;
  if(data.type==='episode-games:ready'){
    // Insufficient banks must never gain a sample word or start a paid game.
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G23','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G23','G02','G06'],episodeKey:'prism-test',
      words:['apple','almond','international','grape','train','school','red','green','river','stone','hello','tomato']
      .slice(0,12).map((en,i)=>({en,zh:['苹果','杏仁','国际的','葡萄','火车','学校','红色','绿色','河流','石头','你好','番茄'][i]}))},origin);
    source.postMessage({type:'episode-games:wallet',points:10,unlocked:true},origin);
  }else if(data.type==='episode-games:play'){
    fees++;source.postMessage({...data,type:'episode-games:play-result',ok:true,points:8},origin);
  }
};
</script><iframe src="/arcade/index.html?embedded=1"></iframe>`;

async function run() {
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
  try {
    for (const [width,height] of [[1280,800],[390,844],[320,568],[740,360]]) {
      const page=await browser.newPage({viewport:{width,height},hasTouch:width!==1280,isMobile:width!==1280,
        reducedMotion:width===320?'reduce':'no-preference'});
      const errors=[];
      page.on('pageerror',err=>errors.push(err.message));
      page.setDefaultTimeout(4000);
      await page.route('**/*', async route => {
        const u=new URL(route.request().url());
        if(u.origin!=='http://localhost')return route.abort();
        if(u.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:fixture});
        const file=path.resolve(arcade,'.'+u.pathname.slice('/arcade'.length));
        if(!u.pathname.startsWith('/arcade/')||!file.startsWith(arcade+path.sep))return route.abort();
        try { await fs.access(file); } catch { return route.fulfill({status:404}); }
        if(u.pathname==='/arcade/games-action.js'){
          const raw=await fs.readFile(file,'utf8');
          // Only the locally served fixture gets access to the simulation clock.
          const hook=`
            const tick=e.update;
            e.state={tick,sun,get x(){return x},get crystals(){return crystals},get shade(){return shade},get lights(){return lights},get echoes(){return echoes},get gesture(){return gesture},
              hold(){e.update=()=>{};cancel();lights=[];echoes=[];interval=0;drift=1;step=0},
              edge(){step=.9;dir=1;crystals[0].x=855}};
          `;
          const mark='  setup();\n});';
          return route.fulfill({contentType:'text/javascript; charset=utf-8',body:raw.replace(mark,hook+mark)});
        }
        return route.fulfill({path:file});
      });
      await page.addInitScript(seed=>{ Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296); },width);
      await page.addInitScript(()=>{Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{localService:true,lang:'en-US'}],cancel(){},speak(msg){window.spokenWord=msg.text}}});window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}});
      await page.goto('http://localhost/');
      const f=page.frames()[1];
      await f.locator('.card button').first().click();
      const canvas=f.locator('#arcade-canvas'),start=f.locator('#arcade-start');
      await start.waitFor();
      assert.equal(await f.evaluate(()=>innerWidth),width);
      await f.evaluate(()=>Promise.all(['prism-sky','prism-atlas','prism-cover'].map(k=>{
        const image=new Image();image.src='assets/v2/'+k+'.webp';return image.decode();
      })));
      const b=await canvas.boundingBox();
      assert.ok(b.width>210 && b.x>=0&&b.x+b.width<=width+1);
      assert.ok(await f.evaluate(()=>document.body.scrollWidth<=innerWidth));
      if(width===320)assert.ok(await f.locator('.kit-lite').count());
      await start.focus();await page.keyboard.press('Enter');
      await f.waitForFunction(()=>round.arcade.running);
      await f.locator('.prism-term').click();
      assert.equal(await f.evaluate(()=>window.spokenWord),'almond');
      await f.locator('.word-reader-list button').nth(2).click();
      assert.equal(await f.evaluate(()=>window.spokenWord),'international');
      await canvas.focus();await page.keyboard.down('ArrowLeft');
      await f.waitForFunction(()=>round.arcade.state.x<440);await page.keyboard.up('ArrowLeft');
      await page.keyboard.press('p');assert.equal(await f.evaluate(()=>round.arcade.paused),true);
      await f.evaluate(()=>round.arcade.state.hold());
      await f.locator('#arcade-pause').click();
      await canvas.focus();await page.keyboard.down('Space');
      await f.evaluate(()=>{const s=round.arcade.state;s.tick(.01);s.tick(.01)});
      assert.equal(await f.evaluate(()=>round.arcade.state.lights.length),1);
      await page.keyboard.up('Space');await f.evaluate(()=>round.arcade.state.hold());
      if(width!==1280){
        const cdp=await page.context().newCDPSession(page);
        const send=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y}]});
        await send('touchStart',b.x+b.width*.25,b.y+b.height*.74);
        await f.waitForFunction(()=>round.arcade.state.gesture!==null);
        await send('touchMove',b.x+b.width*.79,b.y+b.height*.75);
        await f.waitForFunction(()=>round.arcade.state.x>680);
        await send('touchCancel');await f.waitForFunction(()=>round.arcade.state.gesture===null&&!round.arcade.pointer.down);
        const pad=await f.locator('[data-key=ArrowRight]').boundingBox();
        await send('touchStart',pad.x+pad.width/2,pad.y+pad.height/2);
        await f.waitForFunction(()=>round.arcade.keys.has('ArrowRight'));
        await send('touchCancel');await f.waitForFunction(()=>!round.arcade.keys.size);
        await send('touchStart',b.x+b.width*.5,b.y+b.height*.72);
        await send('touchEnd');await f.waitForFunction(()=>round.arcade.state.gesture===null&&Math.abs(round.arcade.state.x-450)<4);
      }else{
        await page.mouse.move(b.x+b.width*.1,b.y+b.height*.73);await page.mouse.down();
        await page.mouse.move(b.x+b.width*.5,b.y+b.height*.76);await page.mouse.up();
        assert.equal(await f.evaluate(()=>round.arcade.state.gesture),null);
      }
      assert.equal(await f.evaluate(()=>scrollY),0);
      const loss=width===320;
      for(let level=0;level<(loss?1:3);level++){
        if(level){
          await f.locator('#campaign-next').click();await f.locator('#campaign-next').click();
          await f.evaluate(()=>round.arcade.state.hold());await start.click();
        }
        await f.evaluate(level=>{
          const e=round.arcade,s=e.state;
          const allowed=[['apple','almond','international','grape'],['train','school','red','green'],['river','stone','hello','tomato']][level];
          if(e.pool.map(w=>w.en).join()!==allowed.join()||e.target.en!==allowed[1])throw Error('lesson');
          s.hold();s.sun.x=420;s.lights.push({x:s.x,y:356});s.echoes.push({x:596,y:282});e.draw();
        },level);
        if(!level&&process.env.PREVIEW)await page.screenshot({path:'/tmp/g23play'+width+'.png'});
        const result=await f.evaluate(loss=>{
          const e=round.arcade,s=e.state,check=(ok,msg)=>{if(!ok)throw Error(msg)};
          s.hold();check(s.crystals.length===40&&s.shade.length===72,'initial layout');
          let tile=s.shade[0];
          s.lights.push({x:tile.x,y:tile.y+4.7});s.tick(.01);
          check(s.shade.length===71&&!s.lights.length,'shade');
          tile=s.shade[0];s.echoes.push({x:tile.x,y:tile.y-2});s.tick(.01);
          check(s.shade.length===70&&!s.echoes.length,'shade return');
          const previous=s.crystals[0].y;s.edge();s.tick(.01);
          check(s.crystals[0].y===previous+22,'edge');
          s.lights.push({x:s.sun.x,y:35});s.tick(.001);check(e.score===150,'solar bonus');
          const overlap=()=>{s.echoes.push({x:s.x,y:528});s.tick(.001)};
          e.invincible=0;overlap();overlap();check(e.lives===2,'grace');
          if(loss){
            for(let i=0;i<2;i++){e.invincible=0;overlap()}
            check(!e.running&&e.lives===0,'end on loss');
          }else{
            let count=0;
            while(s.crystals.length&&count++<41){
              const a=s.crystals[0],score=e.score;
              s.lights.push({x:a.x,y:a.y});
              s.tick(.001);
              check(e.score-score===(a.index===1?60:20),'term points');
            }
            check(!e.running&&count===40,'complete');
          }
          s.tick(.01);return e.score;
        },loss);
        assert.equal(result,loss?150:1350);
      }
      if(!loss)await f.locator('#campaign-next').click();
      await f.locator('.result-banner').waitFor();
      const rows=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:prism-test')));
      assert.equal(rows.length,1);assert.equal(rows[0].id,'G23');assert.equal(rows[0].score,loss?150:4050);
      assert.equal(await page.evaluate(()=>fees),1);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit, one record, '+rows[0].score+' points; PASS');
      await page.close();
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
