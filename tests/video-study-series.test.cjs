const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const sandbox={window:{},sessionStorage:{},console};vm.runInNewContext(fs.readFileSync(require("node:path").join(__dirname,"../js/video-study-catalog.js"),"utf8"),sandbox);
const groups=sandbox.window.VideoStudyCatalog.groups;
test("series grouping, ordering, offline exclusion and legacy fallback",()=>{const rows=[{id:"b",status:"published",series_id:"film",series_title_zh:"电影",episode_number:2},{id:"a",status:"published",series_id:"film",series_title_zh:"电影",episode_number:1},{id:"c",status:"offline",series_id:"film",episode_number:3},{id:"d",status:"published",bvid:"BV1234567890",bili_page:2},{id:"e",status:"published",bvid:"BV1234567890",bili_page:1},{id:"old",status:"published"}];const result=groups(rows);assert.equal(result.length,3);assert.equal(result[0].title_zh,"电影");assert.equal(result[0].episodes.map(x=>x.id).join(","),"a,b");assert.equal(result[1].episodes.map(x=>x.id).join(","),"e,d");assert.equal(result[2].id,"c-old")});
test("explicit series separates distinct movies sharing BV",()=>{const result=groups([{id:"a",status:"published",series_id:"film",bvid:"BV1234567890"},{id:"b",status:"published",bvid:"BV1234567890"}]);assert.equal(result.length,2)});

test("shared movie routes retain individual course ids",()=>{const href=sandbox.window.VideoStudyCatalog.lessonHref;assert.equal(href({id:"vs-zootopia-01",movie_resource_id:"tmdb-movie-269149"}),"#/movie/tmdb-movie-269149/vs-zootopia-01");assert.equal(href({id:"vs-zootopia-02",movie_resource_id:"tmdb-movie-269149"}),"#/movie/tmdb-movie-269149/vs-zootopia-02");assert.equal(href({id:"vs-old"}),"#/video-study/lesson/vs-old");assert.equal(href({id:"vs-bad",movie_resource_id:"../bad"}),"#/video-study/lesson/vs-bad")});
test("movie lesson identity and absolute clock validation",()=>{const C=require("../assets/video-study/v1-core.js"),row={id:"vs-a",movie_resource_id:"film-a",series_id:"film-series",segment_start_ms:1000,segment_end_ms:2000},p={status:"published",course:{id:row.id,series_id:row.series_id},media:{movie_resource_id:row.movie_resource_id,segment_start_ms:1000,segment_end_ms:2000},subtitles:[{id:"cue",en:"Hello",start_ms:1100,end_ms:1900}],words:[],grammar:[],quiz:[]};assert.equal(C.validateMovieLesson(p,row),p);assert.throws(()=>C.validateMovieLesson(p,{...row,movie_resource_id:"film-b"}));assert.throws(()=>C.validateMovieLesson({...p,subtitles:[{...p.subtitles[0],start_ms:0}]},row))});

test("full film reuses published tracks by exact resource ID, not title, and preserves absolute movie time",async()=>{
 const C=require("../assets/video-study/v1-core.js"),storage=fs.readFileSync(require("node:path").join(__dirname,"../assets/video-study/v1-storage.js"),"utf8");
 const path=id=>"/data/video-study/published/"+id+"/01234567890123456789/course.json";
 const row=(id,ep,a,b,movie="tmdb-movie-269149",status="published")=>({id,course_path:path(id),movie_resource_id:movie,status,series_id:"film-tmdb269149",episode_number:ep,segment_start_ms:a,segment_end_ms:b});
 const rows=[row("vs-two",2,2000,3000),row("vs-one",1,1000,2000),row("vs-other",1,1000,2000,"other"),row("vs-offline",3,3000,4000,"tmdb-movie-269149","offline")];
 const calls=[];
 const win={VSCore:C};
 vm.runInNewContext(storage,{window:win,AbortSignal,fetch:async p=>{
  calls.push(p);if(p.endsWith("catalog-v2.json"))return {ok:true,json:async()=>({schemaVersion:1,courses:rows})};
  const m=p.match(/\/(vs-one|vs-two)\/[a-f0-9]+\/(en|zh)\.json$/);assert.ok(m,p);
  const a=m[1]==="vs-one"?1000:2000,lang=m[2];return {ok:true,json:async()=>({language:lang,cues:[{start_ms:a,end_ms:a+1000,text:lang==="zh"?"同一句":m[1]}]})};
 }});
 const tracks=await win.VSStorage.readMovieTracks("tmdb-movie-269149");
 assert.equal(tracks.episodes,2);assert.equal(tracks.en.map(c=>c.start_ms).join(","),"1000,2000");assert.equal(tracks.zh.length,1);assert.equal(tracks.zh[0].end_ms,3000);assert.equal(calls.length,5);
 assert.equal(await win.VSStorage.readMovieTracks("unmatched"),null);
 rows[0].segment_start_ms=2100;await assert.rejects(()=>win.VSStorage.readMovieTracks("tmdb-movie-269149"),/不连续/);
});
test("film lesson header is hidden while playback range and theme active cue remain",()=>{
 const app=fs.readFileSync(require("node:path").join(__dirname,"../assets/video-study/v1-app.js"),"utf8"),css=fs.readFileSync(require("node:path").join(__dirname,"../assets/video-study/v1.css"),"utf8"),movies=fs.readFileSync(require("node:path").join(__dirname,"../js/movies.js"),"utf8");
 assert.match(app,/classList.add\("movie-study-lesson"\)/);assert.match(app,/if\(!movieContext\?\.lessonPack&&Number\.isInteger\(p\.media\?\.segment_start_ms\)/);
 assert.match(css,/\.movie-study-lesson #app>header\{display:none!important\}/);
 assert.match(css,/\.movie-watch-mode \.sub\.active \.en\{color:var\(--purple\)\}/);
 assert.match(movies,/movieResourceId:id/);assert.match(app,/VSStorage\.readMovieTracks\(movieContext\.movieResourceId\)/);
});