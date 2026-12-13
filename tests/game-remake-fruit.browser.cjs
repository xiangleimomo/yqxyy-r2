// Optional browser test: node tests/game-remake-fruit.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G09','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G09','G02','G06'],episodeKey:'fruit-test',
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
      await f.waitForFunction(()=>round.arcade.running && round.arcade.state.fruit.length>0);
      assert.equal(await f.evaluate(()=>innerWidth),width);
      const canvas=f.locator('canvas');
      const box=await canvas.boundingBox();
      assert.ok(box.width>160&&box.height>140 && box.x>=0&&box.x+box.width<=width+1);
      assert.equal(await f.evaluate(()=>document.body.scrollWidth<=innerWidth &&
        document.querySelector('.stage').scrollWidth<=document.querySelector('.stage').clientWidth),true);
      await f.evaluate(()=>Promise.all(['fruit-orchard','fruit-produce','fruit-cover'].map(name=>{
        const image=new Image();image.src='assets/v2/'+name+'.webp';return image.decode();
      })));
      assert.deepEqual(await f.locator('.word-reader-chip strong').allTextContents(),['apple','orange','grape','international']);
      const at=(x,y)=>[box.x+box.width*x/900,box.y+box.height*y/600];
      // Fix only the presentation samples for the viewport check and the first gesture.
      await f.evaluate(()=>{
        const a=round.arcade;
        const sample=(x,y,i)=>({x,y,vx:0,vy:-75,r:34,word:a.pool[i],skin:i,cloud:false});
        a.state.fruit.splice(0,Infinity,sample(210,398,0),sample(505,470,3),
          {...sample(740,390,2),cloud:true});
      });
      await f.waitForFunction(()=>round.arcade.labels.some(l=>l.word.en==='international'));
      if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g09play'+width+'.png'});
      if(width===1280){
        await page.keyboard.press('p');
        assert.equal(await f.evaluate(()=>round.arcade.paused),true);
        await page.keyboard.press('p');
        await page.keyboard.down('ArrowLeft');
        await f.waitForFunction(()=>round.arcade.state.cursor.x<270);
        await page.keyboard.up('ArrowLeft');
        await f.evaluate(()=>{
          const a=round.arcade, p=a.state.cursor;
          a.state.fruit.splice(0,Infinity,{...p,vx:0,vy:0,r:34,word:a.target,skin:0});
        });
        await page.keyboard.press('Space');
      }else{
        const cdp=await page.context().newCDPSession(page);
        const swipe=(type,x)=>{
          const [cx,cy]=at(x,398);
          return cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:cx,y:cy}]});
        };
        await swipe('touchStart',115);await swipe('touchMove',285);await swipe('touchEnd');
      }
      await f.waitForFunction(()=>round.arcade.score===30);
      assert.equal(await f.evaluate(()=>round.arcade.target.en),'orange');
      assert.equal(await f.evaluate(()=>scrollY),0);
      if(width===390){
        let total=0;
        for(let level=0;level<3;level++){
          if(level)await f.locator('#arcade-start').click();
          // Step the real 60-second round and play the current lesson targets as they rise.
          const result=await f.evaluate(()=>{
            const a=round.arcade,dt=1/60;
            for(let i=0;i<3610 && round.arcade===a && a.running;i++){
              a.elapsed+=dt;a.invincible=Math.max(0,(a.invincible||0)-dt);a.update(dt);a.pressed.clear();
              if(!a.running)break;
              for(const v of a.state.fruit){
                if(v.y<599&&!a.state.fruit.some(u=>u!==v&&!u.cloud&&!u.cut&&u.vy>0&&u.y>530)&&!a.state.fruit.some(u=>u.cloud&&Math.hypot(v.x-u.x,v.y-u.y)<43)&&!v.cloud&&!v.cut&&v.word.en===a.target.en && v.x>0 && v.x<900){
                  const p={x:v.x,y:v.y};a.tap(p);a.release(p);
                }
              }
            }
            return [a.elapsed,a.score];
          });
          assert.ok(result[0]>=60 && result[1]>0,JSON.stringify(result));total+=result[1];
          await f.locator('#campaign-next').click();if(level<2)await f.locator('#campaign-next').click();
        }
        const records=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:fruit-test')));
        assert.equal(records.length,1);assert.equal(records[0].score,total);assert.equal(records[0].id,'G09');
        console.log('Three timed levels, one record:',total);
      }else{
        const data=await f.evaluate(()=>{
          const a=round.arcade, dt=.02;
          const dot=(x,i,cloud=false,y=420)=>({x,y,vx:0,vy:10,r:34,word:a.pool[i],cloud,skin:0});
          const set=(...samples)=>a.state.fruit.splice(0,Infinity,...samples);
          const point={x:220,y:420},tap=()=>{a.tap(point);a.release(point)};
          set(dot(220,3));tap();
          const wrong=a.score;
          set(dot(220,1),dot(340,2));a.tap({x:125,y:420});a.release({x:430,y:420});
          const multi=a.score, next=a.target.en;
          set(dot(220,0,true));tap();
          const obstacle=a.lives;
          set(dot(220,2,true));tap();
          const protectedLives=a.lives;
          const wait=()=>{
            for(let i=0;i<95;i++){
              set();a.elapsed+=dt;a.invincible=Math.max(0,a.invincible-dt);a.update(dt);
            }
          };
          wait();
          set(dot(220,0,false,685));a.update(dt);const otherMiss=a.lives;
          set(dot(220,3,false,685));a.update(dt);const targetMiss=a.lives;
          wait();set(dot(220,1,true));tap();
          return {wrong,multi,next,obstacle,protectedLives,otherMiss,targetMiss};
        });
        assert.deepEqual(data,{wrong:20,multi:120,next:'international',obstacle:2,protectedLives:2,otherMiss:2,targetMiss:1});
        await f.locator('.result-banner').waitFor();
        const records=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:fruit-test')));
        assert.equal(records.length,1);assert.equal(records[0].score,120);
      }
      assert.equal(await page.evaluate(()=>fees),1);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit; PASS');
      await page.close();
    }
  } finally { await browser.close(); }
}
run().catch(err=>{console.error(err);process.exitCode=1});
