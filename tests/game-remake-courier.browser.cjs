// Optional browser test: node tests/game-remake-courier.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G27','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G27','G02','G06'],episodeKey:'courier-test',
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
      const f=page.frames()[1], open=f.locator('.card').filter({hasText:'云上信使'});
      await open.waitFor();
      await open.locator('button').first().click();
      const grid=f.locator('.courier-grid'),start=f.locator('#arcade-start');
      await start.waitFor();
      const sprites=await f.evaluate(()=>Promise.all(['courier-board','courier-atlas','courier-cover'].map(async k=>{
        const img=new Image();img.src='assets/v2/'+k+'.webp';await img.decode();return [img.naturalWidth,img.naturalHeight];
      })));
      assert.ok(sprites.every(([w,h])=>w>=500&&h>=400));
      assert.ok(await f.locator('.courier-grid').count());
      const b=await grid.boundingBox();
      assert.ok(b.width>=(width===320?196:210)&&b.x>=0&&b.x+b.width<=width+1);
      if(width===320){
        const a=await f.locator('.courier-controls').boundingBox();
        assert.ok(a.y+a.height<=height,a.y+a.height+' outside '+height);
      }
      assert.ok(await f.evaluate(()=>document.body.scrollWidth<=innerWidth));
      await start.focus();await page.keyboard.press('Enter');
      const current=()=>grid.locator('[data-current="true"]');
      const cells=()=>grid.locator('[data-cell]').evaluateAll(nodes=>nodes.map(el=>({
        i:+el.dataset.cell,kind:el.dataset.kind,ring:el.dataset.ring==null?null:+el.dataset.ring,current:el.dataset.current==='true'
      })));
      const adjacent=(i)=>[[i-7,'ArrowUp'],[i+7,'ArrowDown'],[i-1,'ArrowLeft'],[i+1,'ArrowRight']]
        .filter(([j,k])=>j>=0&&j<49&&(k!=='ArrowLeft'||i%7!==0)&&(k!=='ArrowRight'||i%7!==6));
      function routeFor(nodes,start,goal,avoidOther=false){
        const queue=[[start,[]]],seen=new Set([start]);
        while(queue.length){
          const [i,path]=queue.shift();if(i===goal)return path;
          for(const [j,k] of adjacent(i))if(!seen.has(j)&&(!avoidOther||nodes[j].kind!=='ring'||j===goal)){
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
          if(j!==goal||goal!==3||await grid.isVisible())await f.waitForFunction(j=>
            !!document.querySelector(`.courier-grid [data-cell="${j}"][data-current="true"]`)||
            !!document.querySelector('#campaign-next'),j);
        }
      }
      const stages=[['apple','almond','international','grape'],['train','school','red','green'],['river','stone','hello','tomato']];
      const loss=width===320;
      for(let level=0;level<(loss?1:3);level++){
        if(level){
          await f.locator('#campaign-next').click();await f.locator('#campaign-next').click();
          await start.click();
        }
        await current().waitFor();
        const nodes=await cells();
        assert.equal(nodes.length,49);
        assert.equal(nodes.find(x=>x.current).i,38);
        assert.equal(nodes[3].kind,'mailbox');
        const terms=f.locator('.courier-word');
        const ordered=stages[level], titles=await terms.evaluateAll(nodes=>nodes.map(el=>el.querySelector('strong').textContent));
        const index=Object.fromEntries(titles.map((v,i)=>[v,i]));
        assert.deepEqual(Object.keys(index).sort(),[...ordered].sort());
        await terms.filter({hasText:ordered[2]}).first().click();
        assert.equal(await f.evaluate(()=>window.spokenWord),ordered[2]);
        await current().focus();
        if(level===0){
          const clock=await f.locator('.courier-clock').textContent();
          await page.keyboard.press('p');
          await f.getByRole('button',{name:/继续/}).waitFor();
          if(loss)await page.clock.fastForward(5000);
          await page.keyboard.press('ArrowLeft');
          assert.equal(await current().getAttribute('data-cell'),'38');
          assert.equal(await f.locator('.courier-clock').textContent(),clock);
          await page.keyboard.press('p');assert.equal(await start.isVisible(),false);
          const nearby=adjacent(38).find(([i])=>Math.abs(i-38)===1&&nodes[i].kind!=='ring');
          assert.ok(nearby);
          if(width!==1280){
            const cdp=await page.context().newCDPSession(page),b=await grid.locator(`[data-cell="${nearby[0]}"]`).boundingBox();
            await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
            await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
            assert.equal(await current().getAttribute('data-cell'),'38');
            const pad=await f.locator('[data-step="-1"]').boundingBox();
            await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pad.x+pad.width/2,y:pad.y+pad.height/2}]});
            await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
            await page.waitForTimeout(290);
            assert.equal(await current().getAttribute('data-cell'),'38');
            const p=await current().boundingBox();
            await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x+p.width/2,y:p.y+p.height/2}]});
            await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
            await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            assert.equal(+await current().getAttribute('data-cell'),nearby[0]);
            await walk(38,{touch:true});
          }
          await page.keyboard.press(nearby[1]);
          assert.equal(+await current().getAttribute('data-cell'),nearby[0]);
          await walk(38,{touch:width!==1280});
          await walk(3,{avoid:true,touch:width!==1280});
          assert.equal(await f.locator('#campaign-next').count(),0);
          assert.equal(await f.locator('.courier-word.lit').count(),0);
          assert.notEqual(await grid.getAttribute('data-carry'),'true');
          await walk(38,{avoid:true,touch:width!==1280});
          if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g27play'+width+'.png'});
        }
        if(loss){
          await page.clock.fastForward(117000);
        }else{
          if(level===0){
            const first=f.locator('.courier-clue'),clue=await first.textContent();
            const wrong=nodes.find(x=>x.ring!=null&&x.ring!==index[ordered[0]]&&routeFor(nodes,38,x.i,true));
            assert.ok(wrong);await walk(wrong.i,{avoid:true,touch:width!==1280});
            assert.equal(await first.textContent(),clue);
            assert.equal(await f.locator('.courier-word.lit').count(),0);
            assert.notEqual(await grid.getAttribute('data-carry'),'true');
          }
          for(let n=0;n<4;n++){
            const target=nodes.find(x=>x.ring===index[ordered[n]]);
            assert.ok(target);await walk(target.i,{avoid:true,touch:width!==1280});
            assert.equal(await grid.getAttribute('data-carry'),'true');
            assert.equal(await f.locator('.courier-word.lit').count(),n);
            await walk(3,{avoid:true,touch:width!==1280});
            if(n<3){
              assert.notEqual(await grid.getAttribute('data-carry'),'true');
              assert.equal(await f.locator('.courier-word.lit').count(),n+1);
            }
          }
          await f.locator('#campaign-next').waitFor();
        }
      }
      if(!loss)await f.locator('#campaign-next').click();
      await f.locator('.result-banner').waitFor();
      const rows=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:courier-test')));
      assert.equal(rows.length,1);assert.equal(rows[0].id,'G27');
      assert.equal(rows[0].score,loss?0:1200);
      assert.equal(await page.evaluate(()=>fees),1);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit, one record, '+rows[0].score+' points; PASS');
      await page.close();
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
