const fs=require("node:fs"),assert=require("node:assert/strict"),{chromium}=require("playwright");
(async()=>{const browser=await chromium.launch({channel:process.env.YQXYY_TEST_BROWSER||"chrome",headless:true});try{
 const page=await browser.newPage({viewport:{width:390,height:780}});
 const outer=fs.readFileSync("css/video-study-integration.css","utf8"),inner=fs.readFileSync("assets/video-study/v1.css","utf8"),app=fs.readFileSync("assets/video-study/v1-app.js","utf8");
 const scroll=app.slice(app.indexOf("function scrollStudyCard("),app.indexOf("function mobileSelect("));
 for(const mode of ["animation-watch-mode","movie-watch-mode","movie-study-lesson","study-embedded-lesson","third-party-watch-mode"]){
  await page.setContent('<html class="sf-android-app"><body><main id="app" class="video-study-shell"><iframe class="video-study-frame"></iframe></main></body></html>');await page.addStyleTag({content:outer});
  await page.locator("iframe").evaluate((frame,mode)=>{const d=frame.contentDocument;d.open();d.write('<html class="study-android-embedded '+mode+'"><body><main id="app"><header><h1>Lesson</h1></header><details id="sources"></details><div class="workspace"><section class="player"><div id="nativePlayerSlot"></div><video id="video" hidden></video><iframe id="biliFrame" hidden></iframe><div class="study-player-details">ExoPlayer · HLS</div></section><section class="study"><nav id="tabs"><button>字幕</button></nav><div id="toolbar"><button>字幕偏移</button></div><div id="content">'+Array.from({length:68},(_,i)=>'<article class="card" id="cue'+i+'">Subtitle '+i+'</article>').join('')+'</div><div id="studyBottom" hidden></div></section></div></main></body></html>');d.close()},mode);
  const frame=page.frames()[1];await frame.addStyleTag({content:inner});
  if(mode==="third-party-watch-mode")await frame.evaluate(()=>{document.getElementById("nativePlayerSlot").hidden=true;document.getElementById("biliFrame").hidden=false});
  for(const viewport of [{width:390,height:780},{width:844,height:360},{width:690,height:320},{width:390,height:780}]){
   await page.setViewportSize(viewport);await page.waitForTimeout(100);
   const slot=frame.locator(mode==="third-party-watch-mode"?"#biliFrame":"#nativePlayerSlot"),box=await slot.boundingBox();
   assert(box&&box.height>50&&box.y>=-1&&box.y+box.height<=viewport.height+1,mode+" video must fit "+JSON.stringify({viewport,box}));
   await frame.evaluate("const content=document.getElementById('content');"+scroll+";scrollStudyCard(document.querySelector('#cue60'),'center')");
   const after=await slot.boundingBox();assert(Math.abs(after.y-box.y)<1,mode+" subtitle scroll moved video");
   assert.equal(await frame.evaluate(()=>scrollY),0);
  }
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
