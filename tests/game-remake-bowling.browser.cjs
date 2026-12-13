// Optional browser test: node tests/game-remake-bowling.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G13','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G13','G02','G06'],episodeKey:'bowling-test',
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
      await f.evaluate(()=>Promise.all(['bowling-alley','bowling-atlas','bowling-cover'].map(name=>{
        const image=new Image();image.src='assets/v2/'+name+'.webp';return image.decode();
      })));
      assert.equal(await f.locator('.lane-scores > span').count(),10);
      assert.ok(await f.locator('.lane-scores > span').evaluateAll(nodes=>nodes.every(cell=>
        cell.scrollWidth<=cell.clientWidth+1&&cell.getBoundingClientRect().right<=innerWidth+1)));
      if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g13play'+width+'.png'});
      const phase=()=>f.evaluate(()=>round.arcade.state.phase);
      await canvas.focus();await page.keyboard.press('p');
      assert.ok(await f.evaluate(()=>round.arcade.paused));await page.keyboard.press('p');
      await page.keyboard.down('ArrowRight');await f.waitForFunction(()=>round.arcade.state.aim>452);
      await page.keyboard.up('ArrowRight');
      const x=box.x+box.width/2,y=box.y+box.height*.79;
      if(width===1280){
        await page.keyboard.down('Space');await page.keyboard.down('Space');await page.keyboard.up('Space');
        await f.waitForFunction(()=>round.arcade.state.phase==='power');
      }else{
        const cdp=await page.context().newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
        assert.equal(await phase(),'aim');
        await page.touchscreen.tap(x,y);
      }
      assert.equal(await phase(),'power');
      if(width===1280)await f.locator('.lane-action').click();
      else await page.touchscreen.tap(x,y);
      assert.equal(await phase(),'rolling');
      // Level one runs all actual throws, pin collisions and follow-ups.
      const physical=await f.evaluate(()=>{
        const a=round.arcade;
        const throwKey=()=>{a.pressed.add(' ');a.update(.02);a.pressed.clear()};
        for(let n=0;n<22&&a.running;n++){
          if(a.state.phase==='aim'){throwKey();throwKey()}
          for(let i=0;i<140&&a.state.phase==='rolling'&&a.running;i++){a.elapsed+=.02;a.update(.02)}
        }
        return [a.score,a.state.rolls.length,Arcade.bowlingScore(a.state.rolls)];
      });
      assert.equal(physical[0],physical[2]);assert.ok(physical[1]>=11&&physical[1]<=21);
      let total=physical[0];
      const zero=Array(18).fill(0);
      const cases={
        390:[[Array(12).fill(10),300,'XXX'],[[...zero,10,6,4],20,'X6/']],
        1280:[[[...zero,10,7,0],17,'X7–'],[[...zero,5,5,10],20,'5/X']],
        320:[[Array(21).fill(5),150,'5/5'],[Array(20).fill(0),0,'––']],
        740:[[[...zero,0,10,10],20,'–/X'],[[...zero,7,3,5],15,'7/5']]
      };
      for(const [throws,expected,marks] of cases[width]){
        await f.locator('#campaign-next').click();
        await f.locator('#campaign-next').click();
        await f.locator('#arcade-start').click();
        // Controlled racks: only pin positions change, never counts, score,
        // frame, roll history, transitions or completion state.
        const result=await f.evaluate(sequence=>{
          const a=round.arcade;
          for(const n of sequence){
            if(!a.running)throw Error('early settlement');
            a.tap({x:450},{isPrimary:true,button:0,pointerId:1});
            a.release(null,{pointerId:1});
            a.pressed.add(' ');a.update(.01);a.pressed.clear();
            a.state.pins.filter(p=>!p.down).forEach((p,i)=>{
              p.x=i<n?450:600;p.y=170;
            });
            for(let i=0;i<140&&a.running&&a.state.phase==='rolling';i++){a.elapsed+=.02;a.update(.02)}
          }
          return [a.score,a.state.rolls,a.running];
        },throws);
        assert.deepEqual(result,[expected,throws,false]);
        const tenth=f.locator('.campaign-checkpoint .lane-scores > span').last();
        assert.equal(await tenth.locator('b').textContent(),marks);
        assert.equal(await tenth.locator('strong').textContent(),String(expected));
        assert.ok(await tenth.evaluate(cell=>cell.scrollWidth<=cell.clientWidth+1));
        if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g13card'+width+'.png'});
        total+=expected;
      }
      await f.locator('#campaign-next').click();
      await f.locator('.result-banner').waitFor();
      const rows=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:bowling-test')));
      assert.equal(rows.length,1);assert.equal(rows[0].id,'G13');assert.equal(rows[0].score,total);
      assert.equal(await page.evaluate(()=>fees),1);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit, one record, '+total+' points; PASS');
      await page.close();
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
