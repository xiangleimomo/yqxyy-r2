// Optional browser test: node tests/game-remake-balloon.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G12','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G12','G02','G06'],episodeKey:'balloon-test',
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
      await f.evaluate(()=>Promise.all(['balloon-festival','balloon-atlas','balloon-cover'].map(name=>{
        const image=new Image();image.src='assets/v2/'+name+'.webp';return image.decode();
      })));
      // Accelerate the production clock, not the spawn or reward rules.
      await f.evaluate(()=>{
        const a=round.arcade;
        while(a.elapsed<5.7){a.elapsed+=.025;a.update(.025)}
        a.draw();
      });
      if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g12play'+width+'.png'});
      const tag=async correct=>{
        const item=await f.evaluate(correct=>{
          const a=round.arcade;
          const b=a.state.balloons.find(b=>b.tag&&b.y>40&&b.y<530&&(b.word.en===a.target.en)===correct);
          if(!b)return null;
          return [b.tag.x/900,b.tag.y*a.canvas.width/a.canvas.height/900];
        },correct);
        assert.ok(item,'expected a suitable live target');
        const r=await canvas.boundingBox();
        return [r.x+r.width*item[0],r.y+r.height*item[1]];
      };
      if(width===1280)await page.mouse.click(...await tag(true));
      else {
        const cdp=await page.context().newCDPSession(page);
        const [x,y]=await tag(true);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
        assert.equal(await f.evaluate(()=>round.arcade.score),0);
        await page.touchscreen.tap(...await tag(true));
      }
      assert.equal(await f.evaluate(()=>round.arcade.score),50);
      await canvas.focus();await page.keyboard.press('p');
      assert.ok(await f.evaluate(()=>round.arcade.paused));await page.keyboard.press('p');
      await page.keyboard.down('ArrowRight');await f.waitForFunction(()=>round.arcade.state.aim>456);
      await page.keyboard.up('ArrowRight');
      let total=0;
      if(width===390){
        for(let level=0;level<3;level++){
          if(level)await f.locator('#arcade-start').click();
          // Exercise all three 60 s checkpoints with simulated taps in game coordinates.
          const result=await f.evaluate(()=>{
            const a=round.arcade;
            for(let i=0;i<2450&&a.running;i++){
              const b=a.state.balloons.find(b=>b.word.en===a.target.en&&b.y<560);
              if(b){
                a.draw();
                const pos={x:b.tag.x,y:b.tag.y*a.canvas.width/a.canvas.height/1.5};
                const ev={pointerId:1,isPrimary:true,button:0,clientX:pos.x,clientY:pos.y};
                a.tap(pos,ev);a.release(pos,ev);
              }
              a.elapsed+=.025;a.invincible=Math.max(0,(a.invincible||0)-.025);
              a.update(.025);a.pressed.clear();
            }
            return [a.score,a.elapsed,a.lives];
          });
          assert.ok(result[0]>0&&result[1]>=60&&result[2]>0,JSON.stringify(result));
          total+=result[0];
          await f.locator('#campaign-next').click();
          if(level<2)await f.locator('#campaign-next').click();
        }
      }else{
        // Control only the isolated wrong-answer case and check the immunity window.
        const values=await f.evaluate(()=>{
          const a=round.arcade;
          a.state.balloons.length=0;
          for(let i=0;i<2;i++){
            a.state.balloons.push({x:a.state.aim,y:190,phase:0,speed:60,word:a.pool.find(w=>w.en!==a.target.en)});
            a.pressed.add(' ');a.update(.025);a.pressed.clear();
          }
          const lives=a.lives;
          for(let i=0;i<1700&&a.running;i++){
            a.elapsed+=.025;a.invincible=Math.max(0,(a.invincible||0)-.025);a.update(.025);
          }
          return [lives,a.lives,a.score];
        });
        assert.deepEqual(values,[2,0,50]);total=50;
      }
      await f.locator('.result-banner').waitFor();
      const rows=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:balloon-test')));
      assert.equal(rows.length,1);assert.equal(rows[0].id,'G12');assert.equal(rows[0].score,total);
      assert.equal(await page.evaluate(()=>fees),1);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit, one record, '+total+' points; PASS');
      await page.close();
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
