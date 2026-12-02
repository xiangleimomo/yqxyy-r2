const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{
  const context=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36'});
  const p=await context.newPage();await p.route('https://test.local/**',r=>r.fulfill({contentType:'text/html',body:'<section class="direct-video-panel sf-movie-lesson-player"><div class="stage"><video></video></div></section>'}));await p.goto('https://test.local/');
  await p.addScriptTag({content:fs.readFileSync('js/desktop-player.js','utf8')});
  await p.evaluate(()=>{const v=document.querySelector('video');v.dataset.castUrl='https://media.test/movie.m3u8';v.canPlayType=()=> 'probably';window.destroyed=0;v._hls={destroy(){destroyed++}};SFDesktopPlayer.attach({stage:document.querySelector('.stage'),player:v,showControls(){},hideControlsLater(){},lesson:{}})});
  assert.equal(await p.locator('video').evaluate(v=>v.controls),false);
  await p.getByRole('button',{name:'浏览器播放器 / 投屏',exact:true}).click();
  assert.equal(await p.locator('video').getAttribute('src'),'https://media.test/movie.m3u8');
  assert.equal(await p.evaluate(()=>destroyed),1);
  await p.locator('video').dispatchEvent('pause');assert.equal(await p.locator('video').evaluate(v=>v.controls),true,'pause must not hide browser cast controls');
  assert.equal(await p.locator('.sf-browser-native-mode').count(),1);
  await context.close();
  const desktop=await b.newPage();await desktop.route('https://test.local/**',r=>r.fulfill({contentType:'text/html',body:'<section class="direct-video-panel"><div class="stage"><video></video></div></section>'}));await desktop.goto('https://test.local/');await desktop.addScriptTag({content:fs.readFileSync('js/desktop-player.js','utf8')});
  await desktop.evaluate(()=>SFDesktopPlayer.attach({stage:document.querySelector('.stage'),player:document.querySelector('video'),showControls(){},hideControlsLater(){},lesson:{}}));
  assert.equal(await desktop.locator('.sf-browser-playback-trigger').count(),0);
  console.log('PASS: mobile browser native HLS handoff, HLS.js cleanup and pause persistence; desktop controls unchanged.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
