// Optional browser test: node tests/game-remake-magnet.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G15','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G15','G02','G06'],episodeKey:'magnet-test',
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
      await f.waitForFunction(()=>round.arcade.running && document.querySelector(".flux-preview").textContent.length>0);
      assert.equal(await f.evaluate(()=>innerWidth),width);
      const canvas=f.locator('canvas');
      const box=await canvas.boundingBox();
      assert.ok(box.width>160&&box.height>140 && box.x>=0&&box.x+box.width<=width+1);
      assert.equal(await f.evaluate(()=>document.body.scrollWidth<=innerWidth &&
        document.querySelector('.stage').scrollWidth<=document.querySelector('.stage').clientWidth),true);
      await f.evaluate(()=>Promise.all(['magnet-lab','magnet-cover','magnet-atlas'].map(name=>{
        const image=new Image();image.src='assets/v2/'+name+'.webp';return image.decode();
      })));
      if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g15play'+width+'.png'});
      assert.deepEqual(await f.locator('.word-reader-chip strong').allTextContents(),['apple','orange','international']);
      await f.locator('.flux-term').click();
      assert.equal(await f.evaluate(()=>window.spokenWord),'apple');
      await canvas.focus();await page.keyboard.down('ArrowRight');
      await f.waitForFunction(()=>round.arcade.state.player.x>452);
      await page.keyboard.up('ArrowRight');
      await page.keyboard.down('Space');
      assert.ok(await f.evaluate(()=>round.arcade.state.pulling));
      await page.keyboard.press('p');
      assert.ok(await f.evaluate(()=>round.arcade.paused&&!round.arcade.state.pulling));
      await page.keyboard.up('Space');await page.keyboard.press('p');
      const toScreen=(x,y)=>[box.x+box.width*x/900,box.y+box.height*y/600];
      if(width!==1280){
        const cdp=await page.context().newCDPSession(page);
        const send=(type,[x,y])=>cdp.send('Input.dispatchTouchEvent',{type,
          touchPoints:['touchCancel','touchEnd'].includes(type)?[]:[{x,y}]});
        const button=await f.locator('.flux-pull').boundingBox();
        const at=[button.x+button.width*.5,button.y+button.height*.5];
        // CDP can acknowledge dispatch before the renderer receives cancellation.
        const waitPull=expected=>f.waitForFunction(value=>round.arcade.state.pulling===value,expected,{timeout:1500});
        await send('touchStart',at);
        await waitPull(true);
        await send('touchCancel',at);
        await waitPull(false);
        await send('touchStart',toScreen(450,320));
        await send('touchMove',toScreen(435,325));
        await f.waitForFunction(()=>round.arcade.state.pulling&&round.arcade.state.player.x<440);
        await send('touchCancel',at);
        await waitPull(false);
        // Simulate a WebView losing the pointer event. A subsequent release
        // cannot place the magnet or resume the cancelled hold.
        await send('touchStart',at);await waitPull(true);
        await f.locator('.flux-pull').evaluate(node=>node.dispatchEvent(new TouchEvent('touchcancel')));
        await waitPull(false);await send('touchEnd',at);
        const before=await f.evaluate(()=>({...round.arcade.state.player}));
        await send('touchStart',toScreen(before.x,before.y));await waitPull(true);
        await canvas.evaluate(node=>node.dispatchEvent(new TouchEvent('touchcancel')));
        await waitPull(false);await send('touchEnd',at);
        assert.deepEqual(await f.evaluate(()=>round.arcade.state.player),before);
      }
      // A real press releases onto the first letter. Repeated p must then
      // consume two different tiles and must not credit the first tile twice.
      const first=await f.evaluate(()=>{
        const a=round.arcade,s=a.state;
        const tile=s.letters.find(l=>l.ch===a.target.en[0]);
        return [tile.x,tile.y];
      });
      if(width===1280)await page.mouse.click(...toScreen(...first));
      else await page.touchscreen.tap(...toScreen(...first));
      await f.waitForFunction(()=>round.arcade.score===30&&round.arcade.state.index===1);
      assert.equal(await f.evaluate(()=>scrollY),0);
      // Isolate a distractor and verify attraction, inertial release,
      // edge rebound, wrong-letter penalty and its one-second immunity.
      const observed=await f.evaluate(()=>{
        const a=round.arcade,s=a.state,l=s.letters.find(v=>v.ch==='x');
        Object.assign(s.player,{x:450,y:320});
        Object.assign(l,{x:560,y:320,vx:0,vy:0});
        a.keys.add(' ');a.update(.025);a.keys.clear();const prior=l.x;
        a.update(.025);const drifting=l.x<prior&&l.vx<0;
        Object.assign(l,{x:874,y:320,vx:100});a.update(.025);const rebound=l.vx<0&&l.x===875;
        Object.assign(l,{x:466,y:320,vx:0,vy:0});a.update(.025);a.update(.025);
        const wrong=[s.index,a.score,l.vx>0,l.cool>0];
        Object.assign(l,{x:780,y:120,vx:0,vy:0});
        return [drifting,rebound,...wrong];
      });
      assert.deepEqual(observed,[true,true,1,25,true,true]);
      let total=25;
      if(width===320){
        const result=await f.evaluate(()=>{
          const a=round.arcade;
          a.elapsed=89.99;a.update(.01);const before=a.running;
          a.elapsed=90;a.update(.01);a.update(.01);return [before,a.running,a.score];
        });
        assert.deepEqual(result,[true,false,25]);
      }else{
        const seen=[];
        for(let level=0;level<3;level++){
          if(level){
            await f.locator('#campaign-next').click();await f.locator('#campaign-next').click();
            await f.locator('#arcade-start').click();
          }
          const outcome=await f.evaluate(()=>{
            const a=round.arcade,s=a.state,seen=[];
            // Space the production tiles to isolate the intended collision on
            // each tick. Do not inject target, score, index, cooldown or result.
            for(let i=0;i<70&&a.running;i++){
              if(!seen.includes(a.target.en))seen.push(a.target.en);
              const tile=s.letters.find(v=>v.ch===a.target.en[s.index]&&!v.cool);
              if(!tile)throw Error('missing current letter');
              s.letters.forEach((v,j)=>Object.assign(v,{x:75+j%8*95,y:120+Math.floor(j/8)*100}));
              Object.assign(s.player,{x:tile.x,y:tile.y});a.elapsed+=.025;a.update(.025);
            }
            const score=a.score;a.update(.025);
            return {seen,score,late:a.score,completed:s.completed};
          });
          const expected=outcome.seen.join('').length*30-(level?0:5);
          assert.equal(outcome.completed,outcome.seen.length);
          assert.equal(outcome.score,expected);assert.equal(outcome.late,expected);
          seen.push(...outcome.seen);total=level?total+expected:expected;
        }
        assert.deepEqual(seen.sort(),['apple','orange','international','grape','train','school','red','green'].sort());
        await f.locator('#campaign-next').click();
      }
      await f.locator('.result-banner').waitFor();
      const rows=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:magnet-test')));
      assert.equal(rows.length,1);assert.equal(rows[0].id,'G15');assert.equal(rows[0].score,total);
      assert.equal(await page.evaluate(()=>fees),1);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit, one record, '+total+' points; PASS');
      await page.close();
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
