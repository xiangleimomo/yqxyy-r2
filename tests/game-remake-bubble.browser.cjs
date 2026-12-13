// Optional browser test: node tests/game-remake-bubble.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G07','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G07','G02','G06'],episodeKey:'bubble-test',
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
      assert.equal(await f.evaluate(()=>round.arcade.state.cells.size),65);
      assert.equal(await f.locator('.word-reader-chip').count(),4);
      assert.deepEqual(await f.locator('.word-reader-chip strong').allTextContents(),['apple','orange','grape','international']);
      if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g07play'+width+'.png'});
      const center=[box.x+box.width*.5,box.y+box.height*.4];
      if(width===1280){
        await page.mouse.move(...center);await page.mouse.down();
        await page.mouse.move(box.x-1,center[1]);await page.mouse.up();
        assert.equal(await f.evaluate(()=>round.arcade.state.ball),null);
        await page.keyboard.down('ArrowRight');
        await f.waitForFunction(()=>round.arcade.state.angle> -Math.PI/2+.04);
        await page.keyboard.up('ArrowRight');
        await page.keyboard.press('x');await f.waitForFunction(()=>round.arcade.state.current===1);
        await page.keyboard.press('Space');
      }else if(width===320){
        const cdp=await page.context().newCDPSession(page);
        const touch=(type,ratio)=>cdp.send('Input.dispatchTouchEvent',{type,
          touchPoints:type==='touchEnd'?[]:[{x:box.x+box.width*ratio,y:center[1]}]});
        await touch('touchStart',.37);await touch('touchMove',.5);
        assert.equal(await f.evaluate(()=>round.arcade.state.ball),null);
        await touch('touchEnd');
      }else await page.touchscreen.tap(...center);
      await f.waitForFunction(()=>round.arcade.state.ball!==null);
      await page.keyboard.press('p');
      assert.equal(await f.evaluate(()=>round.arcade.paused),true);
      await page.keyboard.press('p');
      await f.waitForFunction(()=>round.arcade.state.shots===1);
      assert.equal(await f.evaluate(()=>!round.arcade.state.ball && !scrollY),true);
      if(width===390){
        let total=0;
        for(let level=0;level<3;level++){
          if(level)await f.locator('#arcade-start').click();
          // A compact fixture exercises the real landing, adjacency, anchoring and finish.
          const result=await f.evaluate(()=>{
            const a=round.arcade,s=a.state;
            const before=a.score;
            s.cells.clear();
            const put=(r,c,color)=>s.cells.set(r+','+c,{r,c,color});
            put(0,6,s.current);put(0,7,s.current);
            put(1,7,(s.current+1)%4);put(2,8,(s.current+2)%4);
            const p={x:450,y:110};
            a.tap(p);a.release(p);
            for(let i=0;i<240 && s.ball;i++)a.update(1/60);
            return [s.cells.size,a.score-before,a.score];
          });
          assert.deepEqual(result.slice(0,2),[0,120]);
          total+=result[2];
          await f.locator('#campaign-next').click();
          if(level<2)await f.locator('#campaign-next').click();
        }
        const records=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:bubble-test')));
        assert.equal(records.length,1);assert.equal(records[0].score,total);assert.equal(records[0].id,'G07');
        console.log('Three controlled clearances, one final record:',total);
      }else{
        const checks=await f.evaluate(()=>{
          const a=round.arcade,s=a.state;
          const shoot=p=>{a.tap(p);a.release(p)};
          let bounced=false;
          for(let i=0;i<4;i++){
            shoot({x:i===0?1:440,y:i===0?485:50});
            if(!s.ball)throw Error('launch failed');
            const initial=s.ball;
            shoot({x:380,y:100});
            if(s.ball!==initial)throw Error('duplicate launch');
            for(let n=0;n<650 && s.ball;n++){
              const vx=s.ball.vx;
              a.update(1/60);
              if(s.ball&&s.ball.vx*vx<0)bounced=true;
            }
          }
          const outcome=[s.shots,s.drop,bounced];
          s.cells.set('11,1',{r:11,c:1,color:0});
          shoot({x:450,y:100});
          for(let n=0;n<240 && s.ball;n++)a.update(1/60);
          return outcome;
        });
        assert.deepEqual(checks,[5,25,true]);
        assert.match(await f.locator('.result-banner').innerText(),/底线/);
        assert.equal(await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:bubble-test')).length),1);
      }
      assert.equal(await page.evaluate(()=>fees),1);
      assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit; PASS');
      await page.close();
    }
  } finally { await browser.close(); }
}
run().catch(err=>{console.error(err);process.exitCode=1});
