// Optional browser test: node tests/game-remake-rink.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G22','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G22','G02','G06'],episodeKey:'rink-test',
      words:['apple','almond','international','grape','train','school','red','green','river','stone','hello','tomato']
      .slice(0,12).map((en,i)=>({en,zh:['苹果','杏仁','国际的','葡萄','火车','学校','红色','绿色','河流','石头','你好','番茄'][i]}))},origin);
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
        if(u.pathname==='/arcade/games-action.js'){
          const raw=await fs.readFile(file,'utf8');
          // Only the locally served fixture gets access to the simulation clock.
          const hook=`
            const tick=e.update;
            e.state={player,ai,puck,collide,tick,start,get drag(){return drag},get serve(){return serve},
              get score(){return [you,cpu]},freeze(){e.update=()=>{};cancel()}};
          `;
          const mark="  hud('下方青拍 · 点词发音');";
          return route.fulfill({contentType:'text/javascript; charset=utf-8',body:raw.replace(mark,hook+mark)});
        }
        return route.fulfill({path:file});
      });
      await page.addInitScript(seed=>{ Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296); },width);
      await page.addInitScript(()=>{Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{localService:true,lang:'en-US'}],cancel(){},speak(msg){window.spokenWord=msg.text}}});window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}});
      await page.goto('http://localhost/');
      const f=page.frames()[1];
      await f.locator('.card button').first().click();
      const canvas=f.locator('#arcade-canvas'),start=f.locator('#arcade-start');
      await start.waitFor();
      assert.equal(await f.evaluate(()=>innerWidth),width);
      await f.evaluate(()=>Promise.all(['rink-arena','rink-atlas','rink-cover'].map(k=>{
        const image=new Image();image.src='assets/v2/'+k+'.webp';return image.decode();
      })));
      const b=await canvas.boundingBox();
      assert.ok(b.width>210 && b.x>=0&&b.x+b.width<=width+1);
      assert.ok(await f.evaluate(()=>document.body.scrollWidth<=innerWidth));
      if(width===320)assert.ok(await f.locator('.kit-lite').count());
      await start.focus();await page.keyboard.press('Enter');
      await f.waitForFunction(()=>round.arcade.running);
      await f.locator('.rink-word').click();assert.equal(await f.evaluate(()=>window.spokenWord),'apple');
      await canvas.focus();await page.keyboard.down('ArrowLeft');
      await f.waitForFunction(()=>round.arcade.state.player.x<430);await page.keyboard.up('ArrowLeft');
      await page.keyboard.press('p');
      assert.ok(await f.evaluate(()=>round.arcade.paused&&round.arcade.state.serve));
      await f.locator('#arcade-pause').click();
      await canvas.focus();await page.keyboard.press('Space');
      await f.waitForFunction(()=>!round.arcade.state.serve&&round.arcade.state.puck.y>305);
      await f.evaluate(()=>round.arcade.state.freeze());
      if(width!==1280){
        const cdp=await page.context().newCDPSession(page);
        const send=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y}]});
        await send('touchStart',b.x+b.width*.1,b.y+b.height*.7);
        await f.waitForFunction(()=>round.arcade.state.drag!==null);
        await send('touchMove',b.x+b.width*.99,b.y+b.height*.1);
        await f.waitForFunction(()=>round.arcade.state.player.x===760&&round.arcade.state.player.y===335);
        await send('touchCancel');
        await f.waitForFunction(()=>round.arcade.state.drag===null&&!round.arcade.pointer.down&&round.arcade.state.player.vx===0);
        await send('touchStart',b.x+b.width*.5,b.y+b.height*.78);await send('touchEnd');
        await f.waitForFunction(()=>round.arcade.state.drag===null&&Math.abs(round.arcade.state.player.x-450)<4);
        const pad=await f.locator('[data-key=ArrowDown]').boundingBox();
        await send('touchStart',pad.x+pad.width/2,pad.y+pad.height/2);
        await f.waitForFunction(()=>round.arcade.keys.has('ArrowDown'));
        await send('touchCancel');await f.waitForFunction(()=>!round.arcade.keys.size);
      }else{
        await page.mouse.move(b.x+b.width*.1,b.y+b.height*.73);await page.mouse.down();
        await page.mouse.move(b.x+b.width*.5,b.y+b.height*.76);await page.mouse.up();
        assert.equal(await f.evaluate(()=>round.arcade.state.drag),null);
      }
      assert.equal(await f.evaluate(()=>scrollY),0);
      const loss=width===320;
      for(let level=0;level<(loss?1:3);level++){
        if(level){
          await f.locator('#campaign-next').click();await f.locator('#campaign-next').click();
          await f.evaluate(()=>round.arcade.state.freeze());await start.click();
        }
        await f.evaluate(({level})=>{
          const e=round.arcade,s=e.state,{puck,player,ai,tick}=s;
          const check=(v,msg)=>{if(!v)throw Error(msg)};
          const allowed=[['apple','almond','international','grape'],['train','school','red','green'],['river','stone','hello','tomato']][level];
          check(e.pool.map(t=>t.en).join()===allowed.join(),'not lesson words');
          s.start();check(!s.serve,'serve');
          Object.assign(player,{x:450,y:480,vx:0,vy:0});
          Object.assign(ai,{x:450,y:100,vx:0,vy:0});
          Object.assign(puck,{x:126,y:240,vx:-240,vy:0});tick(.02);
          check(puck.vx>0&&puck.x===125&&ai.x<450,'side wall and opponent tracking');
          for(const x of [350,550]){
            Object.assign(puck,{x,y:46,vx:0,vy:-200});tick(.02);
            check(puck.vy>0&&!s.serve,'top outside strict opening');
            Object.assign(puck,{x,y:554,vx:0,vy:200});tick(.02);
            check(puck.vy<0&&!s.serve,'bottom outside strict opening');
          }
          Object.assign(puck,{x:450,y:480,vx:0,vy:0});s.collide(player);
          check(puck.y<436&&puck.vy<0,'center penetration');
          Object.assign(player,{vx:0,vy:-700});Object.assign(puck,{x:450,y:438,vx:0,vy:200});s.collide(player);
          check(puck.vy===-650,'inertia and speed limit');
          const before=player.vy;tick(.01);check(player.vy===before*.85,'inertia decay');
          for(const [x,y,px,py] of [[140,450,125,450],[240,540,240,555]]){
            Object.assign(player,{x,y,vx:0,vy:0});
            Object.assign(puck,{x:px,y:py,vx:0,vy:0});tick(.01);
            check(Math.hypot(puck.x-x,puck.y-y)>=45&&Math.hypot(puck.vx,puck.vy)>=100,'puck pinned to wall');
          }
          for(let i=0;i<2;i++){
            Object.assign(puck,{x:450,y:44,vx:0,vy:-200});tick(.01);
            check(s.serve&&e.score===(i+1)*100&&e.target.en===allowed[i+1]&&puck.y===300,'goal and vocabulary');
            tick(.02);check(s.serve&&s.score[0]===i+1,'double count');
            s.start();check(puck.vy===180&&Math.abs(puck.vx)<=100,'fresh serve');
          }
          Object.assign(puck,{x:450,y:556,vx:0,vy:200});tick(.01);
          check(s.score.join()==='2,1'&&e.target.en===allowed[2],'opponent must not advance term');
          s.start();Object.assign(puck,{x:532,y:385});Object.assign(ai,{x:408,y:128});Object.assign(player,{x:502,y:475});
          e.draw();
        },{level});
        if(!level&&process.env.PREVIEW)await page.screenshot({path:'/tmp/g22play'+width+'.png'});
        const result=await f.evaluate(loss=>{
          const e=round.arcade,s=e.state;
          const n=loss?6:5;
          for(let i=0;i<n;i++){
            if(!e.running)throw Error('round ended early');
            s.start();Object.assign(s.puck,{x:450,y:loss?556:44,vx:0,vy:loss?210:-210});s.tick(.01);
          }
          if(e.running)throw Error('did not end at 7');
          s.start();s.tick(.035);return s.score;
        },loss);
        assert.deepEqual(result,loss?[2,7]:[7,1]);
      }
      if(!loss)await f.locator('#campaign-next').click();
      await f.locator('.result-banner').waitFor();
      const rows=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:rink-test')));
      assert.equal(rows.length,1);assert.equal(rows[0].id,'G22');assert.equal(rows[0].score,loss?200:2100);
      assert.equal(await page.evaluate(()=>fees),1);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit, one record, '+rows[0].score+' points; PASS');
      await page.close();
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
