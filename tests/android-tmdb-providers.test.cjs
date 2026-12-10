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

test('Production Android movie policy: EmbedBandit then VidRock, 28 movie lines, only documented episode lines, DUB edition isolation',()=>{
 const context={window:{YQXMovieHandoff:{postMessage(){}}},navigator:{userAgent:'Mozilla/5.0 YQXYYAndroid/1.8.6'},URL};
 vm.runInNewContext(js,context);const app=context.window.MovieClassroom;
 const movie={id:'tmdb-movie-671',tmdbId:671,mediaType:'movie'};
 const group={dynamicCategory:'animated'};
 const sources=app.androidProductionSources(movie,group);
 assert.equal(sources.length,28);
 assert.deepEqual(Array.from(sources.slice(0,2),x=>x.id),['embedbandit','vidrock']);
 assert.equal(sources.filter(x=>x.autoHandoff).length,2);
 assert.equal(new Set(Array.from(sources,x=>x.url)).size,28);
 assert.equal(app.androidProductionSources(movie,{dynamicCategory:'animation'}),null);
 const episodes=app.androidProductionSources({id:'tmdb-tv-1399',tmdbId:1399,mediaType:'tv',directRuleMetadata:{season_number:2,episode_number:5}},{libraryCategory:'kids',dynamicTv:true});
 assert.equal(episodes.length,22);
 assert.equal(episodes[0].id,'vidrock');
 assert.equal(episodes.filter(x=>x.autoHandoff).length,1);
 assert.ok(!episodes.some(x=>x.id==='embedbandit'));
 assert.ok(episodes.every(x=>x.url.includes('1399')&&x.url.includes('2')&&x.url.includes('5')));
 assert.equal(app.androidProductionSources({id:'tmdb-tv-1399',tmdbId:1399,mediaType:'tv'},{libraryCategory:'documentary',dynamicTv:true}).length,0);
 const dub=app.androidProductionSources({...movie,originalEmbedSources:[{url:'https://flixcloud.cc/example1',label:'Reanime · DUB · HD-1 · EP1'},{url:'https://flixcloud.cc/example2',label:'Reanime · DUB · HD-2 · EP1'}]},group);
 assert.equal(dub.length,2);
 assert.ok(dub[0].label.includes('HD-2'));assert.ok(dub.every(x=>x.englishDub&&x.autoHandoff));
 assert.equal(classroom('Mozilla/5.0 Chrome/120').androidProductionSources(movie,group),null);
});

test('Movie handoff opens the real study UI with ephemeral session and retains iframe until ready',()=>{
 const native=fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/com/yqxyy/english/MovieNativeHandoff.java'),'utf8');
 const study=fs.readFileSync(path.join(__dirname,'../assets/video-study/v1-app.js'),'utf8');
 const player=fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/com/yqxyy/english/NativeStudyPlayer.kt'),'utf8');
 assert.match(js,/this\.acceptWebHandoff=\(key,url,offer,duration,position\)/);
 assert.match(js,/\/assets\/video-study\/\?embed=1&movie=1/);
 assert.match(js,/this\.movieStudyContext=/);
 assert.match(js,/this\.renderWatch\(app,id,'provider-'\+providerIndex,'embed-only'\)/);
 assert.match(native,/m\.acceptWebHandoff/);assert.doesNotMatch(native,/new Dialog|new PlayerView/);
 assert.match(player,/"load_direct" ->/);assert.match(player,/private fun loadDirect/);
 assert.match(player,/setTrackTypeDisabled\(C\.TRACK_TYPE_TEXT,true\)/);
 assert.match(study,/action:"load_direct"/);assert.match(study,/const bridgeMedia=\(\)=>mediaType==="bilibili"\|\|mediaType==="native-direct"/);
 assert.match(study,/for\(const lang of \["en","zh"\]\)/);
 assert.match(study,/sourceTracks:course\.sourceTracks/);
 assert.match(study,/media:movieContext\?\{\}/);
});

test('Children TV restores only the configured original automatic HLS source; no guessed embed TV URL',()=>{
 const context={window:{YQXMovieHandoff:{postMessage(){}},YQXStudyNative:{postMessage(){}}},navigator:{userAgent:'Mozilla/5.0 YQXYYAndroid/1.8.9'},URL};
 vm.runInNewContext(js,context);const app=context.window.MovieClassroom;
 const source={kind:'auto',url:'https://api.obj3.top/hls/tv/1399/2/5/master.m3u8'};
 const movie={mediaType:'tv',directRuleMetadata:{tmdb_id:1399,season_number:2,episode_number:5},directSources:[source]};
 assert.equal(app.kidsOriginalPrimary(movie,{libraryCategory:'kids'}),source);
 assert.equal(app.kidsOriginalPrimary(movie,{libraryCategory:'documentary'}),null);
 assert.equal(app.kidsOriginalPrimary({...movie,directSources:[{...source,url:'https://api.obj3.top/hls/tv/1399/2/6/master.m3u8'}]},{libraryCategory:'kids'}),null);
 assert.equal(app.kidsOriginalPrimary({...movie,directSources:[]},{libraryCategory:'kids'}),null);
 assert.equal(app.kidsOriginalPrimary({...movie,originalEmbedSources:[{label:'DUB'}]},{libraryCategory:'kids'}),null);
 assert.match(js,/this\.openKidsOriginalPrimary\(app,id,movie,kidsPrimary,watchMetadata,generation\)/);
 assert.match(js,/this\.renderWatch\(app,id,'provider-0','embed-only'\)/);
});
