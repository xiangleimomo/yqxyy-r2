const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const js = fs.readFileSync(path.join(__dirname, '../js/movies.js'), 'utf8');

function classroom(agent) {
  const context = { window: {}, navigator: { userAgent: agent }, URL };
  vm.runInNewContext(js, context, {filename: 'movies.js'});
  return context.window.MovieClassroom;
}

test('APK-only English TMDB provider list has movie and episode endpoints', () => {
  const app = classroom('Mozilla/5.0 YQXYYAndroid/1.5');
  const sources = app.androidTmdbProviders();
  assert.deepEqual(Array.from(sources, x => x.name), [
    '111Movies', 'VidFast', 'VidLink', 'VidSrc', 'VidCore', 'VidRock', '2Embed', 'AutoEmbed'
  ]);
  for (const entry of sources) {
    assert.equal(entry.mode, 'embed');
    const film = app.providerSource(entry, {tmdb:671, mediaType:'movie'});
    const episode = app.providerSource(entry, {tmdb:1399, mediaType:'tv', season:2, episode:5});
    assert.ok(film && episode, entry.name + ' must support both types');
    assert.equal(new URL(film.url).protocol, 'https:');
    assert.ok(film.url.includes('671'), entry.name);
    assert.ok(episode.url.includes('1399') && episode.url.includes('2') && episode.url.includes('5'), entry.name);
    assert.ok(!film.url.includes('.m3u8'), 'Embed HTML must not be disguised as a media manifest');
  }
});
test('do not change public website TMDB provider list', () => {
  assert.equal(classroom('Mozilla/5.0 Chrome/120').androidTmdbProviders().length, 0);
});
test('direct HLS failures can continue to the embedded alternatives', () => {
  assert.match(js, /this\.renderWatch\(app,id,'provider-0','embed'\)/);
  assert.match(js, /nextEmbeddedSource\(\);/);
});

test('Android HLS first-line failures time out and continue to the next source', () => {
  assert.match(js, /if \(!desktopWeb && direct && !embedded\)/);
  assert.match(js, /}, 18000\)/);
  assert.match(js, /if \(!desktopWeb && movie\.playerMode !== 'dulo-direct'\) nextAfterDirectFailure\(\)/);
  assert.match(js, /Movie HLS fatal error:/);
});

test('Production Android movie policy: EmbedBandit then VidRock, ordered native, WebView and protocol lines; DUB edition isolation',()=>{
 const context={window:{YQXMovieHandoff:{postMessage(){}}},navigator:{userAgent:'Mozilla/5.0 YQXYYAndroid/1.8.6'},URL};
 vm.runInNewContext(js,context);const app=context.window.MovieClassroom;
 const movie={id:'tmdb-movie-671',tmdbId:671,mediaType:'movie'};
 const group={dynamicCategory:'animated'};
 const sources=app.androidProductionSources(movie,group);
 assert.equal(sources.length,18);
 assert.deepEqual(Array.from(sources,x=>x.playbackMode),["native","native",...Array(8).fill("webview"),...Array(8).fill("protocol")]);
 assert.deepEqual(Array.from(sources,x=>x.number),[26,9,26,9,2,3,10,14,15,30,2,3,4,12,15,16,22,37]);
 assert.deepEqual(Array.from(sources.slice(0,2),x=>x.id),['embedbandit','vidrock']);
 assert.equal(sources.filter(x=>x.autoHandoff).length,2);
 assert.equal(new Set(Array.from(sources,x=>x.url)).size,13);
 assert.equal(new Set(Array.from(sources,x=>x.id)).size,18);
 assert.equal(app.androidProductionSources(movie,{dynamicCategory:'animation'}),null);
 const episodes=app.androidProductionSources({id:'tmdb-tv-1399',tmdbId:1399,mediaType:'tv',directRuleMetadata:{season_number:2,episode_number:5}},{libraryCategory:'kids',dynamicTv:true});
 assert.equal(episodes.length,16);
 assert.deepEqual(Array.from(episodes.slice(0,2),x=>x.id),['embedbandit','vidrock']);
 assert.equal(episodes.filter(x=>x.autoHandoff).length,2);
 const epURL=new URL(episodes[0].url);
 assert.equal(epURL.pathname,'/embed/tv');
 assert.equal(epURL.searchParams.get('tmdb'),'1399');
 assert.equal(epURL.searchParams.get('season'),'2');
 assert.equal(epURL.searchParams.get('episode'),'5');
 for(const category of ['animated','kids','documentary']){
   const row={id:'tmdb-tv-1399',tmdbId:1399,mediaType:'tv',directRuleMetadata:{season_number:2,episode_number:5},directSources:[{kind:'auto',url:'https://example.invalid/legacy.m3u8'}]};
   const lines=app.androidProductionSources(row,{libraryCategory:category,dynamicTv:true});
   assert.deepEqual(Array.from(lines,x=>x.id),Array.from(episodes,x=>x.id));
   assert.equal(lines[0].url,episodes[0].url);
   assert.ok(!lines.some(x=>x.url.includes('example.invalid')));
 }
 assert.doesNotMatch(js,/kidsOriginalPrimary|openKidsOriginalPrimary/);
 assert.ok(episodes.every(x=>x.url.includes('1399')&&x.url.includes('2')&&x.url.includes('5')));
 assert.equal(app.androidProductionSources({id:'tmdb-tv-1399',tmdbId:1399,mediaType:'tv'},{libraryCategory:'documentary',dynamicTv:true}).length,0);
 const dub=app.androidProductionSources({...movie,originalEmbedSources:[{url:'https://flixcloud.cc/example1',label:'Reanime · DUB · HD-1 · EP1'},{url:'https://flixcloud.cc/example2',label:'Reanime · DUB · HD-2 · EP1'}]},group);
 assert.equal(dub.length,2);
 assert.ok(dub[0].label.includes('HD-2'));assert.ok(dub.every(x=>x.englishDub&&!x.autoHandoff&&x.playbackMode==="webview"));
 assert.equal(classroom('Mozilla/5.0 Chrome/120').androidProductionSources(movie,group),null);
});

