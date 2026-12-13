// Optional browser test: node tests/game-remake-breakout.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G17','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G17','G02','G06'],episodeKey:'breakout-test',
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
      await page.addInitScript(()=>{Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{localService:true,lang:'en-US'}],cancel(){},speak(msg){window.spokenWord=msg.text}}});window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}});
      await page.goto('http://localhost/');
      const f=page.frames()[1];
      await f.locator('.card button').first().click();
      const start=f.locator('#arcade-start');
      await start.focus();await page.keyboard.press('Enter');
      await f.waitForFunction(()=>round.arcade.running && document.querySelector("#mission button").textContent.length>0);
      assert.equal(await f.evaluate(()=>innerWidth),width);
      const canvas=f.locator('canvas');
      const box=await canvas.boundingBox();
      assert.ok(box.width>160&&box.height>140 && box.x>=0&&box.x+box.width<=width+1);
      assert.equal(await f.evaluate(()=>document.body.scrollWidth<=innerWidth &&
        document.querySelector('.stage').scrollWidth<=document.querySelector('.stage').clientWidth),true);
      await f.evaluate(()=>Promise.all(['breakout-ruins','breakout-cover','breakout-atlas'].map(name=>{
        const image=new Image();image.src='assets/v2/'+name+'.webp';return image.decode();
      })));
      if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g17play'+width+'.png'});
      const terms=f.locator('#mission button');
      assert.deepEqual(await terms.locator('span').allTextContents(),['apple','orange','international']);
      assert.ok(await terms.evaluateAll(buttons=>buttons.every(b=>b.scrollWidth<=b.clientWidth+1&&b.getBoundingClientRect().bottom<=innerHeight)));
      await terms.last().click();
      assert.equal(await f.evaluate(()=>window.spokenWord),'international');
      await canvas.focus();await page.keyboard.down('ArrowLeft');
      await f.waitForFunction(()=>round.arcade.state.paddle.x<445);await page.keyboard.up('ArrowLeft');
      await page.keyboard.press('p');assert.ok(await f.evaluate(()=>round.arcade.paused));await page.keyboard.press('p');
      if(width===1280){
        await page.keyboard.down('Space');await page.keyboard.down('Space');await page.keyboard.up('Space');
      }else{
        const cdp=await page.context().newCDPSession(page);
        const send=(type,u)=>cdp.send('Input.dispatchTouchEvent',{type,
          touchPoints:['touchCancel','touchEnd'].includes(type)?[]:[{x:box.x+box.width*u,y:box.y+box.height*.7}]});
        const drag=expected=>f.waitForFunction(value=>round.arcade.state.dragging===value,expected,{timeout:1500});
        await send('touchStart',.5);await drag(true);await send('touchMove',.75);
        await f.waitForFunction(()=>round.arcade.state.paddle.x>600);
        await send('touchCancel');await drag(false);
        await send('touchStart',.4);await drag(true);
        await canvas.evaluate(node=>node.dispatchEvent(new TouchEvent('touchcancel')));
        await send('touchEnd');await drag(false);
        assert.ok(await f.evaluate(()=>round.arcade.state.ball.stuck));
        await page.touchscreen.tap(box.x+box.width*.5,box.y+box.height*.8);
      }
      await f.waitForFunction(()=>!round.arcade.state.ball.stuck);
      const evidence=await f.evaluate(()=>{
        const a=round.arcade,{ball,paddle,bricks}=a.state;
        const initial=ball.vx===150&&ball.vy===-300;
        const mapping=bricks.every((b,i)=>b.word===a.pool[i%a.pool.length]);
        paddle.x=450;Object.assign(ball,{x:480,y:520,vx:0,vy:300});a.update(.02);
        const angle=ball.vx>0&&ball.vy<0&&Math.abs(Math.hypot(ball.vx,ball.vy)-310)<.001;
        Object.assign(ball,{x:11,y:12,vx:-200,vy:-200});a.update(.02);
        const bounds=ball.vx===200&&ball.vy===200;
        // Exact RNG boundaries. Only inputs and positions are controlled.
        const saved=Math.random;
        function hit(i,n,m){
          const b=bricks[i],values=[n,m];
          Object.assign(ball,{x:b.x+35,y:b.y+15,vx:120,vy:-100});
          try{Math.random=()=>values.shift();a.update(.01)}finally{Math.random=saved}
          return a.state.drops[0];
        }
        const noDrop=!hit(0,.2,0);
        const wide=hit(1,.1999,.4999);
        Object.assign(wide,{x:450,y:520});Object.assign(ball,{x:350,y:415});a.update(.01);
        const width=paddle.w;
        const slow=hit(2,.19,.5);
        Object.assign(slow,{x:450,y:520});Object.assign(ball,{x:350,y:415,vx:200,vy:-200});a.update(.01);
        const slowOnce=ball.vx===160&&ball.vy===-160&&!a.state.drops.length;
        Object.assign(ball,{x:15,y:619,vy:220});a.update(.02);
        return [initial,mapping,angle,bounds,noDrop,wide.type,width,slow.type,slowOnce,paddle.w,a.lives,ball.stuck,a.score];
      });
      assert.deepEqual(evidence,[true,true,true,true,true,'wide',190,'slow',true,120,2,true,60]);
      assert.equal(await f.evaluate(()=>scrollY),0);
      if(width===320){
        const result=await f.evaluate(()=>{
          const a=round.arcade,b=a.state.ball;
          for(let i=0;i<3;i++){
            if(i)a.invincible=0;
            a.tap();Object.assign(b,{x:15,y:619,vy:220});a.update(.02);
            if(!i&&a.lives!==2)throw Error('immunity missed');
          }
          a.update(.025);return [a.running,a.lives,a.score];
        });
        assert.deepEqual(result,[false,0,60]);
      }else{
        for(let level=0;level<3;level++){
          if(level){
            await f.locator('#campaign-next').click();await f.locator('#campaign-next').click();
            await f.locator('#arcade-start').click();
          }
          await f.locator('.flux-pull').click();
          const result=await f.evaluate(()=>{
            const a=round.arcade,s=a.state;
            const start=[s.ball.vx,s.ball.vy,s.bricks.filter(b=>b.hp===2).length];
            for(let i=0;i<65&&a.running;i++){
              const b=s.bricks.find(b=>b.hp>0);
              if(!b)throw Error('lost settlement');
              Object.assign(s.ball,{x:b.x+35,y:b.y+15});
              a.elapsed+=.01;a.update(.01);
            }
            a.update(.02);return [...start,a.score,s.bricks.every(b=>b.hp===0),a.running];
          });
          assert.deepEqual(result,[150,-300-level*20,level?10:0,level?1200:1000,true,false]);
        }
        await f.locator('#campaign-next').click();
      }
      await f.locator('.result-banner').waitFor();
      const rows=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:breakout-test')));
      assert.equal(rows.length,1);assert.equal(rows[0].id,'G17');assert.equal(rows[0].score,width===320?60:3400);
      assert.equal(await page.evaluate(()=>fees),1);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit, one record, '+rows[0].score+' points; PASS');
      await page.close();
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
