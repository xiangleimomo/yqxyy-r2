const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");
const app = read("assets/video-study/v1-app.js");
const html = read("assets/video-study/index.html");
const bridge = read("extensions/bili-subtitle-bridge/bridge.js");
const frame = read("extensions/bili-subtitle-bridge/bili-frame.js");
const manifest = JSON.parse(read("extensions/bili-subtitle-bridge/manifest.json"));
const localDev = read("scripts/local-dev.cjs");

test("Video Study app script parses", () => {
  assert.doesNotThrow(() => new Function(app));
});

test("all statically referenced app element IDs exist exactly once", () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  const refs = [...new Set([...app.matchAll(/\$\("([^"]+)"\)/g)].map(m => m[1]))];
  assert.equal(new Set(ids).size, ids.length, "duplicate HTML id");
  assert.deepEqual(refs.filter(id => !ids.includes(id)), []);
});

test("media core is loaded once and before the app", () => {
  const core = [...html.matchAll(/<script[^>]+src="[^"]*v1-media-core\.js[^"]*"/g)];
  assert.equal(core.length, 1);
  assert.ok(html.indexOf("v1-media-core.js") < html.indexOf("v1-app.js"));
});

test("direct and Bilibili playback share one time-control path", () => {
  assert.doesNotMatch(app, /\bmediaMode\b/);
  assert.match(app, /function currentTime\(\)/);
  assert.match(app, /!mediaPlaying&&currentTime\(\)>=shiftedRange\(c\.start_ms,c\.end_ms\)\[1\]\/1000/);
  assert.match(app, /biliFrame\.addEventListener\("load"/);
  assert.match(app, /bilibili_url:sourceUrl/);
  assert.match(app, /M\.mergeEnglishCues/);
  assert.match(app, /function importedHighlights/);
});

test("subtitle ingestion and draft export controls are connected", () => {
  assert.match(html, /id="fetchBiliCC"/);
  assert.match(html, /id="fetchHlsCC"/);
  assert.match(html, /id="fetchVsub"/);
  assert.match(html, /id="exportCourseDraft"/);
  assert.match(app, /async function fetchBiliSubtitles\(/);
  assert.match(app, /async function fetchVsub\(/);
  assert.match(app, /async function fetchHlsSubtitles\(/);
  assert.match(app, /function exportCourseDraft\(/);
});

test("local Netlify Dev keeps network access for subtitle functions", () => {
  assert.doesNotMatch(localDev, /--offline/);
  assert.match(localDev, /process\.loadEnvFile\(\x27\.env\x27\)/);
});

test("Bilibili extension uses one message marker and restricts allowed origins", () => {
  for (const source of [app, bridge, frame]) assert.ok(source.includes("YQX_BILI_BRIDGE_V1"));
  for (const origin of ["https://yqxxyy.netlify.app", "http://localhost:8888", "http://127.0.0.1:8888"]) {
    assert.ok(manifest.host_permissions.some(x => x.startsWith(origin)));
    assert.ok(bridge.includes(origin));
    assert.ok(frame.includes(origin));
  }
});

test("same movie switches only validated published R2 lessons",async()=>{
 const vm=require("node:vm"),C=require("./v1-core.js"),film="tmdb-movie-269149";
 const row={id:"vs-film-02",status:"published",registry:"r2",movie_resource_id:film,series_id:"series-a",segment_start_ms:1000,segment_end_ms:2000,course_path:"/data/video-study/published/vs-film-02/rev/course.json"};
 const previous={course:{id:"vs-film-01",series_id:"series-a"},media:{movie_resource_id:film}};
 const pack={status:"published",course:{id:row.id,series_id:row.series_id},media:{movie_resource_id:film,segment_start_ms:1000,segment_end_ms:2000},subtitles:[{id:"cue",en:"Hello",start_ms:1100,end_ms:1900}],words:[],grammar:[],quiz:[]};
 const loc={hash:"#/movie/"+film+"/vs-film-01"},ctx={frame:{isConnected:true},lessonPack:previous};
 const old={route:loc.hash,id:film,pack:previous,back:"#/video-study/series/s-series-a"};
 let reads=0,replaces=0;
 const win={MovieClassroom:{movieLesson:old,movieStudyContext:ctx},VSCore:C,VSStorage:{readCatalog:async()=>[row],readPack:async()=>{reads++;return pack}}};
 const sandbox={window:win,location:loc,history:{state:null,replaceState(_s,_t,target){replaces++;loc.hash=target}},sessionStorage:{setItem(){}},localStorage:{setItem(){}},console};
 vm.runInNewContext(read("js/video-study-catalog.js"),sandbox);
 const api=win.VideoStudyCatalog;
 assert.equal(api.sameMovieEpisode(previous,row),true);
 for(const wrong of [{...row,movie_resource_id:"other"},{...row,series_id:"other"},{...row,status:"offline"},{...row,registry:"legacy"},null])assert.equal(api.sameMovieEpisode(previous,wrong),false);
 const prepared=await api.prepareMovieEpisode(ctx,row.id);assert.equal(reads,1);assert.equal(replaces,0);
 assert.equal(prepared.commit(),true);assert.equal(replaces,1);assert.equal(ctx.lessonPack,pack);assert.equal(win.MovieClassroom.movieStudyContext,ctx);assert.equal(win.MovieClassroom.movieLesson.route,"#/movie/"+film+"/"+row.id);
 assert.equal(prepared.commit(),false);
});
test("same movie next uses the same native player and falls back only if needed",()=>{
 const native=read("android/app/src/main/java/com/yqxyy/english/NativeStudyPlayer.kt"),policy=read("android/app/src/main/java/com/yqxyy/english/MovieLabPolicy.java"),movies=read("js/movies.js");
 assert.match(app,/install\(p,false,true\);content\.scrollTop=0/);
 assert.match(app,/if\(!keepMedia\)\{if\(p\.media\?\.video_url\)setMedia/);
 assert.match(app,/playRange\(range\[0\],range\[1\]\)/);
 assert.match(native,/directRouteKey!=MovieLabPolicy\.directSessionKey/);
 assert.match(policy,/route\.substring\(0,route\.lastIndexOf\('\/'\)\+1\)/);
 assert.match(movies,/retryNative\?'native-handoff':'embed-only'/);
});

test("arbitrary film episode list excludes offline, other films and legacy rows; supports backward and forward jumps",async()=>{
 const vm=require("node:vm"),C=require("./v1-core.js"),film="tmdb-movie-269149",series="film-series";
 const mk=n=>({id:"vs-film-"+n,status:"published",registry:"r2",movie_resource_id:film,series_id:series,episode_number:n,segment_start_ms:n*1000,segment_end_ms:n*1000+900,course_path:"/data/video-study/published/vs-film-"+n+"/rev/course.json"});
 const one=mk(1),four=mk(4),nine=mk(9);
 const pack=r=>({status:"published",course:{id:r.id,series_id:series,episode_number:r.episode_number},media:{movie_resource_id:film,segment_start_ms:r.segment_start_ms,segment_end_ms:r.segment_end_ms},subtitles:[{id:"cue",en:"Hello",start_ms:r.segment_start_ms+100,end_ms:r.segment_end_ms-100}],words:[],grammar:[],quiz:[]});
 const items=[nine,{...mk(5),status:"offline"},one,{...mk(2),movie_resource_id:"other"},four,{...mk(3),registry:"legacy"},{...mk(6),series_id:"other"}];
 const loc={hash:"#/movie/"+film+"/"+four.id},ctx={frame:{isConnected:true},lessonPack:pack(four)},old={route:loc.hash,id:film,pack:ctx.lessonPack,back:"#/video-study/series/s-"+series};
 const win={SFCloud:{user:{id:"test-authorized-user"}},MovieClassroom:{movieLesson:old,movieStudyContext:ctx},VSCore:C,VSStorage:{readCatalog:async()=>items,readPack:async path=>pack(items.find(r=>r.course_path===path))}};
 vm.runInNewContext(read("js/video-study-catalog.js"),{window:win,location:loc,history:{state:null,replaceState(_s,_t,target){loc.hash=target}},sessionStorage:{setItem(){}},localStorage:{setItem(){},getItem(){return null}},console});
 const api=win.VideoStudyCatalog;
 assert.equal((await api.movieEpisodes(ctx)).map(x=>x.episode_number).join(","),"1,4,9");
 assert.equal(api.sameMovieEpisode(ctx.lessonPack,four),false);
 const forward=await api.prepareMovieEpisode(ctx,nine.id);assert.equal(forward.commit(),true);assert.equal(ctx.lessonPack.course.id,nine.id);
 const backward=await api.prepareMovieEpisode(ctx,one.id);assert.equal(backward.commit(),true);assert.equal(ctx.lessonPack.course.id,one.id);
 assert.equal(win.MovieClassroom.movieStudyContext,ctx);assert.equal(await api.prepareMovieEpisode(ctx,"vs-film-5"),null);
 assert.match(app,/goStudyEpisode\(item,e\.currentTarget\)/);assert.match(app,/mobileSheet\("全部分集"/);assert.match(html,/id="movieEpisodePicker"/);
});