test('Movie handoff opens the real study UI with ephemeral session and retains iframe until ready',()=>{
 const native=fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/com/yqxyy/english/MovieNativeHandoff.java'),'utf8');
 const study=fs.readFileSync(path.join(__dirname,'../assets/video-study/v1-app.js'),'utf8');
 const player=fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/com/yqxyy/english/NativeStudyPlayer.kt'),'utf8');
 assert.match(js,/this\.acceptWebHandoff=\(key,url,offer,duration,position\)/);
 assert.match(js,/\/assets\/video-study\/\?embed=1&movie=1/);
 assert.match(js,/this\.movieStudyContext=/);
 // Initial handoff failure falls back to embed-only; a reused episode may retry native playback.
 assert.match(js,/const retryNative=!!this\.movieStudyContext\?\.reusedEpisode;/);
 assert.match(js,/this\.renderWatch\(app,id,'provider-'\+\(retryNative\?providerIndex:fallbackProviderIndex\),retryNative\?'native-handoff':'embed-only'\)/);
 assert.match(native,/m\.acceptWebHandoff/);assert.doesNotMatch(native,/new Dialog|new PlayerView/);
 assert.match(player,/"load_direct" ->/);assert.match(player,/private fun loadDirect/);
 assert.match(player,/setTrackTypeDisabled\(C\.TRACK_TYPE_TEXT,true\)/);
 assert.match(study,/action:"load_direct"/);assert.match(study,/const bridgeMedia=\(\)=>mediaType==="bilibili"\|\|mediaType==="native-direct"/);
 assert.match(study,/for\(const lang of \["en","zh"\]\)/);
 assert.match(study,/sourceTracks:course\.sourceTracks/);
 assert.match(study,/media:movieContext\?\{\}/);
});

