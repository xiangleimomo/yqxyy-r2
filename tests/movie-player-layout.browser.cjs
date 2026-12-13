process.chdir(require('node:path').resolve(__dirname,'..'));
const {chromium}=require('playwright');
const fs=require('fs'),assert=require('assert');
(async()=>{const browser=await chromium.launch({channel:process.env.YQXYY_TEST_BROWSER||'chrome',headless:true});try{
 const page=await browser.newPage();await page.route('https://example.test/**',r=>r.fulfill({body:''}));
 const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScdnyAAAAABJRU5ErkJggg==','base64');
 await page.route('https://example.test/backdrop.jpg',r=>r.fulfill({contentType:'image/png',body:pixel}));
 await page.route('https://image.tmdb.org/**',r=>r.fulfill({contentType:'image/png',body:pixel}));
 await page.route('http://fixture.test/**',r=>r.fulfill({body:'<main id="app"></main>'}));await page.goto('http://fixture.test/');
 await page.setContent('<main id="app"></main>');
 const indexHtml=fs.readFileSync('index.html','utf8');
 for(const m of indexHtml.matchAll(/href="(css\/[^"?]+)(?:\?[^\"]*)?"/g))await page.addStyleTag({content:fs.readFileSync(''+m[1],'utf8')});
 const toolbarStyle=indexHtml.match(/<style id="sf-movie-toolbar-v2">([\s\S]*?)<\/style>/);if(toolbarStyle)await page.addStyleTag({content:toolbarStyle[1]});
 await page.addScriptTag({content:fs.readFileSync('js/web-embed-guard.js','utf8')});
 await page.addScriptTag({content:fs.readFileSync('js/movies.js','utf8')});
 await page.addScriptTag({content:fs.readFileSync('js/desktop-player.js','utf8')});
 await page.addScriptTag({content:fs.readFileSync('js/movie-subtitles.js','utf8')});
 await page.addScriptTag({content:fs.readFileSync('js/app.js','utf8').replace('App.start();','')});
 await page.evaluate(()=>{
  class Hls{static isSupported(){return true;}static Events={ERROR:'error'};on(){}loadSource(url){window.loadedMovie=url;}attachMedia(){}destroy(){}stopLoad(){}}
  window.Hls=Hls;window.MediaShelf={bindCards(){},bindPlayer(){},record(){},card(){return '';},movieFilm(){return {};}};
  const movie={id:'film',titleZh:'测试电影',backdropUrl:'https://example.test/backdrop.jpg',embedUrl:'https://example.test/embed',playerMode:'dulo',directSources:[{url:'https://example.test/full.m3u8',label:'完整电影直链'},{url:'https://example.test/backup.m3u8',label:'备用直链'}]};
  window.app={el:()=>document.getElementById('app'),escapeHtml:s=>String(s),subtitleControls:App.subtitleControls,subtitlePreferences:App.subtitlePreferences,applySubtitlePreferences:App.applySubtitlePreferences};
  MovieClassroom.buildLibrary=MovieClassroom.getLibrary=async()=>({series:[{films:[['film','Film','测试电影']]}],playableById:new Map([['film',movie]])});
  return MovieClassroom.renderWatch(app,'film');
 });
 assert.equal(await page.locator('video').count(),1);assert.equal(await page.evaluate(()=>loadedMovie),'https://example.test/full.m3u8');
 assert.equal(await page.locator('.movie-start-poster').count(),1,'Direct HLS displays film artwork before playback');
 assert.equal(await page.locator('.movie-start-artwork').getAttribute('src'),'https://example.test/backdrop.jpg');
 assert.equal(await page.locator('video').getAttribute('poster'),'https://example.test/backdrop.jpg');
 await page.locator('video').dispatchEvent('play');
 assert.equal(await page.locator('.movie-start-poster').count(),0,'Artwork leaves after playback starts');

 // A newly added film, absent from any hard-coded mapping, must resolve by
 // numeric TMDB ID and English title and reuse its saved landscape backdrop.
 await page.evaluate(()=>{
  window.backdropRequestsMade=0;
  const realFetch=window.fetch;
  window.fetch=(url,options)=>{
    if(String(url).startsWith('/.netlify/functions/movie-backdrop?')){
      window.backdropRequestsMade++;
      window.lastBackdropRequest=String(url);
      return Promise.resolve({ok:true,json:async()=>({url:'https://image.tmdb.org/t/p/w1280/new-movie.jpg'})});
    }
    return realFetch(url,options);
  };
  MovieClassroom.attachDirectPoster(document.querySelector('video'),{
    tmdbId:987654,mediaType:'movie',tmdbTitle:'Fresh Movie',titleZh:'新电影'
  });
 });
 await page.waitForSelector('.movie-start-artwork[src="https://image.tmdb.org/t/p/w1280/new-movie.jpg"]');
 assert.equal(await page.evaluate(()=>backdropRequestsMade),1);
 assert.match(await page.evaluate(()=>lastBackdropRequest),/id=987654/);
 assert.match(await page.evaluate(()=>lastBackdropRequest),/title=Fresh\+Movie/);
 await page.locator('video').dispatchEvent('play');
 assert.equal(await page.locator('.movie-start-poster').count(),0);
 await page.evaluate(()=>MovieClassroom.attachDirectPoster(document.querySelector('video'),{
  tmdbId:987654,mediaType:'movie',tmdbTitle:'Fresh Movie'
 }));
 await page.waitForSelector('.movie-start-poster');
 assert.equal(await page.evaluate(()=>backdropRequestsMade),1,'Cached backdrop must not requery metadata for same TMDB ID');
 await page.locator('video').dispatchEvent('play');


 assert.equal(await page.locator('.sf-desktop-player-controls').count(),1);
 assert.equal(await page.locator('.sf-lesson-toolbar').count(),0);
 await page.locator('.movie-watch-frame').hover();await page.locator('[data-desktop-act="speed"]').click();assert.equal(await page.locator('video').evaluate(v=>v.playbackRate),1.25);
 await page.locator('[data-desktop-act="settings"]').click();assert(await page.locator('.subtitle-controls').isVisible());
 await page.locator('.subtitle-size').evaluate(input=>{input.value=32;input.dispatchEvent(new Event('input'));});
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('storyfox-subtitle-preferences')).size),32);
 assert.equal(await page.getByLabel('选择字幕轨道',{exact:true}).count(),1);
 await page.locator('.sf-desktop-player-controls .movie-source-trigger').click();
 await page.getByRole('button',{name:'第三方播放器',exact:true}).click();await page.waitForSelector('iframe',{state:'attached'});assert.equal(await page.locator('iframe').getAttribute('src'),'https://example.test/embed');
 await page.evaluate(()=>{const frame=document.querySelector('iframe');window.dispatchEvent(new MessageEvent('message',{origin:'https://untrusted.test',source:frame.contentWindow,data:{type:'PLAYER_EVENT',data:{event:'unavailable'}}}));});
 assert(!(await page.locator('#moviePlayerStatus').innerText()).includes('报告本片暂不可用'));
 await page.evaluate(()=>{const frame=document.querySelector('iframe');window.dispatchEvent(new MessageEvent('message',{origin:'https://example.test',source:frame.contentWindow,data:{type:'PLAYER_EVENT',data:{event:'unavailable'}}}));});
 assert((await page.locator('#moviePlayerStatus').innerText()).includes('报告本片暂不可用'));
 assert.equal(await page.locator('.movie-embed-actions').count(),0);
 await page.getByRole('button',{name:'播放源',exact:true}).click();
 await page.getByRole('button',{name:'备用直链',exact:true}).click();await page.waitForSelector('video');assert.equal(await page.evaluate(()=>loadedMovie),'https://example.test/backup.m3u8');assert.equal(await page.locator('iframe').count(),0);
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(()=>{document.body.classList.add('sf-mobile-app');document.documentElement.classList.add('sf-mobile-app');});
 assert.equal(await page.locator('.sf-lesson-toolbar').count(),0);
 assert.equal(await page.locator('video').evaluate(video=>video.controls),false);
 await page.locator('.movie-watch-frame').dispatchEvent('pointerdown',{pointerType:'touch'});
 assert(await page.locator('.sf-desktop-player-controls').isVisible());
 const overflow=await page.locator('.sf-desktop-player-controls').evaluate(el=>el.scrollWidth>el.clientWidth);assert.equal(overflow,false,'mobile controls must fit without horizontal overflow');
 await page.evaluate(()=>{const video=document.querySelector('video');const track=video.addTextTrack('subtitles','English','en');track.addCue(new VTTCue(0,10,'Mobile subtitle test'));video.dispatchEvent(new Event('loadedmetadata'));video.dispatchEvent(new Event('timeupdate'));});
 await page.waitForTimeout(100);
 assert.equal(await page.locator('.video-caption').innerText(),'Mobile subtitle test');
 assert(await page.locator('.video-caption').isVisible());
 for(const viewport of [{width:390,height:844},{width:844,height:390}]){
  await page.setViewportSize(viewport);
  await page.locator('.sf-full-movie-player').evaluate(el=>el.classList.add('subtitle-page-fullscreen'));
  await page.locator('.movie-watch-frame').dispatchEvent('pointerdown',{pointerType:'touch'});
  assert.equal(await page.locator('.sf-lesson-toolbar').count(),0,'full-film fullscreen must not contain a lesson toolbar');
  assert.equal(await page.locator('.sf-desktop-player-controls:visible').count(),1,'fullscreen keeps one control bar');
  await page.locator('.sf-full-movie-player').evaluate(el=>el.classList.remove('subtitle-page-fullscreen'));
 }
 // Exercise both embedded and native programme navigation, including mobile.
 await page.evaluate(()=>{
  const root=document.querySelector('#app');root.innerHTML='<div class="movie-watch-frame"><iframe title="fixture"></iframe></div>';
  const stage=root.firstElementChild;
  const rows=[{id:'ep1',season_number:1,episode_number:1},{id:'ep2',season_number:1,episode_number:2},{id:'ep3',season_number:2,episode_number:1}];
  window.episodeFixture={rows,index:1,prev:rows[0],next:rows[2]};
  MovieClassroom.attachEpisodeNavigation(stage,window.episodeFixture,{id:'ep2'});
 });
 for(const viewport of [{width:390,height:844},{width:844,height:390}]){
  await page.setViewportSize(viewport);
  const stage=await page.locator('.movie-watch-frame').boundingBox(),bar=await page.locator('.movie-episode-actions').boundingBox();
  assert(bar.y>=stage.y+stage.height,'navigation must never cover the iframe or its fullscreen controls');
  await page.getByRole('button',{name:'选集',exact:true}).click();
  const menu=await page.locator('.movie-episode-picker').boundingBox();
  assert(menu.y>=bar.y+bar.height,'episode picker expands below navigation');
  await page.getByRole('button',{name:'关闭选集'}).click();
 }
 await page.evaluate(()=>{
  const root=document.querySelector('#app');root.innerHTML='<section class="direct-video-panel sf-full-movie-player sf-tv-player"><div class="movie-watch-frame"><video></video></div></section>';
  const panel=root.firstElementChild,stage=panel.firstElementChild;
  MovieClassroom.attachEpisodeNavigation(stage,window.episodeFixture,{id:'ep2'},stage.querySelector('video'),panel);
 });
 assert.equal(await page.locator('.sf-full-movie-player + .movie-episode-navigation').count(),1);
 await page.locator('.sf-full-movie-player').evaluate(el=>el.classList.add('subtitle-page-fullscreen'));
 assert.equal(await page.locator('.movie-episode-navigation').isVisible(),false);
 await page.locator('.sf-full-movie-player').evaluate(el=>el.classList.remove('subtitle-page-fullscreen'));
 // Restore the full-film fixture for the existing aspect-ratio assertion.
 await page.evaluate(()=>MovieClassroom.renderWatch(app,'film'));
 const bounds=await page.locator('video').boundingBox();assert(Math.abs(bounds.width/bounds.height-16/9)<.02);
 const controls=await page.locator('.sf-desktop-player-controls').boundingBox(),caption=await page.locator('.video-caption').boundingBox();
 assert(controls.y>=bounds.y && controls.y+controls.height<=bounds.y+bounds.height+1,'mobile toolbar overlays video');
 assert(caption.y>=bounds.y && caption.y<bounds.y+bounds.height,'mobile captions overlay video');
 await page.locator('[data-desktop-act="settings"]').click();
 const settings=await page.locator('.subtitle-controls').boundingBox(),controlsAfter=await page.locator('.sf-desktop-player-controls').boundingBox();const currentVideo=await page.locator('video').boundingBox();assert(settings.y>=currentVideo.y && settings.y<currentVideo.y+currentVideo.height,'mobile settings overlay video');
 console.log('PASS: default full-movie HLS, third-party iframe, backup HLS switching and cleanup.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
