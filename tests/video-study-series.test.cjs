const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const sandbox={window:{},sessionStorage:{},console};vm.runInNewContext(fs.readFileSync(require("node:path").join(__dirname,"../js/video-study-catalog.js"),"utf8"),sandbox);
const groups=sandbox.window.VideoStudyCatalog.groups;
test("series grouping, ordering, offline exclusion and legacy fallback",()=>{const rows=[{id:"b",status:"published",series_id:"film",series_title_zh:"电影",episode_number:2},{id:"a",status:"published",series_id:"film",series_title_zh:"电影",episode_number:1},{id:"c",status:"offline",series_id:"film",episode_number:3},{id:"d",status:"published",bvid:"BV1234567890",bili_page:2},{id:"e",status:"published",bvid:"BV1234567890",bili_page:1},{id:"old",status:"published"}];const result=groups(rows);assert.equal(result.length,3);assert.equal(result[0].title_zh,"电影");assert.equal(result[0].episodes.map(x=>x.id).join(","),"a,b");assert.equal(result[1].episodes.map(x=>x.id).join(","),"e,d");assert.equal(result[2].id,"c-old")});
test("explicit series separates distinct movies sharing BV",()=>{const result=groups([{id:"a",status:"published",series_id:"film",bvid:"BV1234567890"},{id:"b",status:"published",bvid:"BV1234567890"}]);assert.equal(result.length,2)});

test("shared movie routes retain individual course ids",()=>{const href=sandbox.window.VideoStudyCatalog.lessonHref;assert.equal(href({id:"vs-zootopia-01",movie_resource_id:"tmdb-movie-269149"}),"#/movie/tmdb-movie-269149/vs-zootopia-01");assert.equal(href({id:"vs-zootopia-02",movie_resource_id:"tmdb-movie-269149"}),"#/movie/tmdb-movie-269149/vs-zootopia-02");assert.equal(href({id:"vs-old"}),"#/video-study/lesson/vs-old");assert.equal(href({id:"vs-bad",movie_resource_id:"../bad"}),"#/video-study/lesson/vs-bad")});
test("movie lesson identity and absolute clock validation",()=>{const C=require("../assets/video-study/v1-core.js"),row={id:"vs-a",movie_resource_id:"film-a",series_id:"film-series",segment_start_ms:1000,segment_end_ms:2000},p={status:"published",course:{id:row.id,series_id:row.series_id},media:{movie_resource_id:row.movie_resource_id,segment_start_ms:1000,segment_end_ms:2000},subtitles:[{id:"cue",en:"Hello",start_ms:1100,end_ms:1900}],words:[],grammar:[],quiz:[]};assert.equal(C.validateMovieLesson(p,row),p);assert.throws(()=>C.validateMovieLesson(p,{...row,movie_resource_id:"film-b"}));assert.throws(()=>C.validateMovieLesson({...p,subtitles:[{...p.subtitles[0],start_ms:0}]},row))});