test('09 transfers verified player once, while 26 retains the existing handoff path',()=>{
 const native=fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/com/yqxyy/english/MovieNativeHandoff.java'),'utf8');
 const study=fs.readFileSync(path.join(__dirname,'../assets/video-study/v1-app.js'),'utf8');
 const player=fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/com/yqxyy/english/NativeStudyPlayer.kt'),'utf8');
 const policy=fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/com/yqxyy/english/MovieLabPolicy.java'),'utf8');
 assert.match(native,/session\.endsWith\("\|vidrock\.net"\)/);
 assert.match(native,/if\(reusePrepared\(\)\)\{preparedPlayer=p;preparedUrl=raw;\}else p\.release\(\)/);
 assert.match(native,/preparedPlayer=null;preparedUrl=null;\s*diagnostic\("attached","REUSED_PLAYER"\)/);
 assert.match(native,/offered=false;activeOffer=0;releasePrepared\(\)/);
 assert.match(policy,/activeOffer>0&&activeOffer==requestedOffer/);
 assert.match(policy,/preparedUrl\.equals\(requestedUrl\)/);
 assert.match(js,/preparedOffer:reuse09\?offer:null/);
 assert.match(study,/if\(movieContext\)movieContext\.preparedOffer=null/);
 assert.match(player,/val p=prepared\?:ExoPlayer\.Builder/);
 assert.match(player,/if\(prepared!=null\)\{[\s\S]*?directListener\.onPlaybackStateChanged\(p\.playbackState\)\s*\}else\{/);
 assert.match(native,/if\(!eligible\(p\)\)/);
 assert.match(native,/diagnostic\("failed",lastFailure\)/);
});

test('third-party bridge accepts only selected frame/origin and advertised controls',()=>{
 const {create}=require('../assets/video-study/embed-player.js');
 const sent=[],listeners=new Map(),frame={contentWindow:{postMessage:(m,o)=>sent.push([JSON.parse(m),o])}},other={};
 const host={addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name)};
 let state;const bridge=create(frame,'https://player.example.test/movie/123',x=>state=x,host);
 const receive=(source,origin,data)=>listeners.get('message')({source,origin,data});
 const origin='https://player.example.test',event={type:'PLAYER_EVENT',data:{event:'timeupdate',currentTime:12,duration:100}};
 receive(other,origin,event);assert.equal(bridge.snapshot().clock,false);
 receive(frame.contentWindow,'https://evil.example.test',event);assert.equal(bridge.snapshot().clock,false);
 receive(frame.contentWindow,origin,event);assert.equal(state.position,12);assert.equal(state.clock,true);assert.equal(bridge.command('seek',30),false);
 receive(frame.contentWindow,origin,{context:'player.js',event:'ready',value:{methods:['play','pause','setCurrentTime','addEventListener'],events:['timeupdate']}});
 assert.equal(bridge.command('seek',30),true);assert.equal(sent.at(-1)[0].method,'setCurrentTime');assert.equal(sent.at(-1)[1],origin);
 bridge.dispose();assert.equal(listeners.has('message'),false);
});

test('VidRift uses documented commands and rejects a different title',()=>{
 const {create}=require('../assets/video-study/embed-player.js'),sent=[],listeners=new Map();
 const frame={contentWindow:{postMessage:(m,o)=>sent.push([m,o])}};
 const host={addEventListener:(n,fn)=>listeners.set(n,fn),removeEventListener:n=>listeners.delete(n)};
 let state;const origin='https://embed.vidrift.net',b=create(frame,origin+'/embed/movie/10191',s=>state=s,host);
 const receive=m=>listeners.get('message')({source:frame.contentWindow,origin,data:m});
 b.probe();assert.equal(sent.at(-1)[0].type,'vidrift:get-state');
 receive({type:'vidrift:state',tmdbId:10191,mediaType:'movie',currentTime:23,duration:6000,paused:false,speed:1});
 assert.equal(state.position,23);assert.equal(state.seek,true);
 assert.equal(b.command('seek',42),true);assert.deepEqual(sent.at(-1)[0],{type:'vidrift:resume',currentTime:42});
 receive({type:'vidrift:progress',tmdbId:10191,mediaType:'movie',currentTime:24,duration:6000});assert.equal(b.snapshot().seekPending,true);
 receive({type:'vidrift:state',tmdbId:10191,mediaType:'movie',currentTime:42,duration:6000,paused:false});assert.equal(b.snapshot().seekPending,false);
 b.command('pause');assert.equal(sent.at(-1)[0].type,'vidrift:pause');
 b.command('setRate',1.25);assert.deepEqual(sent.at(-1)[0],{type:'vidrift:set',speed:1.25});
 receive({type:'vidrift:state',tmdbId:999,mediaType:'movie',currentTime:5,duration:100});assert.equal(state.clock,false);assert.equal(state.seek,false);b.dispose();
});
test('FlixCloud probes read-only time and does not invent control support',()=>{
 const {create}=require('../assets/video-study/embed-player.js'),sent=[],listeners=new Map();
 const frame={contentWindow:{postMessage:(m,o)=>sent.push([m,o])}},host={addEventListener:(n,fn)=>listeners.set(n,fn),removeEventListener:n=>listeners.delete(n)};
 let state;const origin='https://flixcloud.cc',b=create(frame,origin+'/e/example',s=>state=s,host);
 b.probe();assert.deepEqual(sent.at(-1),[{command:'getTime'},origin]);
 listeners.get('message')({source:frame.contentWindow,origin,data:{type:'time',currentTime:18,duration:120}});
 assert.equal(state.clock,true);assert.equal(state.position,18);assert.equal(b.command('seek',50),false);b.dispose();
});

