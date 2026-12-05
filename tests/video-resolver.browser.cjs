const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
process.chdir(require('node:path').resolve(__dirname,'..'));
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage();
    await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<main id="app"></main>'}));
    await page.goto('https://fixture.example.com/');
    for(const name of ['movies','desktop-player','movie-subtitles'])await page.addScriptTag({content:fs.readFileSync('js/'+name+'.js','utf8')});
    await page.addScriptTag({content:fs.readFileSync('js/app.js','utf8').replace('App.start();','')});
    await page.evaluate(()=>{
      class Hls{static isSupported(){return true;}static Events={ERROR:'error'};on(){}loadSource(url){window.loaded=url;}attachMedia(){}destroy(){}stopLoad(){}}
      window.Hls=Hls;window.MediaShelf={bindCards(){},bindPlayer(){},record(){},card(){return '';},movieFilm(){return {};}};
      window.movie={id:'film',tmdbId:671,mediaType:'movie',titleZh:'测试影片',embedUrl:'https://embed.example.com/movie/671',directSources:[{url:'https://media.example.com/original.m3u8',label:'原有直链'}]};
      window.app={el:()=>document.getElementById('app'),escapeHtml:s=>String(s),subtitleControls:App.subtitleControls,subtitlePreferences:App.subtitlePreferences,applySubtitlePreferences:App.applySubtitlePreferences};
      MovieClassroom.getLibrary=async()=>({series:[{films:[['film','Film','测试影片']]}],playableById:new Map([['film',movie]])});
      window.VideoResolver={enabled:true,providers:async()=>[{id:'licensed',name:'授权测试源',mode:'native'}],resolve:async()=>({url:'https://media.example.com/fresh.m3u8',type:'hls'}),watch:()=>()=>{window.disposed=true;}};
    });
    for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
      await page.setViewportSize(viewport);
      await page.evaluate(()=>{MovieClassroom.cleanup();return MovieClassroom.renderWatch(app,'film','resolver-licensed','resolver');});
      assert.equal(await page.evaluate(()=>window.loaded),'https://media.example.com/fresh.m3u8');
      assert.equal(await page.locator('iframe').count(),0);
      assert.equal(await page.getByRole('button',{name:'授权测试源 · 动态授权',includeHidden:true}).getAttribute('aria-pressed'),'true');
      await page.evaluate(()=>MovieClassroom.cleanup());assert.equal(await page.evaluate(()=>window.disposed),true);
    }
    await page.evaluate(()=>{VideoResolver.resolve=async()=>{throw Error('UPSTREAM_TOKEN_EXPIRED');};return MovieClassroom.renderWatch(app,'film','resolver-licensed','resolver');});
    assert.match(await page.locator('[role=alert]').innerText(),/UPSTREAM_TOKEN_EXPIRED/);
    assert.equal(await page.locator('iframe,video').count(),0,'Failure must not silently choose another source');
    console.log('PASS resolver PC/mobile native playback, cleanup and no automatic fallback');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
