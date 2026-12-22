const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const guard=require('../js/web-embed-guard.js');
const origin='https://site.example.test';
const source='https://player.example.test/watch/42';
function frame(){return {attrs:{},setAttribute(k,v){this.attrs[k]=v;}};}
test('both normal and strict PC modes prohibit popups, top-level navigation, forms, downloads and JS dialogs',()=>{
  for(const strict of [true,false]){
    const f=frame();assert.ok(guard.secure(f,source,origin,{strict}));
    assert.equal(f.attrs.sandbox,strict?'allow-scripts':'allow-scripts allow-same-origin');
    assert.equal(f.attrs.referrerpolicy,'no-referrer');
    assert.ok(f.attrs.allow.includes('fullscreen'));
    assert.ok(f.attrs.allow.includes("camera 'none'"));
    assert.ok(f.attrs.allow.includes("display-capture 'none'"));
  }
});
test('same origin cannot retain allow-same-origin; known ad domains and unsafe URLs rejected',()=>{
  const f=frame();guard.secure(f,origin+'/embed',origin);assert.equal(f.attrs.sandbox,'allow-scripts');
  for(const u of ['javascript:alert(1)','http://example.test/','https://user@player.example.test/','https://player.example.test:444/','https://ads.doubleclick.net/','https://POPADS.NET./'])assert.equal(guard.validUrl(u),null,u);
  assert.ok(guard.validUrl('https://doubleclick.net.example.test/watch'));
});
test('both PC player entry points use guard before assigning source; native HLS branch stays separate',()=>{
  const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
  const movies=read('js/movies.js'),hub=read('js/movie-hub.js'),html=read('index.html');
  assert.ok(movies.indexOf('guard?.secure(frame,sourceUrl')<movies.indexOf('frame.src=sourceUrl'));
  assert.ok(hub.indexOf('guard?.secure(frame,provider.url')<hub.indexOf('frame.src=provider.url'));
  assert.match(movies,/if \(desktopWeb\) \{\s*const guard=window\.SFWebEmbedGuard/);
  assert.ok(html.indexOf('js/web-embed-guard.js')<html.indexOf('js/movies.js'));
  assert.ok(html.indexOf('js/web-embed-guard.js')<html.indexOf('js/movie-hub.js'));
});

test('PC ordinary viewing uses classic player; explicit lessons retain the guarded subtitle workspace',()=>{
 const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
 const movies=read('js/movies.js'),study=read('assets/video-study/v1-app.js');
 assert.match(movies,/const pcWatch=desktopWeb&&!sharedLesson;/);
 assert.match(movies,/if\(pcWatch\)classicWeb=true;/);
 assert.match(movies,/!requestNativeHandoff&&!classicWeb&&\(desktopWeb\|\|/);
 assert.match(movies,/secureEmbed:desktopWeb\?/);
 assert.match(movies,/classicPlayback:desktopWeb&&!sharedLesson\?\(\)=>reopen\(true\)/);
 assert.ok(study.indexOf('movieContext.secureEmbed?.(biliFrame)')<study.indexOf('biliFrame.src=url.href'));
 assert.match(study,/if\(!secured\)\{biliFrame.hidden=true/);
 assert.match(study,/function desktopEmbedControls\(/);
 assert.match(study,/play.disabled=!\(embedState.play&&embedState.pause\)/);
 assert.match(study,/speed.disabled=!embedState.rateControl/);
 assert.match(movies,/!embeddedOnly&&!requestNativeHandoff&&transportChoice/);
});

test('PC movie lessons use embedded workspace, preserve reviewed pack and route, and never claim WebView handoff',()=>{const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8'),movies=read('js/movies.js'),study=read('assets/video-study/v1-app.js'),catalog=read('js/video-study-catalog.js');assert.match(movies,/browserProductionSources\(movie,group\)/);assert.match(movies,/if\(embedded&&sourceUrl&&!requestNativeHandoff&&!classicWeb/);assert.match(movies,/lessonPack:sharedLesson\?\.pack\|\|null/);assert.match(movies,/desktopWeb\?"protocol":"auto"/);assert.match(study,/if\(movieContext\.embedded\)\{install\(p,false,true\);startEmbeddedMovie\(\);render\(\);\}/);assert.match(study,/!movieContext\?\.lessonPack\)toolbar\.append/);assert.match(catalog,/retry\.textContent="重新加载"/);});

test('Web movie source button is independent of study tabs and available in classic playback',()=>{const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8'),movies=read('js/movies.js'),study=read('assets/video-study/v1-app.js'),html=read('assets/video-study/index.html'),css=read('assets/video-study/v1.css');assert.match(html,/id="webMovieSourceBar" hidden/);assert.match(html,/id="webMovieSource"[^>]*>播放源/);assert.match(study,/trigger.onclick=\(\)=>embedSourceSheet\(\)/);assert.match(study,/else if\(movieStudyMode\)\{\s*setupWebMovieSource\(\)/);assert.match(css,/#webMovieSourceBar:not\(\[hidden\]\)\{display:flex/);assert.match(movies,/sourceButton.textContent='播放源'/);assert.match(movies,/stage.after\(webBar\)/);});

test('Compatibility is explicit, external-only and keeps the permissions policy',()=>{
 const attrs={},f={setAttribute(k,v){attrs[k]=v},removeAttribute(k){delete attrs[k]}};
 guard.secure(f,source,origin);assert.ok(attrs.sandbox);
 guard.secure(f,source,origin,{compatibility:true});assert.equal(attrs.sandbox,undefined);assert.match(attrs.allow,/camera 'none'/);assert.match(attrs.allow,/microphone 'none'/);assert.equal(attrs.referrerpolicy,'no-referrer');
 guard.secure(f,origin+'/embed',origin,{compatibility:true});assert.equal(attrs.sandbox,'allow-scripts');
 assert.equal(guard.secure(f,'https://ads.doubleclick.net/',origin,{compatibility:true}),null);
 guard.secure(f,source,origin);assert.equal(attrs.sandbox,'allow-scripts allow-same-origin');
});
test('Movie compatibility is scoped to exact source URL and guard bar stays in player column',()=>{
 const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8'),m=read('js/movies.js'),css=read('assets/video-study/v1.css');
 assert.match(m,/sourceUrl===webCompatibilityUrl/);assert.match(m,/compat\?sourceUrl:''/);assert.match(m,/inside:true,compatibility:webCompatibility/);assert.match(css,/\.workspace>\.study\{grid-column:2;grid-row:1\}/);
});