test('VidRift ignores identity-free UI events, recovers from stale mismatch and keeps pause available',()=>{
 const {create}=require('../assets/video-study/embed-player.js'),sent=[],listeners=new Map(),frame={contentWindow:{postMessage:m=>sent.push(m)}},host={addEventListener:(n,fn)=>listeners.set(n,fn),removeEventListener:n=>listeners.delete(n)};
 const origin='https://embed.vidrift.net',b=create(frame,origin+'/embed/movie/14836',()=>{},host),receive=data=>listeners.get('message')({source:frame.contentWindow,origin,data});
 receive({type:'vidrift:progress',tmdbId:14836,mediaType:'movie',currentTime:45,duration:6024});assert.equal(b.snapshot().play,true);
 receive({type:'vidrift:ui-hidden'});assert.equal(b.snapshot().play,true);
 receive({type:'vidrift:state',tmdbId:999,mediaType:'movie',currentTime:2});assert.equal(b.snapshot().play,false);
 receive({type:'vidrift:state',tmdbId:14836,mediaType:'movie',currentTime:46,paused:true});assert.equal(b.snapshot().play,true);assert.equal(b.snapshot().error,'');
 assert.equal(b.command('play'),true);assert.equal(sent.at(-1).type,'vidrift:play');b.dispose();
});
test('VidSrc.sh uses documented event fields and commands only after verified title',()=>{
 const {create}=require('../assets/video-study/embed-player.js'),sent=[],listeners=new Map(),frame={contentWindow:{postMessage:m=>sent.push(m)}},host={addEventListener:(n,fn)=>listeners.set(n,fn),removeEventListener:n=>listeners.delete(n)};
 const origin='https://vidsrc.sh',b=create(frame,origin+'/embed/movie/14836',()=>{},host),receive=data=>listeners.get('message')({source:frame.contentWindow,origin,data});
 assert.equal(b.command('play'),false);
 receive({type:'PLAYER_EVENT',data:{player_info:{tmdb:14836,mediaType:'movie'},player_status:'playing',player_progress:12,player_duration:6024}});
 assert.equal(b.snapshot().position,12);assert.equal(b.snapshot().play,true);
 b.command('pause');assert.deepEqual(sent.at(-1),{player:true,action:'pause'});
 b.command('seek',33);assert.deepEqual(sent.at(-1),{player:true,action:'seek33'});
 b.dispose();
});
test('VidLink uses documented progress events without inventing commands',()=>{
 const {create}=require('../assets/video-study/embed-player.js'),listeners=new Map(),frame={contentWindow:{postMessage(){throw Error('unexpected command')}}},host={addEventListener:(n,fn)=>listeners.set(n,fn),removeEventListener:n=>listeners.delete(n)};
 const origin='https://vidlink.pro',b=create(frame,origin+'/movie/14836',()=>{},host);
 listeners.get('message')({source:frame.contentWindow,origin,data:{type:'PLAYER_EVENT',data:{event:'timeupdate',currentTime:12,duration:6024,mtmdbId:14836,mediaType:'movie'}}});
 assert.equal(b.snapshot().provider,'VidLink');assert.equal(b.snapshot().position,12);assert.equal(b.command('seek',30),false);b.dispose();
});

test('VidBolt uses flat events and documented controls only after ready and real time',()=>{
 const {create}=require('../assets/video-study/embed-player.js'),sent=[],listeners=new Map(),frame={contentWindow:{postMessage:(m,o)=>sent.push([m,o])}},host={addEventListener:(n,fn)=>listeners.set(n,fn),removeEventListener:n=>listeners.delete(n)};
 const origin='https://vidbolt.xyz',b=create(frame,origin+'/movie/14836',()=>{},host),receive=data=>listeners.get('message')({source:frame.contentWindow,origin,data});
 assert.equal(b.command('play'),false);receive({type:'ready'});assert.equal(b.command('play'),false);receive({type:'durationchange',duration:6024});receive({type:'play'});receive({type:'timeupdate',time:12});
 assert.equal(b.snapshot().play,true);assert.equal(b.snapshot().position,12);b.command('pause');assert.deepEqual(sent.at(-1),[{type:'pause'},origin]);b.command('seek',33);assert.deepEqual(sent.at(-1)[0],{type:'seek',time:33});assert.equal(b.command('setRate',2),false);b.dispose();
});
test('MappleTV, AutoEmbed and VidAPI provide read-only playback clocks',()=>{
 const {create}=require('../assets/video-study/embed-player.js');
 for(const [origin,path,structured] of [['https://mapple.fun','/watch/tv/123-2-3',false],['https://autoembed.me','/tv/tmdb/123-2-3',true],['https://vaplayer.ru','/embed/tv/123/2/3',true]]){
  const listeners=new Map(),frame={contentWindow:{postMessage(){throw Error('unexpected command')}}},host={addEventListener:(n,fn)=>listeners.set(n,fn),removeEventListener:n=>listeners.delete(n)};
  const b=create(frame,origin+path,()=>{},host),receive=data=>listeners.get('message')({source:frame.contentWindow,origin,data});
  const event=(episode)=>({type:'PLAYER_EVENT',data:structured?{player_info:{tmdb:123,mediaType:'tv',season:2,episode},player_status:'playing',player_progress:12,player_duration:100}:{tmdbId:123,mediaType:'tv',season:2,episode,event:'play',currentTime:12,duration:100}});
  receive(event(3));assert.equal(b.snapshot().position,12);assert.equal(b.snapshot().clock,true);assert.equal(b.command('seek',30),false);
  receive(event(4));assert.equal(b.snapshot().clock,false);receive(event(3));assert.equal(b.snapshot().clock,true);b.dispose();
 }
});
test('VidFast experimental controls require identified progress',()=>{
 const {create}=require('../assets/video-study/embed-player.js'),sent=[],listeners=new Map(),frame={contentWindow:{postMessage:(m,o)=>sent.push([m,o])}},host={addEventListener:(n,fn)=>listeners.set(n,fn),removeEventListener:n=>listeners.delete(n)};
 const origin='https://vidfast.vc',b=create(frame,origin+'/movie/14836',()=>{},host),receive=data=>listeners.get('message')({source:frame.contentWindow,origin,data});
 receive({type:'PLAYER_EVENT',data:{event:'timeupdate',currentTime:12,duration:6024}});assert.equal(b.command('play'),false);
 receive({type:'PLAYER_EVENT',data:{event:'play',tmdbId:14836,mediaType:'movie',currentTime:12,duration:6024}});
 assert.equal(b.command('seek',33),true);assert.deepEqual(sent.at(-1),[{command:'seek',time:33},origin]);b.dispose();
});

