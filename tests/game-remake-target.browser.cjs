// Optional browser test: node tests/game-remake-target.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G14','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G14','G02','G06'],episodeKey:'target-test',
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
      await f.waitForFunction(()=>round.arcade.running && document.querySelector(".prism-preview").textContent.length>0);
      assert.equal(await f.evaluate(()=>innerWidth),width);
      const canvas=f.locator('canvas');
      const box=await canvas.boundingBox();
      assert.ok(box.width>160&&box.height>140 && box.x>=0&&box.x+box.width<=width+1);
      assert.equal(await f.evaluate(()=>document.body.scrollWidth<=innerWidth &&
        document.querySelector('.stage').scrollWidth<=document.querySelector('.stage').clientWidth),true);
      await f.evaluate(()=>Promise.all(['target-club','target-cover'].map(name=>{
        const image=new Image();image.src='assets/v2/'+name+'.webp';return image.decode();
      })));
      if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g14play'+width+'.png'});
      await f.getByRole('button',{name:'计分',exact:true}).click();
      assert.equal(await f.evaluate(()=>round.arcade.paused),true);
      assert.match(await f.locator('#arcade-cover p').textContent(),/双倍/);
      if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g14rules'+width+'.png'});
      await f.locator('#arcade-pause').click();
      await canvas.focus();await page.keyboard.down('ArrowRight');
      await f.waitForFunction(()=>round.arcade.state.cursor.x>460);await page.keyboard.up('ArrowRight');
      // A real narrow-screen touch in the upper single-20 region also checks
      // the non-square portrait coordinate transform.
      const x=box.x+box.width*(width===320?.5:.04),y=box.y+box.height*(width===320?.20:.07);
      if(width===1280){
        await page.mouse.move(x,y);await page.keyboard.down('Space');await page.keyboard.down('Space');
        await page.keyboard.up('Space');
      }else{
        const cdp=await page.context().newCDPSession(page);
        const touch=(type,X=x,Y=y)=>cdp.send('Input.dispatchTouchEvent',{type,
          touchPoints:['touchCancel','touchEnd'].includes(type)?[]:[{x:X,y:Y}]});
        await touch('touchStart');await touch('touchMove',x+15,y+5);await touch('touchCancel');
        assert.equal(await f.evaluate(()=>round.arcade.state.used),0);
        await page.touchscreen.tap(x,y);
      }
      await f.waitForFunction(()=>round.arcade.state.used===1);
      assert.equal(await f.evaluate(()=>round.arcade.state.remaining),width===320?281:301);
      assert.equal(await f.evaluate(()=>scrollY),0);
      let total=width===320?20:0;
      for(let level=0;level<(width===320?1:3);level++){
        if(level){
          await f.locator('#campaign-next').click();await f.locator('#campaign-next').click();
          await f.locator('#arcade-start').click();
        }
        // Exercise the existing 301 reducer through the host input API. No score,
        // turn, remaining, balance or settlement state is injected by the test.
        const result=await f.evaluate(({level,fail})=>{
          const a=round.arcade,s=a.state;
          const hit=(index,r)=>{
            a.elapsed+=.5;a.update(.5);
            const angle=index*Math.PI/10;
            a.tap({x:450+Math.sin(angle)*r*1.35-Math.sin(a.elapsed*3.4)*11,
              y:285-Math.cos(angle)*r*1.35-Math.cos(a.elapsed*2.7)*11});
            const n=s.used;s.throwDart();
            if(s.used!==n)throw Error('cooldown violated');
          };
          const t20=()=>hit(0,103),t7=()=>hit(12,103),center=()=>hit(0,0);
          if(fail){
            for(let i=0;i<44;i++)hit(0,186);
            return [a.running,s.turn,s.remaining,a.score];
          }
          const checks=[];
          if(!level){
            hit(0,186);hit(0,186);checks.push([s.turn,s.used,s.remaining]);
            t20();t20();t20();checks.push([s.turn,s.used,s.remaining]);
            t20();t20();checks.push([s.turn,s.used,s.remaining]); // left 1
            t20();center();hit(15,80);checks.push([s.turn,s.used,s.remaining]); // single zero
            t20();center();hit(0,80);checks.push([s.turn,s.used,s.remaining]); // underflow
            t20();
          }else {t20();t20();t20();t20()}
          if(level===2){hit(15,80);center()}else{t7();hit(0,166)}
          return [a.running,s.remaining,a.score,checks];
        },{level,fail:width===320});
        if(width===320)assert.deepEqual(result,[false,15,281,20]);
        else {
          assert.deepEqual(result,[false,0,[1041,761,751][level],level?[]:
            [[2,0,301],[3,0,121],[4,0,121],[5,0,121],[6,0,121]]]);
          total+=result[2];
        }
      }
      if(width!==320)await f.locator('#campaign-next').click();
      await f.locator('.result-banner').waitFor();
      const rows=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:target-test')));
      assert.equal(rows.length,1);assert.equal(rows[0].id,'G14');assert.equal(rows[0].score,total);
      assert.equal(await page.evaluate(()=>fees),1);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit, one record, '+total+' points; PASS');
      await page.close();
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
