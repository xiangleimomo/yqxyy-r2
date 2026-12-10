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

test('Movie lab matches exact 40-name source roster and retains original eight native providers',()=>{
  const context={window:{YQXMovieLabSession:{postMessage(){}}},navigator:{userAgent:'Mozilla/5.0 YQXYYAndroid/1.5'},URL};
  vm.runInNewContext(js,context);
  const app=context.window.MovieClassroom;
  const sources=app.androidLabMovieSources({tmdbId:671,mediaType:'movie'});
  const roster=Array.from(fs.readFileSync(path.join(__dirname,'../source-lab/streamjuju-test.html'),'utf8').matchAll(/\{id:"([^"]+)",name:"([^"]+)",kind:"(?:embed|streamjuju)"/g),m=>[m[1],m[2]]);
  assert.equal(sources.length,40);
  assert.deepEqual(Array.from(sources,s=>[s.id,s.name]),roster);
  assert.equal(new Set(Array.from(sources,s=>s.url)).size,40);
  assert.equal(sources.filter(s=>s.aggregate).length,31);
  assert.equal(app.androidTmdbProviders().length,8);
  for(const s of sources){
    const u=new URL(s.url);
    assert.equal(u.protocol,'https:');
    assert.ok(u.pathname.includes('671'));
    if(s.aggregate)assert.equal(u.hash,'#'+s.id);
  }
  assert.equal(app.androidLabMovieSources({tmdbId:1399,mediaType:'tv'}).length,0);
  assert.equal(app.androidLabMovieSources({tmdbId:0,mediaType:'movie'}).length,0);
  assert.equal(classroom('Mozilla/5.0 YQXYYAndroid/1.5').androidLabMovieSources({tmdbId:671}).length,0);
  context.navigator.userAgent='Mozilla/5.0 Chrome/120';
  assert.equal(app.androidLabMovieSources({tmdbId:671}).length,0);
});
test('Manual lab lines stay on the selected provider instead of falling back automatically',()=>{
  assert.match(js,/if\(labSource\)\{report\(labSource.label\+' 暂未就绪/);
  assert.match(js,/if\(labSource\)\{report\(labSource.label\+' 报告播放失败/);
  assert.match(js,/this\.renderWatch\(app,id,'lab-'\+n,'embed'\)/);
});