test('FlixCloud native bridge enables only verified active session and retains public fallback',()=>{
 const {create}=require('../assets/video-study/embed-player.js'),sent=[],listeners=new Map(),frame={contentWindow:{postMessage:(m,o)=>sent.push([m,o])}},host={navigator:{userAgent:'YQXYYAndroid/1.8.30'},crypto:{getRandomValues:b=>b.fill(7)},addEventListener:(n,fn)=>listeners.set(n,fn),removeEventListener:n=>listeners.delete(n)};
 const origin='https://flixcloud.cc',b=create(frame,origin+'/e/example',()=>{},host),receive=(data,o=origin,source=frame.contentWindow)=>listeners.get('message')({source,origin:o,data});
 b.probe();const session=sent.find(([m])=>m.type==='YQX_FLIX_CONTROL_V1')[0].session;
 const state={type:'YQX_FLIX_STATE_V1',session,available:true,currentTime:18,duration:6024,paused:false,rate:1,seekable:true};
 receive(state,'https://invalid.example');receive({...state,session:'bad'});receive(state,origin,{});assert.equal(b.snapshot().nativeBridge,false);
 receive(state);assert.equal(b.snapshot().nativeBridge,true);assert.equal(b.snapshot().position,18);
 assert.equal(b.command('pause'),true);assert.equal(sent.at(-1)[0].command,'pause');
 assert.equal(b.command('seek',33),true);assert.equal(sent.at(-1)[0].value,33);
 receive({...state,available:false});assert.equal(b.snapshot().nativeBridge,false);assert.equal(b.command('seek',33),false);
 receive({type:'time',currentTime:20,duration:6024});assert.equal(b.snapshot().position,20);b.dispose();
});
test('FlixCloud page bridge requires direct trusted parent, user-started video and seekable range',()=>{
 const {install}=require('../assets/video-study/flixcloud-control.js'),sent=[],listeners=new Map(),docListeners=new Map();
 let plays=0,pauses=0,rate=1,t=0,paused=true;
 const video={tagName:'VIDEO',isConnected:true,duration:100,readyState:4,mediaKeys:null,get currentTime(){return t},set currentTime(v){t=v},get paused(){return paused},get playbackRate(){return rate},set playbackRate(v){rate=v},ended:false,seekable:{length:1,start:()=>0,end:()=>90},getBoundingClientRect:()=>({width:640,height:360}),play(){plays++;paused=false;return Promise.resolve()},pause(){pauses++;paused=true}};
 let videos=[video];
 const parent={postMessage:(m,o)=>sent.push([m,o])},origin='https://yqxxyy.netlify.app',win={parent,location:{origin:'https://flixcloud.cc',pathname:'/e/example'},document:{addEventListener:(n,f)=>docListeners.set(n,f),removeEventListener:n=>docListeners.delete(n),querySelectorAll:()=>videos},getComputedStyle:()=>({display:'block',visibility:'visible'}),addEventListener:(n,f)=>listeners.set(n,f),removeEventListener:n=>listeners.delete(n),setInterval:()=>1,clearInterval(){}};
 install(win,origin);const session='a'.repeat(32),send=(command,value,o=origin,source=parent)=>listeners.get('message')({source,origin:o,data:{type:'YQX_FLIX_CONTROL_V1',session,command,value}});
 send('attach',null,'https://evil.example');send('attach',null,origin,{});assert.equal(sent.length,0);
 send('attach');assert.equal(sent.at(-1)[0].available,false);send('play');assert.equal(plays,0);
 paused=false;t=10;docListeners.get('playing')({target:video});send('state');assert.equal(sent.at(-1)[0].available,true);
 send('pause');assert.equal(pauses,1);send('seek',44);assert.equal(t,44);send('seek',95);assert.equal(t,44);send('setRate',1.5);assert.equal(rate,1.5);
 videos=[video,{...video}];send('pause');assert.equal(pauses,1);assert.equal(sent.at(-1)[0].available,false);
 send('detach');assert.equal(sent.at(-1)[1],origin);
});

