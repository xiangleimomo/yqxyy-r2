// Optional browser test: node tests/game-remake-miner.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    source.postMessage({type:'episode-games:init',ids:['G04','G02','G06'],episodeKey:'miner-test',
      words:['apple','orange','grape','international','train','school','red','green','river','stone','hello','tomato']
      .map((en,i)=>({en,zh:['苹果','橙子','葡萄','国际的','火车','学校','红色','绿色','河流','石头','你好','番茄'][i]}))},origin);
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
      assert.equal(await f.evaluate(()=>round.arcade.state.items.length),18);
      assert.equal(await f.evaluate(()=>round.arcade.state.items.filter(i=>i.rock).length),5);
      assert.equal(await f.evaluate(()=>innerWidth),width);
      assert.equal(await f.evaluate(()=>document.body.scrollWidth<=innerWidth &&
        document.querySelector('.stage').scrollWidth<=document.querySelector('.stage').clientWidth),true);
      if(width===1280)await page.keyboard.press('Space');
      else await f.locator('canvas').tap();
      await f.waitForFunction(()=>round.arcade.state.phase!=='swing');
      await page.keyboard.press('p');assert.equal(await f.evaluate(()=>round.arcade.paused),true);
      await page.keyboard.press('p');assert.equal(await f.evaluate(()=>round.arcade.paused),false);
      // Advance the original update function in small ticks. Place the swing at a known
      // time for each shot, using the game's own unmodified ore positions and weights.
      const levels=width===390?3:1;
      let total=0;
      for(let level=1;level<=levels;level++){
        if(level!==1)await f.locator('#arcade-start').click();
        const report=await f.evaluate(() => {
          const a=round.arcade, state=a.state, dt=.01;
          let ticks=0, hits=0, expected=0;
          function step() {
            if(++ticks>7000)throw Error('round did not settle');
            a.elapsed+=dt;a.update(dt);a.pressed.clear();
          }
          while(state.phase!=='swing')step();
          expected=a.score;
          while(a.score<500 && !round.done) {
            const item=state.items.filter(i=>!i.rock).sort((u,v)=>u.y-v.y)[0];
            const angle=Math.atan2(item.x-450,item.y-95);
            a.elapsed=Math.asin(Math.max(-1,Math.min(1,angle/1.25)))/1.5;
            a.update(0);a.tap();
            while(state.phase==='extend' && !round.done)step();
            const caught=state.items.find(i=>i.taken);
            if(!caught)throw Error('missed aligned ore');
            const before=state.tip(), radius=caught.r;
            step();
            const after=state.tip(), speed=Math.hypot(before.x-after.x,before.y-after.y)/dt;
            if(Math.abs(speed-(caught.rock?70:150-radius*2))>.01)throw Error('wrong pull speed');
            expected+=caught.rock?20:Math.round(radius*5)+(caught.word.en===a.target.en?150:0);
            while(state.phase==='retract' && !round.done)step();
            if(a.score!==expected)throw Error('incorrect score');
            hits++;
          }
          while(!round.done && round.arcade===a)step();
          return {score:a.score,hits};
        });
        assert.ok(report.hits>0 && report.score>=500);
        total+=report.score;
        await f.locator('#campaign-next').click();
        if(level<levels)await f.locator('#campaign-next').click();
      }
      if(levels===3){
        await f.locator('.result-banner').waitFor();
        const records=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:miner-test')));
        assert.equal(records.length,1);
        assert.deepEqual([records[0].id,records[0].score],['G04',total]);
      }
      assert.equal(await page.evaluate(()=>fees),1);
      assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': '+levels+' wave(s), score '+total+', one debit; PASS');
      await page.close();
    }
  } finally { await browser.close(); }
}
run().catch(err=>{console.error(err);process.exitCode=1});
