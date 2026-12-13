// Optional browser test: node tests/game-remake-deep.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G18','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G18','G02','G06'],episodeKey:'deep-test',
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
      await f.evaluate(()=>Promise.all(['deep-trench','deep-cover','deep-atlas'].map(name=>{
        const image=new Image();image.src='assets/v2/'+name+'.webp';return image.decode();
      })));
      if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g18play'+width+'.png'});
      assert.deepEqual(await f.locator('.word-reader-chip strong').allTextContents(),['apple','orange','international']);
      await f.locator('.flux-term').click();
      assert.equal(await f.evaluate(()=>window.spokenWord),'apple');
      await canvas.focus();await page.keyboard.down('ArrowRight');
      await f.waitForFunction(()=>round.arcade.state.player.x>452);
      await page.keyboard.up('ArrowRight');
      await page.keyboard.down('Space');
      assert.ok(await f.evaluate(()=>round.arcade.state.rising));
      await page.keyboard.press('p');
      assert.ok(await f.evaluate(()=>round.arcade.paused&&!round.arcade.state.rising));
      await page.keyboard.up('Space');await page.keyboard.press('p');
      const toScreen=(x,y)=>[box.x+box.width*x/900,box.y+box.height*y/600];
      if(width!==1280){
        const cdp=await page.context().newCDPSession(page);
        const send=(type,[x,y])=>cdp.send('Input.dispatchTouchEvent',{type,
          touchPoints:['touchCancel','touchEnd'].includes(type)?[]:[{x,y}]});
        const button=await f.locator('.flux-pull').boundingBox();
        const at=[button.x+button.width*.5,button.y+button.height*.5];
        // CDP can acknowledge dispatch before the renderer receives cancellation.
        const waitPull=expected=>f.waitForFunction(value=>round.arcade.state.rising===value,expected,{timeout:1500});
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
        assert.ok(await f.evaluate(()=>!round.arcade.state.dragging&&!round.arcade.state.rising));
      }
      // Control object positions only. Tick the production oxygen, drag,
      // sequence, immunity and settlement logic without setting any counters.
      const checks=await f.evaluate(()=>{
        const a=round.arcade,s=a.state,p=s.player;
        const tick=()=>{
          a.elapsed+=.025;a.invincible=Math.max(0,(a.invincible||0)-.025);a.update(.025);
        };
        for(const h of s.hazards)Object.assign(h,{x:820,y:520,vx:0,vy:0});
        s.letters.forEach((tile,i)=>Object.assign(tile,{x:95+i*70,y:205}));
        Object.assign(p,{x:410,y:55,vx:0,vy:0});for(let i=0;i<70;i++)tick();
        const full=s.oxygen;
        Object.assign(p,{x:450,y:320,vx:10,vy:0});
        for(let i=0;i<40;i++)tick();
        const used=Math.round(s.oxygen),friction=p.vx>0&&p.vx<10;
        a.keys.add(' ');tick();a.keys.clear();
        const rising=p.vy<0;
        Object.assign(p,{x:450,y:84,vx:0,vy:0});tick();
        const refilling=Math.round(s.oxygen*10);
        const wrong=s.letters.find(l=>l.ch==='z');
        Object.assign(p,{x:wrong.x,y:wrong.y});tick();
        const ignored=s.index===0&&a.score===0&&s.letters.includes(wrong);
        Object.assign(p,{x:450,y:320});
        for(let i=0;i<1100&&a.lives===3;i++)tick();
        const reset=[a.lives,s.oxygen,p.y,p.vy];
        for(let i=0;i<80;i++)tick();
        Object.assign(p,{x:450,y:320});
        Object.assign(s.hazards[0],{x:450,y:320});tick();tick();
        const shield=a.lives;
        Object.assign(s.hazards[0],{x:820,y:520});
        Object.assign(p,{x:55,y:55});tick();
        return [full,used,friction,rising,refilling,ignored,...reset,shield];
      });
      assert.deepEqual(checks,[100,96,true,true,974,true,2,100,55,0,1]);
      let total=0;
      if(width===320){
        const result=await f.evaluate(()=>{
          const a=round.arcade,s=a.state;
          Object.assign(s.player,{x:450,y:320});
          Object.assign(s.hazards[0],{x:450,y:320});
          for(let i=0;i<85&&a.running;i++){
            a.elapsed+=.025;a.invincible=Math.max(0,a.invincible-.025);a.update(.025);
          }
          a.update(.025);return [a.running,a.lives,a.score];
        });
        assert.deepEqual(result,[false,0,0]);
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
            const term=document.querySelector('.flux-term'),slots=document.querySelector('.flux-event');
            const next=document.querySelector('.flux-preview');
            const tick=()=>{a.elapsed+=.025;a.update(.025)};
            for(let i=0;i<70&&a.running;i++){
              if(!seen.includes(a.target.en)){
                seen.push(a.target.en);
                if(!term.textContent.includes(a.target.en)||term.scrollWidth>term.clientWidth+1||
                  slots.children.length!==a.target.en.length)throw Error('word or letter slots clipped');
              }
              for(const h of s.hazards)Object.assign(h,{x:820,y:550,vx:0,vy:0});
              const tile=s.letters.find(v=>v.ch===a.target.en[s.index]);
              if(!tile)throw Error('missing letter');
              Object.assign(s.player,{x:tile.x,y:tile.y,vx:0,vy:0});tick();
              if(s.ready){
                if(!next.textContent.includes('上浮交付')||slots.textContent!==a.target.en)throw Error('missing return cue');
                const old=a.score,done=s.completed;
                Object.assign(s.player,{x:450,y:85});tick();
                if(a.score!==old||s.completed!==done)throw Error('early delivery');
                s.player.y=84;tick();
                if(a.score!==old+200||s.completed!==done+1)throw Error('delivery bonus');
              }
            }
            const score=a.score;tick();
            return {seen,score,late:a.score,completed:s.completed};
          });
          const expected=outcome.seen.join('').length*40+outcome.seen.length*200;
          assert.equal(outcome.completed,outcome.seen.length);
          assert.equal(outcome.score,expected);assert.equal(outcome.late,expected);
          seen.push(...outcome.seen);total+=expected;
        }
        assert.deepEqual(seen,['apple','orange','international','grape','train','school','red','green']);
        await f.locator('#campaign-next').click();
      }
      await f.locator('.result-banner').waitFor();
      const rows=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:deep-test')));
      assert.equal(rows.length,1);assert.equal(rows[0].id,'G18');assert.equal(rows[0].score,total);
      assert.equal(await page.evaluate(()=>fees),1);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit, one record, '+total+' points; PASS');
      await page.close();
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