test('Universal policy exact configured origins and paths',()=>{
 const policy=require('../assets/video-study/embed-control-policy.js'),origins=policy.origins();
 assert.equal(origins.length,29);assert.equal(new Set(origins).size,29);
 const java=fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/com/yqxyy/english/FlixCloudControl.java'),'utf8');
 for(const o of origins)assert.ok(java.includes('"'+o+'"'));
 assert.equal(policy.match('https://flixcloud.cc','/e/example'),'FlixCloud');
 assert.equal(policy.match('https://vidsrc.mov','/embed/movie/14836'),'VidSrc.mov');
 assert.equal(policy.match('https://vidsrc.mov','/login'),'');
 assert.equal(policy.match('https://vidsrc.mov.evil.example','/embed/movie/14836'),'');
});
test('Universal native control validates source route and session, with confirmed seek',()=>{
 const {create}=require('../assets/video-study/embed-player.js'),sent=[],listeners=new Map(),frame={contentWindow:{postMessage:(m,o)=>sent.push([m,o])}},host={navigator:{userAgent:'YQXYYAndroid/1.8.31'},crypto:{getRandomValues:b=>b.fill(6)},addEventListener:(n,fn)=>listeners.set(n,fn),removeEventListener:n=>listeners.delete(n)};
 const origin='https://vidsrc.mov',route='/embed/movie/14836',b=create(frame,origin+route,()=>{},host),receive=(data,o=origin)=>listeners.get('message')({source:frame.contentWindow,origin:o,data});
 b.probe();const request=sent.at(-1)[0];assert.equal(request.type,'YQX_EMBED_CONTROL_V1');assert.equal(request.route,route);
 const state={type:'YQX_EMBED_STATE_V1',route,session:request.session,available:true,currentTime:18,duration:6024,paused:false,rate:1,seekable:true};
 receive({...state,route:'/embed/movie/999'});receive(state,'https://unknown.example');assert.equal(b.snapshot().nativeBridge,false);
 receive(state);assert.equal(b.snapshot().nativeBridge,true);assert.equal(b.command('pause'),true);
 assert.equal(b.command('seek',33),true);assert.equal(b.snapshot().seekPending,true);
 receive({...state,currentTime:18,paused:true});assert.equal(b.snapshot().seekPending,true);
 receive({...state,currentTime:33,paused:true});assert.equal(b.snapshot().seekPending,false);
 receive({...state,available:false});assert.equal(b.snapshot().nativeBridge,false);assert.equal(b.command('seek',33),false);b.dispose();
});
test('Universal bridge preserves established provider protocol',()=>{
 const {create}=require('../assets/video-study/embed-player.js'),sent=[],listeners=new Map(),frame={contentWindow:{postMessage:(m,o)=>sent.push([m,o])}},host={navigator:{userAgent:'YQXYYAndroid/1.8.31'},crypto:{getRandomValues:b=>b.fill(6)},addEventListener:(n,fn)=>listeners.set(n,fn),removeEventListener:n=>listeners.delete(n)};
 const origin='https://embed.vidrift.net',route='/embed/movie/14836',b=create(frame,origin+route,()=>{},host),receive=data=>listeners.get('message')({source:frame.contentWindow,origin,data});
 b.probe();const request=sent.find(([m])=>m.type==='YQX_EMBED_CONTROL_V1')[0];
 receive({type:'vidrift:state',tmdbId:14836,mediaType:'movie',currentTime:23,duration:6024,paused:false,speed:1});
 receive({type:'YQX_EMBED_STATE_V1',route,session:request.session,available:true,currentTime:18,duration:6024,paused:false,rate:1,seekable:true});
 assert.equal(b.snapshot().nativeBridge,false);assert.equal(b.snapshot().position,23);assert.equal(sent.at(-1)[0].command,'detach');
 b.command('pause');assert.equal(sent.at(-1)[0].type,'vidrift:pause');b.dispose();
});
test('General page bridge refuses encrypted video, changed route and unknown origin',()=>{
 const {install}=require('../assets/video-study/flixcloud-control.js'),sent=[],listeners=new Map(),docListeners=new Map();
 const video={tagName:'VIDEO',isConnected:true,duration:100,readyState:4,mediaKeys:null,currentTime:10,paused:false,playbackRate:1,ended:false,seekable:{length:1,start:()=>0,end:()=>90},getBoundingClientRect:()=>({width:640,height:360}),pause(){this.paused=true}};
 const origin='https://yqxxyy.netlify.app',parent={postMessage:(m,o)=>sent.push([m,o])},route='/embed/movie/14836';
 const win={parent,location:{origin:'https://vidsrc.mov',pathname:route,search:''},document:{addEventListener:(n,f)=>docListeners.set(n,f),removeEventListener:n=>docListeners.delete(n),querySelectorAll:()=>[video]},getComputedStyle:()=>({display:'block',visibility:'visible'}),addEventListener:(n,f)=>listeners.set(n,f),removeEventListener:n=>listeners.delete(n),setInterval:()=>1,clearInterval(){}};
 install(win,origin);const session='a'.repeat(32),send=(command,r=route)=>listeners.get('message')({source:parent,origin,data:{type:'YQX_EMBED_CONTROL_V1',session,route:r,command}});
 send('attach','/embed/movie/999');assert.equal(sent.length,0);send('attach');assert.equal(sent.at(-1)[0].available,true);
 docListeners.get('encrypted')({target:video});send('pause');assert.equal(video.paused,false);assert.equal(sent.at(-1)[0].available,false);
 win.location.pathname='/embed/movie/999';send('pause');assert.equal(video.paused,false);
 install({...win,location:{origin:'https://vidsrc.mov.evil.example',pathname:route},addEventListener(){throw Error('unknown origin must not attach')}},origin);
});

