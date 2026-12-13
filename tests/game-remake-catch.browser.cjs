// Optional browser test: node tests/game-remake-catch.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G19','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G19','G02','G06'],episodeKey:'catch-test',
      words:['apple','orange','international','grape','train','school','red','green','river','stone','hello','tomato']
      .slice(0,12).map((en,i)=>({en,zh:['苹果','橙子','国际的','葡萄','火车','学校','红色','绿色','河流','石头','你好','番茄'][i]}))},origin);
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
        // Instrument only the local Playwright response, not the production page.
        if(u.pathname==='/arcade/v2/catch.js'){
          const raw=await fs.readFile(file,'utf8');
          const hook=`  host.arcade={canvas,pool,update,draw,get running(){return running},get paused(){return paused},
    get score(){return score},get lives(){return lives},get level(){return level},get target(){return target},
    get elapsed(){return elapsed},state:{get objects(){return objects},get x(){return x},
      get completed(){return completed},get combo(){return combo},get dragging(){return drag!==null},
      get moving(){return held.size>0||keys.size>0}}};
`;
          return route.fulfill({contentType:'text/javascript; charset=utf-8',body:raw.replace(/\n};\s*$/, '\n'+hook+'};')});
        }
        return route.fulfill({path:file});
      });
      await page.addInitScript(seed=>{ Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296); },width);
      await page.addInitScript(()=>{Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{localService:true,lang:'en-US'}],cancel(){},speak(msg){window.spokenWord=msg.text}}});window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}});
      await page.goto('http://localhost/');
      const f=page.frames()[1];
      await f.locator('.card button').first().click();
      const start=f.locator('#catch-start');
      await start.focus();await page.keyboard.press('Enter');
      await f.waitForFunction(()=>round.arcade.running && document.querySelector("#catch-target").textContent.length>0);
      assert.equal(await f.evaluate(()=>innerWidth),width);
      const canvas=f.locator('canvas');
      const box=await canvas.boundingBox();
      assert.ok(box.width>160&&box.height>140 && box.x>=0&&box.x+box.width<=width+1);
      assert.equal(await f.evaluate(()=>document.body.scrollWidth<=innerWidth &&
        document.querySelector('.stage').scrollWidth<=document.querySelector('.stage').clientWidth),true);
      await f.evaluate(()=>Promise.all(['catch-grove','catch-cover','catch-atlas'].map(name=>{
        const image=new Image();image.src='assets/v2/'+name+'.webp';return image.decode();
      })));
      await f.locator('#catch-target').click();
      assert.equal(await f.evaluate(()=>window.spokenWord),'apple');
      await canvas.focus();await page.keyboard.down('a');
      await f.waitForFunction(()=>round.arcade.state.x<425);await page.keyboard.up('a');
      await page.keyboard.press('Space');
      assert.ok(await f.evaluate(()=>round.arcade.paused&&!round.arcade.state.moving));
      await f.locator('#catch-pause').click();
      if(width!==1280){
        const cdp=await page.context().newCDPSession(page);
        const send=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,
          touchPoints:['touchCancel','touchEnd'].includes(type)?[]:[{x,y}]});
        const move=value=>f.waitForFunction(v=>round.arcade.state.moving===v,value,{timeout:1500});
        const drag=value=>f.waitForFunction(v=>round.arcade.state.dragging===v,value,{timeout:1500});
        const b=await f.locator('#catch-right').boundingBox();
        await send('touchStart',b.x+b.width*.5,b.y+15);await move(true);
        await f.waitForFunction(()=>round.arcade.state.x>438);
        await send('touchCancel');await move(false);
        await send('touchStart',box.x+box.width*.3,box.y+box.height*.54);await drag(true);
        await send('touchMove',box.x+box.width*.78,box.y+box.height*.5);
        await f.waitForFunction(()=>round.arcade.state.x>650);
        await send('touchCancel');await drag(false);
        await send('touchStart',box.x+box.width*.5,box.y+box.height*.5);await drag(true);
        await canvas.evaluate(node=>node.dispatchEvent(new TouchEvent('touchcancel')));
        await send('touchEnd');await drag(false);
      }else{
        await page.mouse.move(box.x+box.width*.5,box.y+box.height*.5);
      }
      assert.equal(await f.evaluate(()=>scrollY),0);
      // Populate one view of the real renderer including the long word and
      // distractor. Nothing touches real course data or an account.
      await f.evaluate(()=>{
        const a=round.arcade,items=a.state.objects;
        items.length=0;
        for(const [i,x,y] of [[2,285,105],[1,689,175],[0,408,314],[-1,139,355]]){
          const word=a.pool[Math.max(i,0)];
          items.push({word,x,y,skin:Math.max(i,0),penalty:i<0,width:i<0?44:Math.max(76,word.en.length*15+22),speed:120});
        }
        a.draw();
      });
      if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g19play'+width+'.png'});
      let total=0;
      for(let level=0;level<(width===320?1:3);level++){
        if(level){
          await f.locator('#campaign-next').click();await f.locator('#campaign-next').click();
          await f.locator('#catch-start').click();
        }
        // Use real spawns; control only RNG and collision coordinates.
        const result=await f.evaluate(({level,fail})=>{
          const a=round.arcade,s=a.state,seen=[];
          function spawn(penalty=false,wrong=false){
            s.objects.length=0;
            const saved=Math.random;
            const values=[penalty?.099:.1,wrong?.55:.549,0,0,0];
            Math.random=()=>values.shift()??0;
            try{for(let i=0;i<40&&!s.objects.length;i++)a.update(.04)}finally{Math.random=saved}
            const o=s.objects[0];
            if(o.penalty!==penalty||o.speed!==100+20*a.level)throw Error('spawn boundary');
            return o;
          }
          function catchAt(o){
            o.y=420;o.x=s.x;a.update(.02);
          }
          if(!level){
            for(const threshold of [20,40]){
              while(a.elapsed<threshold){s.objects.length=0;a.update(.04)}
              if(a.level!==threshold/20+1)throw Error('wrong difficulty');
            }
            const miss=spawn();miss.y=420;miss.x=s.x+miss.width/2+45;
            a.update(.02);
            if(a.score||a.lives!==3)throw Error('outside edge counted');
            if(fail){
              miss.y=519;a.update(.02);
              if(a.lives!==2)throw Error('miss did not cost a life');
            }
          }
          while(a.running&&seen.length<5){
            const expected=a.target.en;
            seen.push(expected);
            catchAt(spawn());
            if(!level&&seen.length===1){
              if(a.score!==10||s.combo!==1||s.objects.length)throw Error('first catch');
              const wrong=spawn(false,true);
              if(wrong.word.en===a.target.en)throw Error('wrong test word');
              catchAt(wrong);
              if(s.combo!==0||a.score!==10)throw Error('combo reset');
              if(fail)catchAt(spawn(true));
            }
          }
          a.update(.02);
          return [a.score,a.lives,a.running,seen];
        },{level,fail:width===320});
        if(width===320)assert.deepEqual(result,[10,0,false,['apple']]);
        else assert.deepEqual(result,[level?70:55,level?3:2,false,
          [['apple','orange','international','grape'],['train','school','red','green'],['river','stone','hello','tomato']][level]]);
        total+=result[0];
      }
      if(width!==320)await f.locator('#campaign-next').click();
      await f.locator('.result-banner').waitFor();
      const rows=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:catch-test')));
      assert.equal(rows.length,1);assert.equal(rows[0].id,'G19');assert.equal(rows[0].score,total);
      assert.equal(await page.evaluate(()=>fees),1);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit, one record, '+total+' points; PASS');
      await page.close();
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
