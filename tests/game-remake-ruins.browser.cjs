// Optional browser test: node tests/game-remake-ruins.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    for(const n of [1,2,3])source.postMessage({type:'episode-games:init',ids:['G20','G02','G06'],episodeKey:'too-short',
      words:['wrong','bank','test'].slice(0,n).map(en=>({en,zh:'测试'}))},origin);
    source.postMessage({type:'episode-games:init',ids:['G20','G02','G06'],episodeKey:'ruins-test',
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
      await page.addInitScript(seed=>{ Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296); },width);
      await page.addInitScript(()=>{Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{localService:true,lang:'en-US'}],cancel(){},speak(msg){window.spokenWord=msg.text}}});window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}});
      await page.goto('http://localhost/');
      const f=page.frames()[1];
      await f.locator('.card button').first().click();
      const start=f.locator('#arcade-start'),grid=f.locator('.ru-grid'),tiles=f.locator('[data-cell]');
      const count=()=>f.locator('[data-state=selected]').count();
      const score=()=>f.locator('#score').textContent().then(v=>Number(v.match(/\d+/)[0]));
      const key=s=>page.keyboard.press(s);
      const act=s=>f.locator('[data-act='+s+']').click();
      await start.click();
      assert.equal(await f.evaluate(()=>innerWidth),width);
      for(const name of ['ruins-map','ruins-cover','ruins-atlas']){
        await f.evaluate(name=>{const im=new Image();im.src='assets/v2/'+name+'.webp';return im.decode()},name);
      }
      const rect=await grid.boundingBox();
      assert.ok(rect.width>160 && rect.x>=0 && rect.x+rect.width<=width+1);
      assert.ok(await f.evaluate(()=>document.body.scrollWidth<=innerWidth));
      assert.equal(await f.locator('.ruins.kit-lite').count()===1||width!==320,true);
      await f.locator('.ru-clues button').first().click();
      assert.equal(await f.evaluate(()=>window.spokenWord),'international');
      await tiles.first().focus();
      await key('p');assert.ok(await start.isVisible());await start.click();
      await key('x');assert.equal(await count(),2);assert.equal(await score(),0);
      await key('Escape');assert.equal(await count(),0);
      await key('Enter');await key('ArrowRight');await key('Enter');
      await key('ArrowDown');await key('Enter');assert.equal(await count(),3);
      await key('ArrowLeft');await key('ArrowUp');await key('Enter');assert.equal(await count(),3);
      await key('ArrowRight');await key('Enter');assert.equal(await count(),2);
      await key('ArrowDown');await key('ArrowRight');await key('Enter');assert.equal(await count(),3);
      await key('ArrowRight');await key('ArrowRight');await key('Enter');assert.equal(await count(),3);
      await key('Space');assert.equal(await count(),0);assert.equal(await score(),0);
      await grid.scrollIntoViewIfNeeded();
      const center=async i=>{const b=await tiles.nth(i).boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2}};
      if(width!==1280){
        const cdp=await page.context().newCDPSession(page);
        const touch=async(type,i)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:i==null?[]:[await center(i)]});
        const check=n=>f.waitForFunction(n=>document.querySelectorAll('[data-state=selected]').length===n,n);
        await touch('touchStart',0);await touch('touchMove',1);await check(2);
        await touch('touchCancel');await check(0);
        await touch('touchStart',0);await touch('touchMove',1);await check(2);
        await touch('touchEnd');await check(2);await act('clear');
      }
      const bank=[['apple','almond','international','grape'],['train','school','red','green'],['river','stone','hello','tomato']];
      for(let level=0;level<3;level++){
        if(level){
          await f.locator('#campaign-next').click();await f.locator('#campaign-next').click();
          await start.click();
        }
        const words=[...bank[level]];
        // Recover the original serpentine routes from visible lesson letters alone.
        const chars=await tiles.allTextContents(),routes=[];
        for(let i=0;words.length;){
          const route=[];let word='';
          for(let j=0;j<16;j++,i++){
            const id=Math.floor(i/6)*6+(Math.floor(i/6)%2?5-i%6:i%6);
            word+=chars[id];route.push(id);
            if(words.includes(word)){words.splice(words.indexOf(word),1);i++;break}
          }
          assert.ok(route.length<16,'lesson bank mismatch');
          routes.push(route);
        }
        assert.deepEqual(routes[0].slice(0,6),[0,1,2,3,4,5]);
        async function solve(route){
          await f.evaluate(ids=>{
            const tiles=document.querySelectorAll('[data-cell]');
            for(const i of ids)tiles[i].click();
            document.querySelector('[data-act=submit]').click();
          },route);
        }
        if(!level){
          // An alternate matching 'a' can steal a tile from almond. Never hint
          // on occupied tiles or make an unfinishable round mandatory.
          const alt=routes[0].slice();
          // The penultimate letter of international can use almond's first
          // cell (13) instead of 6. Both sit next to cells 7 and 12.
          assert.equal(chars[13], 'a');assert.equal(alt.at(-2),6);
          alt[alt.length-2]=13;
          await solve(alt);await act('hint');assert.equal(await score(),200);assert.equal(await count(),0);
          await act('undo');assert.equal(await score(),0);
          // Reverse drag through the two turns of the longest word.
          const seq=routes[0].slice().reverse();
          await grid.scrollIntoViewIfNeeded();
          let p=await center(seq.shift());await page.mouse.move(p.x,p.y);await page.mouse.down();
          for(const i of seq){p=await center(i);await page.mouse.move(p.x,p.y)}
          await page.mouse.up();
        }else await solve(routes[0].slice().reverse());
        assert.equal(await score(),200);assert.equal(await f.locator('[data-state=gold]').count(),routes[0].length);
        await act('hint');assert.equal(await score(),175);assert.equal(await count(),2);
        if(!level&&process.env.PREVIEW)await page.screenshot({path:'/tmp/g20play'+width+'.png'});
        await act('clear');await solve(routes[1]);assert.equal(await score(),275);
        await solve(routes[2].slice().reverse());assert.equal(await score(),375);
        await solve(routes[3]);
      }
      await f.locator('#campaign-next').click();await f.locator('.result-banner').waitFor();
      const rows=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:ruins-test')));
      assert.equal(rows.length,1);assert.equal(rows[0].id,'G20');assert.equal(rows[0].score,1425);
      assert.equal(await page.evaluate(()=>fees),1);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': 3 levels · one debit, one record, 1425 points; PASS');
      await page.close();
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