test('Explicit WebView and dedicated protocol modes remain separate',()=>{
 const {create}=require('../assets/video-study/embed-player.js');
 const origin='https://embed.vidrift.net',route='/embed/movie/14836';
 for(const mode of ['webview','protocol']){
  const sent=[],listeners=new Map(),frame={contentWindow:{postMessage:(m,o)=>sent.push([m,o])}},host={navigator:{userAgent:'YQXYYAndroid/1.8.31'},crypto:{getRandomValues:b=>b.fill(6)},addEventListener:(n,fn)=>listeners.set(n,fn),removeEventListener:n=>listeners.delete(n)};
  const b=create(frame,origin+route,()=>{},host,{playbackMode:mode}),receive=data=>listeners.get('message')({source:frame.contentWindow,origin,data});
  b.probe();
  const state={type:'vidrift:state',tmdbId:14836,mediaType:'movie',currentTime:23,duration:6024,paused:false,speed:1};
  receive(state);
  if(mode==='webview'){
   assert.equal(b.snapshot().clock,false);
   const request=sent.find(([m])=>m.type==='YQX_EMBED_CONTROL_V1')[0];
   receive({type:'YQX_EMBED_STATE_V1',route,session:request.session,available:true,currentTime:18,duration:6024,paused:false,rate:1,seekable:true});
   assert.equal(b.snapshot().nativeBridge,true);assert.equal(b.command('pause'),true);assert.equal(sent.at(-1)[0].type,'YQX_EMBED_CONTROL_V1');
  }else{
   assert.equal(sent.some(([m])=>m.type==='YQX_EMBED_CONTROL_V1'),false);
   assert.equal(b.snapshot().nativeBridge,false);assert.equal(b.snapshot().position,23);assert.equal(b.command('pause'),true);assert.equal(sent.at(-1)[0].type,'vidrift:pause');
  }
  b.dispose();
 }
});

