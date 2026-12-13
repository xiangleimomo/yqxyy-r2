// Optional browser test: node tests/game-remake-sort.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G11','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G11','G02','G06'],episodeKey:'sort-test',
      words:['apple','orange','international','grape','train','school','red','green','river','stone','hello','tomato']
      .slice(0,8).map((en,i)=>({en,zh:['苹果','橙子','国际的','葡萄','火车','学校','红色','绿色','河流','石头','你好','番茄'][i]}))},origin);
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
        return route.fulfill({path:file});
      });
      await page.addInitScript(seed=>{ Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296); },width);
      await page.goto('http://localhost/');
      const f=page.frames()[1];
      await f.locator('.card button').first().click();
      const start=f.locator('#arcade-start');
      await start.focus();await page.keyboard.press('Enter');
      await f.waitForFunction(()=>round.arcade.running && round.arcade.labels.length>0);
      assert.equal(await f.evaluate(()=>innerWidth),width);
      const canvas=f.locator('canvas');
      const box=await canvas.boundingBox();
      assert.ok(box.width>160&&box.height>140 && box.x>=0&&box.x+box.width<=width+1);
      assert.equal(await f.evaluate(()=>document.body.scrollWidth<=innerWidth &&
        document.querySelector('.stage').scrollWidth<=document.querySelector('.stage').clientWidth),true);
      await f.evaluate(()=>Promise.all(['sort-workshop','sort-crates','sort-cover'].map(name=>{
        const image=new Image();image.src='assets/v2/'+name+'.webp';return image.decode();
      })));
      const zones=f.locator('.sort-zone');
      assert.equal(await zones.count(),3);
      assert.ok(await zones.evaluateAll(nodes=>nodes.every(node=>{
        const r=node.getBoundingClientRect();
        return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;
      })));
      // Accelerate only the real conveyor clock; no changes to the package bank,
      // order, speed, selected item, scoring, challenge length or campaign state.
      await f.evaluate(()=>{
        const a=round.arcade;
        while(a.state.boxes.length<4){a.elapsed+=.025;a.update(.025)}
      });
      await f.waitForFunction(()=>round.arcade.labels.length===4);
      if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g11play'+width+'.png'});
      const selected=()=>f.evaluate(()=>{
        const s=round.arcade.state;
        return {x:s.selected.x,y:s.selected.y,i:s.bins.findIndex(v=>v.en===s.selected.word.en)};
      });
      const first=await selected();
      const at=(x,y)=>[box.x+box.width*x/900,box.y+box.height*y/600];
      const from=at(first.x,first.y), to=at(190+first.i*260,482);
      if(width===1280){
        await page.mouse.move(...from);await page.mouse.down();
        await page.mouse.move(...to,{steps:3});await page.mouse.up();
      }else{
        const cdp=await page.context().newCDPSession(page);
        const touch=(type,[x,y])=>cdp.send('Input.dispatchTouchEvent',{type,
          touchPoints:['touchEnd','touchCancel'].includes(type)?[]:[{x,y}]});
        await touch('touchStart',from);await touch('touchMove',to);await touch('touchCancel',to);
        assert.deepEqual(await f.evaluate(()=>[round.arcade.score,round.arcade.lives]),[0,3]);
        const item=await selected();
        await touch('touchStart',at(item.x,item.y));await touch('touchMove',to);await touch('touchEnd',to);
      }
      await f.waitForFunction(()=>round.arcade.score===50&&round.arcade.state.selected);
      assert.equal(await f.evaluate(()=>scrollY),0);
      const second=await selected();
      if(width===1280){
        await page.keyboard.down(String(second.i+1));await page.keyboard.down(String(second.i+1));
        await page.keyboard.up(String(second.i+1));
      }else await zones.nth(second.i).tap();
      await f.waitForFunction(()=>round.arcade.score===100&&round.arcade.state.selected);
      await page.keyboard.press('p');assert.equal(await f.evaluate(()=>round.arcade.paused),true);
      assert.equal(await zones.first().isVisible(),false);
      await page.keyboard.press('p');
      if(width===390){
        for(let level=0;level<3;level++){
          if(level)await f.locator('#arcade-start').click();
          const outcome=await f.evaluate(()=>{
            const a=round.arcade,s=a.state;
            const keys=['ArrowLeft','ArrowDown','ArrowRight'];
            for(let step=0;step<2500&&a.running;step++){
              if(s.selected&&s.selected.x>90){
                const i=s.bins.findIndex(w=>w.en===s.selected.word.en);
                a.pressed.add(keys[i]);
              }
              a.elapsed+=.025;a.update(.025);a.pressed.clear();
            }
            return [a.score,s.correct,a.lives,s.bins.length];
          });
          assert.deepEqual(outcome,[1000,20,3,3]);
          await f.locator('#campaign-next').click();
          if(level<2)await f.locator('#campaign-next').click();
        }
        await f.locator('.result-banner').waitFor();
        const rows=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:sort-test')));
        assert.equal(rows.length,1);assert.equal(rows[0].id,'G11');assert.equal(rows[0].score,3000);
      }else{
        const current=await selected();
        await page.keyboard.press(['z','Space','x'][(current.i+1)%3]);
        await f.waitForFunction(()=>round.arcade.lives===2&&round.arcade.state.selected);
        // An immediate second wrong answer respects the host's protection window.
        const state=await f.evaluate(()=>{
          const a=round.arcade,s=a.state;
          const wrong=(s.bins.findIndex(v=>v.en===s.selected.word.en)+1)%3;
          a.pressed.add(['z',' ','x'][wrong]);a.update(.02);a.pressed.clear();
          const protectedLives=a.lives;
          for(let i=0;i<1500&&a.running;i++){
            a.elapsed+=.025;a.invincible=Math.max(0,(a.invincible||0)-.025);a.update(.025);
          }
          return [protectedLives,a.lives,a.score];
        });
        assert.deepEqual(state,[2,0,100]);
        await f.locator('.result-banner').waitFor();
        const rows=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:sort-test')));
        assert.equal(rows.length,1);assert.equal(rows[0].score,100);
      }
      assert.equal(await page.evaluate(()=>fees),1);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit, one record; PASS');
      await page.close();
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
