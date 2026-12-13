// Optional browser test: node tests/game-remake-match.browser.cjs (Playwright; optional CHROMIUM=path to installed Chromium).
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
    source.postMessage({type:'episode-games:init',ids:['G05','G02','G06'],episodeKey:'match-test',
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
      await f.waitForFunction(()=>round.arcade.running && round.arcade.labels.length>0);
      assert.equal(await f.evaluate(()=>innerWidth),width);
      assert.equal(await f.evaluate(()=>document.body.scrollWidth<=innerWidth &&
        document.querySelector('.stage').scrollWidth<=document.querySelector('.stage').clientWidth),true);
      if(process.env.PREVIEW)await page.screenshot({path:'/tmp/g05play'+width+'.png'});
      const before=await f.evaluate(()=>round.arcade.state.board.flat());
      const pairs=await f.evaluate(()=>{
        const board=round.arcade.state.board.map(a=>[...a]), out={};
        for(let i=0;i<49;i++)for(const j of [i+1,i+7]){
          if(j>=49 || (j===i+1&&j%7===0))continue;
          const a=board[Math.floor(i/7)],b=board[Math.floor(j/7)];
          [a[i%7],b[j%7]]=[b[j%7],a[i%7]];
          out[Arcade.matches(board).length?'yes':'no']=[i,j];
          [a[i%7],b[j%7]]=[b[j%7],a[i%7]];
        }
        return out;
      });
      const box=await f.locator('canvas').boundingBox();
      assert.ok(Math.abs(box.width-box.height)<2);
      const center=i=>[box.x+(i%7+.5)*box.width/7,box.y+(Math.floor(i/7)+.5)*box.height/7];
      for(const i of pairs.no)await (width===1280?page.mouse.click(...center(i)):page.touchscreen.tap(...center(i)));
      await f.waitForFunction(()=>!round.arcade.state.busy);
      assert.deepEqual(await f.evaluate(()=>round.arcade.state.board.flat()),before);
      assert.equal(await f.evaluate(()=>round.arcade.state.moves),25);
      if(width===1280){
        await page.mouse.move(...center(pairs.yes[0]));await page.mouse.down();
        await page.mouse.move(...center(pairs.yes[1]));await page.mouse.up();
      }else for(const i of pairs.yes)await page.touchscreen.tap(...center(i));
      await f.waitForFunction(()=>round.arcade.state.moves===24);
      await page.keyboard.press('p');assert.equal(await f.evaluate(()=>round.arcade.paused),true);
      await page.keyboard.press('p');
      await f.waitForFunction(()=>!round.arcade.state.busy);
      const score=await f.evaluate(()=>round.arcade.score);assert.ok(score>=30);
      await page.keyboard.press('Space');
      await f.waitForFunction(v=>round.arcade.score===Math.max(0,v-50),score);
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Enter');
      await f.waitForFunction(()=>document.querySelector('.word-reader-focus').textContent.includes(' · '));
      if(width===320){
        const specials=await f.evaluate(()=>{
          const e=round.arcade, b=e.state.board;
          const pos=(r,c)=>({x:(c+.5)*900/7,y:(r+.5)*600/7});
          return [4,5].map(length=>{
            for(let r=0;r<7;r++)for(let c=0;c<7;c++)b[r][c]=(r+c)%4;
            b[3]=length===4?[1,1,0,1,2,3,0]:[1,1,0,1,1,3,0];b[2][2]=1;
            e.tap(pos(2,2));e.release(pos(3,2));
            e.update(.035);e.update(.035);
            const kind=e.state.special.get(23);
            for(let i=0;i<100&&e.state.busy;i++)e.update(.035);
            return kind;
          });
        });
        assert.deepEqual(specials,['row','burst']);
      }
      // Search real legal moves, then step only the local round clock for cascades.
      if(width===390){
        let sum=0;
        for(let level=0;level<3;level++){
          if(level)await f.locator('#arcade-start').click();
          const points=await f.evaluate(()=>{
            const e=round.arcade, s=e.state;
            const point=i=>({x:(i%7+.5)*900/7,y:(Math.floor(i/7)+.5)*600/7});
            for(let n=0;n<25 && round.arcade===e && !round.done;n++){
              const cells=s.board.flat();
              let best=-1,pair;
              for(let i=0;i<49;i++)for(const j of [i+1,i+7]){
                if(j>=49 || (j===i+1&&j%7===0))continue;
                [cells[i],cells[j]]=[cells[j],cells[i]];
                const hits=Arcade.matches(Array.from({length:7},(_,r)=>cells.slice(r*7,r*7+7)));
                const merit=hits.reduce((a,k)=>a+(cells[k]===0?20:1),0);
                if(merit>best){best=merit;pair=[i,j]}
                [cells[i],cells[j]]=[cells[j],cells[i]];
              }
              if(best<=0)throw Error('unplayable board');
              e.tap(point(pair[0]));e.release(point(pair[1]));
              let ticks=0;
              while(s.busy && ++ticks<500)e.update(.035);
              if(s.busy)throw Error('cascade did not settle');
            }
            if(s.collected<15)throw Error('missing goal');
            return e.score;
          });
          sum+=points;
          await f.locator('#campaign-next').click();
          if(level<2)await f.locator('#campaign-next').click();
        }
        const records=await f.evaluate(()=>JSON.parse(localStorage.getItem('episodeArcadeScores:match-test')));
        assert.equal(records.length,1);assert.equal(records[0].score,sum);assert.equal(records[0].id,'G05');
        console.log('Three levels, one final record:',sum);
      }
      assert.equal(await page.evaluate(()=>fees),1);
      assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': first move '+score+', one debit; PASS');
      await page.close();
    }
  } finally { await browser.close(); }
}
run().catch(err=>{console.error(err);process.exitCode=1});