test('Formal film study source selector uses three exclusive mode tabs, DUB stays flat and diagnostics stay in settings',()=>{
 const study=fs.readFileSync(path.join(__dirname,'../assets/video-study/v1-app.js'),'utf8');
 assert.match(study,/\["native","原生播放"\],\["webview","通用交互"\],\["protocol","专用接口"\]/);
 assert.match(study,/sources\.filter\(x=>x\.mode===activeMode\)/);
 assert.match(study,/sources\.find\(x=>x\.selected\)\?\.mode/);
 assert.match(js,/mode:s\.englishDub\?"dub":s\.playbackMode/);
 assert.match(js,/localStorage\.setItem\(browserCurated\?"yqx-web-movie-playback-mode":"yqx-movie-playback-mode",JSON\.stringify\(\{mode:chosen\.playbackMode,number:chosen\.number\}\)\)/);
 assert.doesNotMatch(study,/embed-source-trigger|nativeMovieSource|embed-link-status/);
 assert.match(study,/mobileSheetRow\("播放源",movieContext\.sources\.find/);
 assert.match(study,/function subtitleDiagnosticsSheet\(\).*embedStatusText\(\)/);
});

test('Browser keeps all 18 App rows, even when the old catalogue contains only AutoEmbed; native and WebView capabilities are not misrepresented',()=>{
 const app=classroom('Mozilla/5.0 Chrome/120');
 const movie={id:'tmdb-movie-671',tmdbId:671,mediaType:'movie',embeddedSources:[{url:'https://autoembed.me/movie/tmdb/671'}]};
 const group={dynamicCategory:'animated'},shared=app.androidProductionSources(movie,group,true),rows=app.browserProductionSources(movie,group);
 assert.equal(rows.length,18);
 assert.deepEqual(Array.from(rows,x=>x.number),[26,9,26,9,2,3,10,14,15,30,2,3,4,12,15,16,22,37]);
 assert.deepEqual(Array.from(rows,x=>x.playbackMode),Array.from(shared,x=>x.playbackMode));
 assert.deepEqual(Array.from(rows,x=>x.url),Array.from(shared,x=>x.url));
 assert.equal(new Set(Array.from(rows,x=>x.id)).size,18);
 assert.ok(rows.every(x=>!x.autoHandoff));
 assert.deepEqual(Array.from(rows.filter(x=>x.webUnavailable),x=>x.number),[26,9]);
 assert.ok(rows.filter(x=>x.playbackMode==='webview').every(x=>x.webHint.includes('待适配')));
 const dub=app.browserProductionSources({...movie,originalEmbedSources:[{label:'DUB HD-1',url:'https://example.test/dub1'},{label:'DUB HD-2',url:'https://example.test/dub2'}]},group);
 assert.equal(dub.length,2);assert.ok(dub.every(x=>x.englishDub&&!x.autoHandoff&&!x.webUnavailable));
 assert.equal(dub[0].label,'DUB HD-2');
});

test('Ordinary Android uses flat embed rows; only a matching formal lesson activates study modes',()=>{
 const app=classroom('YQXYYAndroid/1.8.32');
 const movie={id:'tmdb-movie-671',tmdbId:671,mediaType:'movie',directSources:[{url:'https://example.test/direct.mp4'}]},group={dynamicCategory:'animated'};
 const ordinary=app.androidOrdinarySources(movie,group);
 assert.equal(ordinary.length,13);
 assert.deepEqual(Array.from(ordinary.slice(0,2),s=>s.label.slice(0,2)),['26','09']);
 assert.ok(ordinary.every(s=>s.embedded&&!s.autoHandoff&&!s.playbackMode));
 assert.equal(new Set(ordinary.map(s=>s.url)).size,13);
 const dub=app.androidOrdinarySources({...movie,originalEmbedSources:[{label:'DUB HD-1',url:'https://example.test/dub1'},{label:'DUB HD-2',url:'https://example.test/dub2'}]},group);
 assert.equal(dub.length,2);assert.equal(dub[0].label,'DUB HD-2');assert.ok(dub.every(s=>s.englishDub&&!s.autoHandoff));
 assert.equal(app.activeMovieLesson(movie.id,movie.id,'#/movie/'+movie.id),null);
 const route='#/movie/'+movie.id+'/vs-film-tmdb671-ep01',lesson={id:movie.id,route,pack:{course:{id:'vs-film-tmdb671-ep01'}}};
 app.movieLesson=lesson;
 assert.equal(app.activeMovieLesson(movie.id,movie.id,route),lesson);
 assert.equal(app.activeMovieLesson(movie.id,movie.id,'#/movie/'+movie.id),null);
 assert.equal(app.activeMovieLesson('another','another',route),null);
 assert.match(js,/const productionSources=androidApp&&sharedLesson\?this.androidProductionSources/);
 assert.match(js,/if\(ordinaryAndroid\)\{[\s\S]*?requestNativeHandoff=false;embeddedOnly=true/);
 assert.match(js,/desktopWeb\|\|androidApp&&!!sharedLesson/);
 assert.match(js,/handoffSource=production&&sharedLesson&&!embeddedOnly/);
 assert.match(js,/directSources=production\|\|browserDub\|\|ordinaryAndroid\?\[\]/);
});
