// Optional browser test: node tests/game-remake-lumen.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G25','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G25','G02','G06'],episodeKey:'lumen-test',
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
      const f=page.frames()[1], open=f.locator('.card').filter({hasText:'光路连锁'});
      await open.waitFor();
      await open.locator('button').first().click();
      const grid=f.locator('.lumen-grid'),start=f.locator('#arcade-start');
      await start.waitFor();
      const images=await f.evaluate(()=>Promise.all(['lumen-board','lumen-atlas','lumen-cover'].map(async k=>{
        const i=new Image();i.src='assets/v2/'+k+'.webp';await i.decode();return [i.naturalWidth,i.naturalHeight];
      })));
      assert.ok(images.every(([w,h])=>w>=500&&h>=400));
      const b=await grid.boundingBox();assert.ok(b.x>=0&&b.width>=190&&b.x+b.width<=width+1);
      assert.ok(await f.evaluate(()=>document.body.scrollWidth<=innerWidth));
      if(width===320||height===360){
        const a=await f.locator('.lumen-actions').boundingBox();
        assert.ok(a.y+a.height<=height,a.y+a.height+' outside '+height);
      }
      const cell=i=>grid.locator(`button[data-cell="${i}"]`);
      const ports=i=>cell(i).getAttribute('data-ports');
      const sortD=s=>Array.from(s).sort().join('');
      const deltaDir={'-1':'W',1:'E','-5':'N',5:'S'};
      const rot=i=>(i%5)*5+4-Math.floor(i/5);
      const rotate=(i,n)=>{while(n-->0)i=rot(i);return i;};
      const bases=[[12,7,2,1,0],[12,7,6,1,0],[12,7,2,1,6,5,0]];
      const activate=async i=>{
        if(width!==1280){await cell(i).tap();return;}
        let from=Number(await grid.locator('button[tabindex="0"]').getAttribute('data-cell'));
        while(Math.floor(from/5)!==Math.floor(i/5)){
          const diff=i>from?5:-5;
          await page.keyboard.press(diff>0?'ArrowDown':'ArrowUp');from+=diff;
        }
        while(from!==i){
          const diff=i>from?1:-1;
          await page.keyboard.press(diff>0?'ArrowRight':'ArrowLeft');from+=diff;
        }
        const active=await f.evaluate(()=>document.activeElement?.dataset.cell);
        if(active!==String(i))await cell(i).focus();
        await page.keyboard.press('Space');
      };
      const actual=['apple','almond','international','grape'];
      const sets=[actual,['train','school','red','green'],['river','stone','hello','tomato']];
      const zh=[['苹果','杏仁','国际的','葡萄'],['火车','学校','红色','绿色'],['河流','石头','你好','番茄']];
      const loss=width===320;
      for(let level=0;level<(loss?1:3);level++){
        if(level){
          await f.locator('#campaign-next').click();await f.locator('#campaign-next').click();
          await start.click();
        }else{
          await start.focus();await page.keyboard.press('Enter');
        }
        assert.equal(await grid.locator('button[data-cell]').count(),25);
        const terms=f.locator('.lumen-word');
        const wordRows=await terms.evaluateAll(els=>els.map(x=>x.querySelector('strong').textContent));
        assert.deepEqual([...wordRows].sort(),[...sets[level]].sort());
        assert.match(await f.locator('.lumen-clue').textContent(),new RegExp(zh[level][0]));
        const term=sets[level][2];
        await terms.filter({hasText:term}).first().click();
        assert.equal(await f.evaluate(()=>window.spokenWord),term);
        if(level===0){
          const p=await ports(7);assert.ok(p);
          if(width!==1280){
            const cdp=await page.context().newCDPSession(page);
            const a=await cell(7).boundingBox();
            await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:a.x+a.width/2,y:a.y+a.height/2}]});
            await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
            assert.equal(await ports(7),p);
          }
          if(width===1280){
            await cell(12).focus();await page.keyboard.press('ArrowUp');
            assert.equal(await f.evaluate(()=>document.activeElement.dataset.cell),'7');
            await page.keyboard.press('Space');
          }else await activate(7);
          assert.notEqual(sortD(await ports(7)),sortD(p));
          const clock=await f.locator('.lumen-clock').textContent();
          await page.keyboard.press('p');
          await start.waitFor();
          if(loss)await page.clock.fastForward(5000);
          assert.ok(await start.isVisible());
          assert.equal(await f.locator('.lumen-clock').textContent(),clock);
          await start.click();
          assert.equal(await start.isVisible(),false);
          await activate(12);assert.equal(await f.locator('#campaign-next').count(),0);
          assert.equal(await f.locator('.lumen-word.lit').count(),0);
          if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g25play'+width+'.png'});
        }
        if(loss){await page.clock.fastForward(93000);break;}
        async function light(word){
          const n=wordRows.indexOf(word);
          const route=bases[level].map(i=>rotate(i,n));
          for(let j=1;j<route.length-1;j++){
            const i=route[j],want=sortD(deltaDir[route[j-1]-i]+deltaDir[route[j+1]-i]);
            for(let r=0;r<4&&sortD(await ports(i))!==want;r++)await activate(i);
            assert.equal(sortD(await ports(i)),want);
          }
          assert.equal(await cell(route.at(-1)).getAttribute('data-powered'),'true');
          return route.at(-1);
        }
        if(level===0){
          const wrong=await light(sets[level][1]);
          await activate(wrong);
          assert.equal(await f.locator('.lumen-word.lit').count(),0);
          assert.match(await f.locator('.lumen-clue').textContent(),new RegExp(zh[level][0]));
        }
        for(const word of sets[level]){
          const end=await light(word);
          // The path being connected does not award another word, or the right word before confirmation.
          assert.equal(await f.locator('.lumen-word.lit').count(),sets[level].indexOf(word));
          await activate(end);
          assert.equal(await f.locator('.lumen-word.lit').count(),sets[level].indexOf(word)+1);
        }
        await activate(12);await f.locator('#campaign-next').waitFor();
      }
      if(!loss)await f.locator('#campaign-next').click();
      await f.locator('.result-banner').waitFor();
      const rows=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:lumen-test')));
      assert.equal(rows.length,1);assert.equal(rows[0].id,'G25');
      assert.equal(rows[0].score,loss?0:1500);
      assert.equal(await page.evaluate(()=>fees),1);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': one debit, one record, '+rows[0].score+' points; PASS');
      await page.close();
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
