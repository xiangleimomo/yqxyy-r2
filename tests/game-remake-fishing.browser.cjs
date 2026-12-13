// Optional browser test: node tests/game-remake-fishing.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G10','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G10','G02','G06'],episodeKey:'fishing-test',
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
      await f.evaluate(()=>Promise.all(['fishing-reef','fishing-fish','fishing-cover'].map(name=>{
        const image=new Image();image.src='assets/v2/'+name+'.webp';return image.decode();
      })));
      assert.equal(await f.evaluate(()=>round.arcade.state.fish.length),12);
      assert.deepEqual(await f.locator('.word-reader-chip strong').allTextContents(),['apple','orange','grape','international']);
      if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g10play'+width+'.png'});
      // Position one real lesson fish in a known lane. All collision, timing, tension,
      // random target selection and scoring run through the production update function.
      const setup=correct=>f.evaluate(correct=>{
        const a=round.arcade,s=a.state;
        if(s.phase!=='idle')throw Error('not idle');
        const fish=s.fish.find(v=>(v.word.en===a.target.en)===correct);
        s.fish.forEach((v,i)=>Object.assign(v,{x:58+i*18,y:340+12*i,vx:35}));
        Object.assign(fish,{x:480,y:262,vx:-35});
      },correct);
      const button=f.locator('.arcade-actions [data-key=" "]');
      const waitReel=()=>f.waitForFunction(()=>round.arcade.state.phase==='reel');
      const settle=mode=>f.evaluate(mode=>{
        const a=round.arcade,s=a.state,dt=1/60;
        let pulling=false,steps=0;
        while(!round.done&&round.arcade===a&&s.phase!=='idle'&&steps++<800){
          if(mode==='land'){
            if(s.tension<.44)pulling=true;
            if(s.tension>.8)pulling=false;
          }else pulling=mode==='high';
          if(pulling)a.keys.add(' ');else a.keys.delete(' ');
          a.elapsed+=dt;a.update(dt);a.pressed.clear();
        }
        a.keys.delete(' ');
        if(steps>=800)throw Error('line never returned');
        return [s.caught,a.score,s.fish.length,s.tension];
      },mode);
      await setup(true);
      if(width===1280){
        await page.keyboard.press('Space');await waitReel();
        await button.focus();await page.keyboard.down('Space');
        await f.waitForFunction(()=>round.arcade.state.tension>.54);
        await f.locator('#arcade-pause').focus();
        await f.waitForFunction(()=>round.arcade.state.tension<.48);
        await page.keyboard.up('Space');
        await page.keyboard.press('p');assert.equal(await f.evaluate(()=>round.arcade.paused),true);
        await page.keyboard.press('p');
      }else{
        await page.touchscreen.tap(box.x+box.width/2,box.y+box.height*.41);
        await waitReel();
        const cdp=await page.context().newCDPSession(page);
        const b=await button.boundingBox();
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
        await f.waitForFunction(()=>round.arcade.state.tension>.54);
        await cdp.send('Input.dispatchTouchEvent',{type:width===320?'touchCancel':'touchEnd',touchPoints:[]});
        await f.waitForFunction(()=>!round.arcade.keys.has(' ')&&!round.arcade.pointer.down&&round.arcade.state.tension<.48);
        assert.equal(await f.evaluate(()=>scrollY),0);
      }
      if(width===390){
        assert.deepEqual((await settle('land')).slice(0,3),[1,150,12]);
        for(let level=0;level<3;level++){
          if(level)await f.locator('#arcade-start').click();
          for(let hit=level?1:2;hit<=5;hit++){
            await setup(true);
            await f.evaluate(()=>round.arcade.tap({x:450,y:155}));
            const result=await settle('land');
            assert.deepEqual(result.slice(0,3),[hit,hit*150,12]);
          }
          await f.locator('#campaign-next').click();
          if(level<2)await f.locator('#campaign-next').click();
        }
        await f.locator('.result-banner').waitFor();
        const records=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:fishing-test')));
        assert.equal(records.length,1);assert.equal(records[0].score,2250);assert.equal(records[0].id,'G10');
      }else{
        const low=await settle('low');
        assert.deepEqual(low.slice(0,3),[0,0,12]);assert.ok(low[3]<=0);
        await setup(true);await f.evaluate(()=>round.arcade.tap({x:450,y:150}));
        const high=await settle('high');
        assert.deepEqual(high.slice(0,3),[0,0,12]);assert.ok(high[3]>=1);
        await setup(false);await f.evaluate(()=>round.arcade.tap({x:450,y:150}));
        assert.deepEqual((await settle('land')).slice(0,3),[0,30,12]);
        await f.evaluate(()=>{const a=round.arcade;while(a.running){a.elapsed+=.035;a.update(.035)}});
        assert.match(await f.locator('.result-banner').innerText(),/时间结束/);
        const records=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:fishing-test')));
        assert.equal(records.length,1);assert.equal(records[0].score,30);
      }
      assert.equal(await page.evaluate(()=>fees),1);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit; PASS');
      await page.close();
    }
  } finally { await browser.close(); }
}
run().catch(err=>{console.error(err);process.exitCode=1});
