// Optional browser test: node tests/game-remake-space.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G16','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G16','G02','G06'],episodeKey:'space-test',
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
      await f.evaluate(()=>Promise.all(['space-nebula','space-cover','space-atlas'].map(name=>{
        const image=new Image();image.src='assets/v2/'+name+'.webp';return image.decode();
      })));
      if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g16play'+width+'.png'});
      assert.deepEqual(await f.locator('.word-reader-chip strong').allTextContents(),['apple','orange','international']);
      await f.locator('.flux-term').click();
      assert.equal(await f.evaluate(()=>window.spokenWord),'apple');
      await canvas.focus();await page.keyboard.down('ArrowRight');
      await f.waitForFunction(()=>round.arcade.state.player.x>452);
      await page.keyboard.up('ArrowRight');
      await page.keyboard.down('Space');
      assert.ok(await f.evaluate(()=>round.arcade.state.braking));
      await page.keyboard.press('p');
      assert.ok(await f.evaluate(()=>round.arcade.paused&&!round.arcade.state.braking));
      await page.keyboard.up('Space');await page.keyboard.press('p');
      const toScreen=(x,y)=>[box.x+box.width*x/900,box.y+box.height*y/600];
      if(width!==1280){
        const cdp=await page.context().newCDPSession(page);
        const send=(type,[x,y])=>cdp.send('Input.dispatchTouchEvent',{type,
          touchPoints:['touchCancel','touchEnd'].includes(type)?[]:[{x,y}]});
        const button=await f.locator('.flux-pull').boundingBox();
        const at=[button.x+button.width*.5,button.y+button.height*.5];
        // CDP can acknowledge dispatch before the renderer receives cancellation.
        const waitPull=expected=>f.waitForFunction(value=>round.arcade.state.braking===value,expected,{timeout:1500});
        await send('touchStart',at);
        await waitPull(true);
        await send('touchCancel',at);
        await waitPull(false);
        await send('touchStart',toScreen(450,300));
        await send('touchMove',toScreen(410,320));
        await f.waitForFunction(()=>round.arcade.state.dragging&&round.arcade.state.player.vx<0);
        await send('touchCancel',at);
        await f.waitForFunction(()=>!round.arcade.state.dragging);
        await send('touchStart',at);await waitPull(true);
        await f.locator('.flux-pull').evaluate(node=>node.dispatchEvent(new TouchEvent('touchcancel')));
        await waitPull(false);await send('touchEnd',at);
        await send('touchStart',toScreen(450,300));
        await f.waitForFunction(()=>round.arcade.state.dragging);
        await canvas.evaluate(node=>node.dispatchEvent(new TouchEvent('touchcancel')));
        await send('touchEnd',at);
        assert.ok(await f.evaluate(()=>!round.arcade.state.dragging&&!round.arcade.state.braking));
      }
      // Isolate collisions in the real scene. No score, word, shield,
      // index, or settlement state is supplied by this fixture.
      const state=await f.evaluate(()=>{
        const a=round.arcade,s=a.state,p=s.player;
        for(const h of s.hazards)Object.assign(h,{x:830,y:550,vx:0,vy:0});
        const first=s.hazards[0];
        Object.assign(first,{x:874,y:320,vx:100});
        Object.assign(p,{x:899,y:599,vx:110,vy:100});a.update(.025);
        const wrap=p.x<5&&p.y<5&&first.vx<0;
        const v=p.vx;a.keys.add(' ');a.update(.025);a.keys.clear();
        const friction=p.vx>0&&p.vx<v*.9;
        Object.assign(p,{x:450,y:300,vx:0,vy:0});
        s.letters.forEach((l,j)=>Object.assign(l,{x:90+j*50,y:100}));
        const wrong=s.letters.find(l=>l.ch==='z');
        Object.assign(wrong,{x:450,y:300});a.update(.025);
        const untouched=a.score===0&&s.index===0&&s.letters.includes(wrong);
        Object.assign(first,{x:450,y:300,vx:0,vy:0});a.update(.025);a.update(.025);
        Object.assign(first,{x:820,y:530});
        const right=s.letters.find(l=>l.ch==='a');Object.assign(right,{x:450,y:300});
        a.update(.025);a.update(.025);
        return [wrap,friction,untouched,a.lives,s.index,a.score];
      });
      assert.deepEqual(state,[true,true,true,2,1,40]);
      let total=40;
      if(width===320){
        const result=await f.evaluate(()=>{
          const a=round.arcade,s=a.state;
          Object.assign(s.hazards[0],{x:s.player.x,y:s.player.y,vx:0,vy:0});
          for(let i=0;i<165&&a.running;i++){
            a.elapsed+=.025;a.invincible=Math.max(0,a.invincible-.025);a.update(.025);
          }
          a.update(.025);return [a.running,a.lives,a.score];
        });
        assert.deepEqual(result,[false,0,40]);
      }else{
        const seen=[];
        for(let level=0;level<3;level++){
          if(level){
            await f.locator('#campaign-next').click();
            await f.locator('#campaign-next').click();
            await f.locator('#arcade-start').click();
          }
          const outcome=await f.evaluate(()=>{
            const a=round.arcade,s=a.state,seen=[];
            for(let i=0;i<70&&a.running;i++){
              if(!seen.includes(a.target.en))seen.push(a.target.en);
              for(const h of s.hazards)Object.assign(h,{x:820,y:550,vx:0,vy:0});
              const tile=s.letters.find(v=>v.ch===a.target.en[s.index]);
              if(!tile)throw Error('missing letter');
              Object.assign(s.player,{x:tile.x,y:tile.y,vx:0,vy:0});
              a.elapsed+=.025;a.update(.025);
            }
            const score=a.score;a.update(.025);
            return {seen,score,late:a.score,completed:s.completed};
          });
          const expected=outcome.seen.join('').length*40;
          assert.equal(outcome.completed,outcome.seen.length);
          assert.equal(outcome.score,expected);assert.equal(outcome.late,expected);
          seen.push(...outcome.seen);total=level?total+expected:expected;
        }
        assert.deepEqual(seen.sort(),['apple','orange','international','grape','train','school','red','green'].sort());
        await f.locator('#campaign-next').click();
      }
      await f.locator('.result-banner').waitFor();
      const rows=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:space-test')));
      assert.equal(rows.length,1);assert.equal(rows[0].id,'G16');assert.equal(rows[0].score,total);
      assert.equal(await page.evaluate(()=>fees),1);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit, one record, '+total+' points; PASS');
      await page.close();
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
