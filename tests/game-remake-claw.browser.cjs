// Optional browser test: node tests/game-remake-claw.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G08','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G08','G02','G06'],episodeKey:'claw-test',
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
      assert.equal(await f.evaluate(()=>innerWidth),width);
      const canvas=f.locator('canvas');
      const box=await canvas.boundingBox();
      assert.ok(box.width>160&&box.height>140 && box.x>=0&&box.x+box.width<=width+1);
      assert.equal(await f.evaluate(()=>document.body.scrollWidth<=innerWidth &&
        document.querySelector('.stage').scrollWidth<=document.querySelector('.stage').clientWidth),true);
      await f.waitForFunction(()=>performance.getEntriesByType('resource').some(v=>v.name.endsWith('claw-plush.webp')));
      await f.evaluate(()=>Promise.all(['claw-cabinet','claw-plush','claw-cover'].map(name=>{
        const image=new Image();image.src='assets/v2/'+name+'.webp';return image.decode();
      })));
      assert.equal(await f.evaluate(()=>round.arcade.state.items.length),14);
      assert.deepEqual(await f.locator('.word-reader-chip strong').allTextContents(),['apple','orange','grape','international']);
      if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g08play'+width+'.png'});
      const center=x=>[box.x+box.width*x/900,box.y+box.height*.54];
      const targetX=()=>f.evaluate(()=>{
        const a=round.arcade, items=a.state.items;
        return items.find(i=>i.word.en===a.target.en&&!items.some(j=>j.x===i.x&&j.y<i.y)).x;
      });
      // Only fast-forward animation ticks, never change targets, scores, tries or prizes.
      const step=()=>f.evaluate(()=>{
        const a=round.arcade, s=a.state;
        const phases=new Set();let n=0;
        while(!round.done && round.arcade===a && s.phase!=='move' && n++<900){
          phases.add(s.phase);a.elapsed+=1/60;a.update(1/60);a.pressed.clear();
        }
        if(n>=900)throw Error('claw failed to return');
        return {phases:[...phases],tries:s.tries,won:s.won,score:a.score,items:s.items.length};
      });
      if(width===1280){
        await page.mouse.move(...center(320));await page.mouse.down();
        await page.mouse.move(box.x-1,box.y+20);await page.mouse.up();
        assert.equal(await f.evaluate(()=>round.arcade.state.tries),5);
        await page.keyboard.down('ArrowRight');
        await f.waitForFunction(()=>round.arcade.state.x===845);
        await page.keyboard.up('ArrowRight');
        await page.keyboard.down('Space');await page.keyboard.down('Space');
        await f.waitForFunction(()=>round.arcade.state.phase==='down');
        await page.keyboard.press('p');
        assert.equal(await f.evaluate(()=>round.arcade.paused),true);
        await page.keyboard.up('Space');await page.keyboard.press('p');
        const miss=await step();
        assert.deepEqual([miss.tries,miss.score,miss.items],[4,0,14]);
        assert.ok(!miss.phases.includes('deliver'));
      }else if(width===390){
        const cdp=await page.context().newCDPSession(page);
        const touch=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:
          [{x:center(x)[0],y:center(x)[1]}]});
        await touch('touchStart',140);await touch('touchMove',await targetX());
        assert.equal(await f.evaluate(()=>round.arcade.state.tries),5);
        await touch('touchEnd');
        assert.equal(await f.evaluate(()=>round.arcade.state.tries),4);
        await page.touchscreen.tap(...center(320));
        const first=await step();
        assert.deepEqual(first,{phases:['down','up','deliver','drop','return'],tries:4,won:1,score:200,items:13});
        for(let level=0;level<3;level++){
          if(level)await f.locator('#arcade-start').click();
          for(let hit=level?1:2;hit<=3;hit++){
            await page.touchscreen.tap(...center(await targetX()));
            const result=await step();
            assert.equal(result.won,hit);assert.equal(result.score,hit*200);
          }
          await f.locator('#campaign-next').click();
          if(level<2)await f.locator('#campaign-next').click();
        }
        await f.locator('.result-banner').waitFor();
        const records=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:claw-test')));
        assert.equal(records.length,1);assert.equal(records[0].score,1800);assert.equal(records[0].id,'G08');
      }else{
        const wrong=await f.evaluate(()=>round.arcade.state.items.find(i=>i.word.en!==round.arcade.target.en).x);
        await page.touchscreen.tap(...center(wrong));
        const result=await step();
        assert.deepEqual([result.tries,result.won,result.score,result.items],[4,0,30,13]);
        for(let n=0;n<4;n++){
          await page.touchscreen.tap(...center(140));await step();
        }
        assert.match(await f.locator('.result-banner').innerText(),/机会用完了/);
        const records=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:claw-test')));
        assert.equal(records.length,1);assert.equal(records[0].score,30);
      }
      assert.equal(await page.evaluate(()=>fees),1);
      assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit; PASS');
      await page.close();
    }
  } finally { await browser.close(); }
}
run().catch(err=>{console.error(err);process.exitCode=1});