test("whole movie reads only its original complete bilingual track bundle",async()=>{
 const C=require("../assets/video-study/v1-core.js"),source=fs.readFileSync(require("node:path").join(__dirname,"../assets/video-study/v1-storage.js"),"utf8");
 const id="tmdb-movie-269149",hash="a".repeat(64);
 const bundle={schemaVersion:1,movie_resource_id:id,source_kind:"original_full_film",coverage:"feature_only_no_end_credits",source_sha256:hash,track_sha256:{en:hash,zh:hash},start_ms:59120,end_ms:5769520,en:{language:"en",cues:[{start_ms:59120,end_ms:60000,text:"Example"}]},zh:{language:"zh",cues:[{start_ms:59200,end_ms:61000,text:"示例"}]}};
 const calls=[],win={VSCore:C};vm.runInNewContext(source,{window:win,AbortSignal,fetch:async p=>{calls.push(p);return {ok:true,json:async()=>bundle}}});
 const result=await win.VSStorage.readMovieTracks(id);assert.equal(result.source,"original_full_film");assert.equal(result.en[0].start_ms,59120);assert.equal(result.zh[0].start_ms,59200);assert.equal(calls.join(","),"/data/video-study/movie-tracks/"+id+"/bundle.json");
 await assert.rejects(()=>win.VSStorage.readMovieTracks("different"),/身份/);
 bundle.source_kind="episode_join";await assert.rejects(()=>win.VSStorage.readMovieTracks(id),/身份/);
 bundle.source_kind="original_full_film";bundle.zh.cues=[];await assert.rejects(()=>win.VSStorage.readMovieTracks(id),/不完整/);
});
test("film lesson header is hidden while playback range and theme active cue remain",()=>{
 const app=fs.readFileSync(require("node:path").join(__dirname,"../assets/video-study/v1-app.js"),"utf8"),css=fs.readFileSync(require("node:path").join(__dirname,"../assets/video-study/v1.css"),"utf8"),movies=fs.readFileSync(require("node:path").join(__dirname,"../js/movies.js"),"utf8");
 assert.match(app,/classList.add\("movie-study-lesson"\)/);assert.match(app,/if\(!movieContext\?\.lessonPack&&Number\.isInteger\(p\.media\?\.segment_start_ms\)/);
 assert.match(css,/\.movie-study-lesson #app>header\{display:none!important\}/);
 assert.match(css,/\.movie-watch-mode \.sub\.active \.en\{color:var\(--purple\)\}/);
 assert.match(movies,/movieResourceId:resourceId/);assert.match(app,/VSStorage\.readMovieTracks\(movieContext\.movieResourceId\)/);
});
test("video study series uses a horizontal list with a stable 16:9 cover",()=>{
 const css=fs.readFileSync(require("node:path").join(__dirname,"../css/video-study-integration.css"),"utf8");
 const cover=css.match(/\.vs-catalog \.vs-series-card \.vs-cover\{([^}]+)\}/)?.[1]||"";
 assert.match(cover,/aspect-ratio:16\/9/);
 assert.match(cover,/flex:none/);
 assert.match(css,/position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover;object-position:center/);
 assert.match(css,/\.vs-catalog \.vs-list\.vs-series-list\{display:flex;flex-direction:column/);
 assert.match(css,/\.vs-catalog \.vs-series-card\{display:flex;flex-direction:row/);
});
test("movie study covers resolve a verified TMDB backdrop by shared movie ID, reuse cache, and leave Bilibili covers unchanged",async()=>{
 const file=fs.readFileSync(require("node:path").join(__dirname,"../js/video-study-catalog.js"),"utf8");
 const calls=[],saved=new Map(),url="https://image.tmdb.org/t/p/w1280/example.jpg";
 const context={window:{},sessionStorage:{},console,URLSearchParams,AbortSignal,localStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v)},fetch:async path=>{calls.push(path);return{ok:true,json:async()=>({id:269149,type:"movie",url})}}};
 vm.runInNewContext(file,context);
 const api=context.window.VideoStudyCatalog;
 const group=api.groups([{id:"vs-a",status:"published",series_id:"film",movie_resource_id:"tmdb-movie-269149",series_title_en:"Zootopia"},{id:"vs-b",status:"published",series_id:"film",movie_resource_id:"tmdb-movie-269149"}])[0];
 assert.equal(group.movie_resource_id,"tmdb-movie-269149");
 assert.equal((await Promise.all([api.landscapeCover(group),api.landscapeCover(group)])).join(","),url+","+url);
 assert.equal(calls.length,1);assert.match(calls[0],/movie-backdrop\?id=269149&type=movie/);
 assert.equal(await api.landscapeCover(group),url);assert.equal(calls.length,1);
 assert.equal(await api.landscapeCover({bvid:"BV1234567890",cover_url:"https://example.com/cover.jpg"}),null);
 assert.equal(calls.length,1);
});
