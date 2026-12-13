// Optional browser test: node tests/game-remake-grove.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G21','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G21','G02','G06'],episodeKey:'grove-test',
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
        if(u.pathname==='/arcade/games-maze.js'){
          const raw=await fs.readFile(file,'utf8');
          // Test-only probe in the locally served response. No flag or debug state in production.
          const hook=`
          const tick=e.update;
          e.state={grid,dots,power,next,collide,patrol,reset,tick,cancel,
            get player(){return player},get bugs(){return bugs},get fright(){return fright},
            get wanted(){return wanted},get dir(){return direction},get eaten(){return eaten},
            step(d){wanted=d;timer=.12;bugTimer=0;tick(.01)},
            hold(){e.update=()=>{};cancel();timer=bugTimer=0},
            place(c,r){Object.assign(player,{c,r,from:null})}
          };`;
          return route.fulfill({contentType:'text/javascript; charset=utf-8',body:raw.replace('  setup();\n});','  setup();\n'+hook+'\n});')});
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
      await f.evaluate(()=>Promise.all(['grove-maze','grove-atlas','grove-cover'].map(k=>{
        const image=new Image();image.src='assets/v2/'+k+'.webp';return image.decode();
      })));
      const b=await canvas.boundingBox();
      assert.ok(b.width>210 && b.x>=0&&b.x+b.width<=width+1);
      assert.ok(await f.evaluate(()=>document.body.scrollWidth<=innerWidth));
      if(width===320)assert.ok(await f.locator('.kit-lite').count());
      await start.focus();await page.keyboard.press('Enter');
      await f.waitForFunction(()=>round.arcade.running&&round.arcade.state.player.c>1);
      await f.evaluate(()=>round.arcade.state.hold());
      await f.locator('.dew-word').click();assert.equal(await f.evaluate(()=>window.spokenWord),'almond');
      await canvas.focus();await page.keyboard.press('p');
      assert.equal(await f.evaluate(()=>round.arcade.paused),true);
      await f.locator('#arcade-pause').click();
      await page.keyboard.press('w');
      assert.deepEqual(await f.evaluate(()=>round.arcade.state.wanted),[0,-1]);
      await page.keyboard.press('ArrowLeft');
      assert.deepEqual(await f.evaluate(()=>round.arcade.state.wanted),[-1,0]);
      if(width!==1280){
        const cdp=await page.context().newCDPSession(page);
        const send=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y}]});
        const pad=await f.locator('[data-key=ArrowDown]').boundingBox();
        await send('touchStart',pad.x+pad.width/2,pad.y+pad.height/2);
        await f.waitForFunction(()=>round.arcade.keys.has('ArrowDown'));
        await send('touchCancel');
        await f.waitForFunction(()=>!round.arcade.keys.size&&round.arcade.state.wanted===round.arcade.state.dir);
        await send('touchStart',b.x+b.width*.12,b.y+b.height*.93);
        await f.waitForFunction(()=>round.arcade.pointer.down);
        await send('touchCancel');await f.waitForFunction(()=>!round.arcade.pointer.down);
        await send('touchStart',b.x+b.width*.96,b.y+b.height*.51);
        await send('touchEnd');await f.waitForFunction(()=>round.arcade.state.wanted[0]===1);
      }
      assert.equal(await f.evaluate(()=>scrollY),0);
      if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g21play'+width+'.png'});
      const loss=width===320;
      let total=0;
      for(let level=0;level<(loss?1:3);level++){
        if(level){
          await f.locator('#campaign-next').click();await f.locator('#campaign-next').click();
          await f.evaluate(()=>round.arcade.state.hold());
          await start.click();
        }
        const result=await f.evaluate(({level,loss})=>{
          const a=round.arcade,s=a.state,dirs=[[1,0],[-1,0],[0,1],[0,-1]];
          const check=(ok,msg)=>{if(!ok)throw Error(msg)};
          const key=p=>p.c+','+p.r;
          const allowed=[['apple','almond','international','grape'],['train','school','red','green'],['river','stone','hello','tomato']][level];
          check(a.level===level+1&&a.pool.map(w=>w.en).join()===allowed.join(),'wrong lesson');
          check(s.grid.length===15&&s.grid.every(r=>r.length===19),'grid');
          const bfs=()=>{
            const q=[s.player],paths=new Map([[key(s.player),[]]]);
            for(const p of q)for(const d of dirs){
              const n=s.next(p.c,p.r,...d);
              if(!n||paths.has(key(n)))continue;
              paths.set(key(n),[...paths.get(key(p)),d]);q.push(n);
            }
            return paths;
          };
          const reachable=bfs(),seedCount=s.dots.size+s.eaten;
          check(reachable.size===s.grid.flat().filter(v=>!v).length&&[...s.dots].every(k=>reachable.has(k)),'disconnected');
          check(s.power.size===4,'four corners');
          s.cancel();s.place(0,7);s.step([-1,0]);check(s.player.c===18,'wrap left');
          s.step([1,0]);check(s.player.c===0,'wrap right');
          s.place(2,7);s.step([-1,0]);
          let old=a.score;
          Object.assign(s.bugs[0],s.player);s.collide();check(a.lives===3,'grace');
          a.invincible=0;s.collide();check(a.lives===2&&a.score===old,'life');
          if(loss){
            for(let i=0;i<2;i++){a.invincible=0;Object.assign(s.bugs[0],s.player);s.collide()}
            check(!a.running&&a.lives===0,'terminal loss');s.tick(.14);return old;
          }
          s.place(1,1);s.step([0,0]);check(s.fright===7&&s.power.size===3,'charge');
          old=a.score;Object.assign(s.bugs[0],s.player);s.collide();s.collide();
          check(a.score===old+200&&s.bugs[0].dead===2,'temporary bonus only once');
          a.invincible=999;for(let i=0;i<12;i++)s.patrol();
          check(!s.bugs[0].dead,'visitor returns');
          s.reset();s.bugs.forEach(g=>g.dead=999);s.place(17,13);s.step([0,0]);
          for(let i=0;i<201;i++)s.tick(.035);
          check(!s.fright,'expiry');
          // Visit every remaining collectible via its real connected passages.
          // Disable contact only here, once grace, bonus and life checks passed.
          s.reset();s.bugs.forEach(g=>g.dead=999);
          const terms=new Set([a.target.en]);let budget=3000;
          while(a.running&&s.dots.size&&budget-->0){
            const step=[...bfs()].find(([k])=>s.dots.has(k));
            check(step,'missing route');
            for(const d of step[1].length?step[1]:[[0,0]]){
              const before=a.score,n=s.eaten;
              s.step(d);terms.add(a.target.en);
              const delta=s.eaten===n?0:s.eaten%12===0?40:10;
              check(a.score-before===delta,'seed score');
            }
          }
          check(!a.running&&s.dots.size===0&&s.eaten===seedCount,'not finished');
          check(terms.size===4&&allowed.every(t=>terms.has(t)),'term coverage');
          check(a.score===seedCount*10+Math.floor(seedCount/12)*30+200,'wave total');
          s.tick(.15);return a.score;
        },{level,loss});
        total+=result;
      }
      if(!loss)await f.locator('#campaign-next').click();
      await f.locator('.result-banner').waitFor();
      const rows=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:grove-test')));
      assert.equal(rows.length,1);assert.equal(rows[0].id,'G21');assert.equal(rows[0].score,total);
      assert.equal(await page.evaluate(()=>fees),1);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit, one record, '+total+' points; PASS');
      await page.close();
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
