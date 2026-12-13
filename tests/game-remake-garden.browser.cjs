// Optional browser test: node tests/game-remake-garden.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G24','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G24','G02','G06'],episodeKey:'garden-test',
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
        return route.fulfill({path:file});
      });
      await page.addInitScript(seed=>{Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);},width);
      await page.addInitScript(()=>{
        Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{localService:true,lang:'en-US'}],cancel(){},speak(msg){window.spokenWord=msg.text}}});
        window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
      });
      if(width===320)await page.clock.install();
      await page.goto('http://localhost/');
      const f=page.frames()[1], open=f.locator('.card').filter({hasText:'晶格守护'});
      await open.waitFor();
      await open.locator('button').first().click();
      const grid=f.locator('.garden-grid'),start=f.locator('#arcade-start');
      await start.waitFor();
      const sprites=await f.evaluate(()=>Promise.all(['garden-board','garden-atlas','garden-cover'].map(async k=>{
        const img=new Image();img.src='assets/v2/'+k+'.webp';await img.decode();return [img.naturalWidth,img.naturalHeight];
      })));
      assert.ok(sprites.every(([w,h])=>w>=500&&h>=400));
      assert.ok(await f.locator('.garden-grid').count());
      const b=await grid.boundingBox();
      assert.ok(b.width>=(width===320?196:210)&&b.x>=0&&b.x+b.width<=width+1);
      if(width===320){
        const a=await f.locator('.garden-actions').boundingBox();
        assert.ok(a.y+a.height<=height,a.y+a.height+' outside '+height);
      }
      assert.ok(await f.evaluate(()=>document.body.scrollWidth<=innerWidth));
      await start.focus();await page.keyboard.press('Enter');
      const current=()=>grid.locator('[data-current="true"]');
      const cells=()=>grid.locator('button[data-cell]').evaluateAll(nodes=>nodes.map(el=>({
        i:+el.dataset.cell,kind:el.dataset.kind,bud:el.dataset.bud==null?null:+el.dataset.bud,current:el.dataset.current==='true'
      })));
      const adjacent=(i)=>[[i-7,'ArrowUp'],[i+7,'ArrowDown'],[i-1,'ArrowLeft'],[i+1,'ArrowRight']]
        .filter(([j,k])=>j>=0&&j<49&&(k!=='ArrowLeft'||i%7!==0)&&(k!=='ArrowRight'||i%7!==6));
      function routeFor(nodes,start,goal,avoidOtherBuds=false){
        const queue=[[start,[]]],seen=new Set([start]);
        while(queue.length){
          const [i,path]=queue.shift();if(i===goal)return path;
          for(const [j,k] of adjacent(i))if(!seen.has(j)&&nodes[j].kind!=='leaf'&&
             (!avoidOtherBuds||nodes[j].kind!=='bud'||j===goal)){
            seen.add(j);queue.push([j,[...path,[j,k]]]);
          }
        }
        return null;
      }
      async function walk(goal,{avoid=false,touch=false}={}){
        const nodes=await cells(),begin=nodes.find(x=>x.current).i;
        const path=routeFor(nodes,begin,goal,avoid);
        assert.ok(path,`no route from ${begin} to ${goal}`);
        for(const [j,k] of path){
          if(touch)await grid.locator(`[data-cell="${j}"]`).tap();
          else await page.keyboard.press(k);
          if(j!==goal||goal!==24||await grid.isVisible())await f.waitForFunction(j=>
            !!document.querySelector(`.garden-grid [data-cell="${j}"][data-current="true"]`)||
            !!document.querySelector('#campaign-next'),j);
        }
      }
      const loss=width===320;
      for(let level=0;level<(loss?1:3);level++){
        if(level){
          await f.locator('#campaign-next').click();await f.locator('#campaign-next').click();
          await start.click();
        }
        await current().waitFor();
        const nodes=await cells();
        assert.equal(nodes.length,49);
        assert.equal(nodes.find(x=>x.current).i,24);
        assert.equal(nodes[24].kind,'prism');
        assert.ok(nodes.some(x=>x.kind==='leaf'));
        if(level===0){
          const frozen=await f.locator('.garden-clock').textContent();
          await page.keyboard.press('p');
          await f.getByRole('button',{name:'继续探索'}).waitFor();
          if(loss)await page.clock.fastForward(5000);
          await page.keyboard.press('ArrowLeft');
          assert.equal(await current().getAttribute('data-cell'),'24');
          assert.equal(await f.locator('.garden-clock').textContent(),frozen);
          await page.keyboard.press('p');
          assert.equal(await start.isVisible(),false);
        }
        const terms=f.locator('.garden-word');
        const words=(await terms.allTextContents()).join(' ');
        assert.ok(words.includes(['international','school','tomato'][level]),words);
        const ordered=[['apple','almond','international','grape'],['train','school','red','green'],['river','stone','hello','tomato']][level];
        const titles=await terms.evaluateAll(nodes=>nodes.map(el=>[el.querySelector('strong').textContent,+el.dataset.bud]));
        const index=Object.fromEntries(titles);
        assert.deepEqual(Object.keys(index).sort(),[...ordered].sort());
        const read=terms.filter({hasText:['international','school','tomato'][level]}).first();
        await read.click();
        assert.equal(await f.evaluate(()=>window.spokenWord),['international','school','tomato'][level]);
        await current().focus();
        const nearby=adjacent(24).find(([i])=>nodes[i].kind!=='leaf'&&nodes[i].kind!=='bud');
        assert.ok(nearby);
        if(width!==1280&&level===0){
          const cdp=await page.context().newCDPSession(page);
          const near=grid.locator(`[data-cell="${nearby[0]}"]`);
          const touch=await near.boundingBox();
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:touch.x+touch.width/2,y:touch.y+touch.height/2}]});
          await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
          assert.equal(await current().getAttribute('data-cell'),'24');
          const source=await current().boundingBox();
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:source.x+source.width/2,y:source.y+source.height/2}]});
          await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:touch.x+touch.width/2,y:touch.y+touch.height/2}]});
          await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          assert.equal(+await current().getAttribute('data-cell'),nearby[0]);
          await walk(24,{touch:true});
        }
        await page.keyboard.press(nearby[1]);
        assert.equal(+await current().getAttribute('data-cell'),nearby[0]);
        await walk(24,{touch:width!==1280});
        assert.equal(await f.locator('.garden-word.lit').count(),0);
        assert.equal(await f.locator('#campaign-next').count(),0);
        if(level===0){
          const source=nodes.find(x=>x.kind==='path'&&adjacent(x.i).some(([j])=>nodes[j].kind==='leaf')&&routeFor(nodes,24,x.i,true));
          const [,blocked]=adjacent(source.i).find(([j])=>nodes[j].kind==='leaf');
          await walk(source.i,{avoid:true,touch:width!==1280});
          await page.keyboard.press(blocked);
          assert.equal(Number(await current().getAttribute('data-cell')),source.i);
          assert.match(await f.locator('.garden-note').textContent(),/树叶/);
          await walk(24,{avoid:true,touch:width!==1280});
        }
        if(level===0&&!loss){
          const first=f.locator('.garden-clue');
          const clue=await first.textContent();
          const wrong=nodes.find(x=>x.bud!=null&&x.bud!==index[ordered[0]]&&routeFor(nodes,24,x.i,true));
          assert.ok(wrong);
          await walk(wrong.i,{avoid:true,touch:width!==1280});
          assert.equal(await first.textContent(),clue);
          assert.equal(await f.locator('.garden-word.lit').count(),0);
          await walk(24,{touch:width!==1280});
        }
        if(!level&&process.env.PREVIEW)await page.screenshot({path:'/tmp/g24play'+width+'.png'});
        if(loss){
          await page.clock.fastForward(95000);
        }else{
          for(let n=0;n<4;n++){
            const target=nodes.find(x=>x.bud===index[ordered[n]]);
            assert.ok(target);
            await walk(target.i,{touch:width!==1280});
            assert.equal(await f.locator('.garden-word.lit').count(),n+1);
          }
          await walk(24,{touch:width!==1280});
          await f.locator('#campaign-next').waitFor();
        }
      }
      if(!loss)await f.locator('#campaign-next').click();
      await f.locator('.result-banner').waitFor();
      const rows=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:garden-test')));
      assert.equal(rows.length,1);assert.equal(rows[0].id,'G24');
      assert.equal(rows[0].score,loss?0:1500);
      assert.equal(await page.evaluate(()=>fees),1);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit, one record, '+rows[0].score+' points; PASS');
      await page.close();
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
