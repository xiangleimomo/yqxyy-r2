const test=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const read=p=>fs.readFileSync(p,"utf8");
function fixture(){const window={};const ctx={window,console,sessionStorage:{}};vm.runInNewContext(read("js/guest-content.js"),ctx);vm.runInNewContext(read("js/video-study-catalog.js"),ctx);return window}
test("guest homepage stories, film alias, documentary and book picks, signed-in full access",()=>{
 const w=fixture(),g=w.GuestContent;
 assert.equal(g.stories.length,4);assert.ok(g.story("three-kingdoms"));assert.ok(!g.story("unknown"));
 const doc={id:"library-tv-13579-documentary",dynamicTv:true,libraryCategory:"documentary",films:[["tmdb-tv-13579-s1-e5"]]};
 const l={series:[doc],playableById:new Map([["dragon-1",{movieResourceId:"tmdb-movie-10191"}]])};
 assert.ok(g.movieAllowed("tmdb-movie-10191",l));assert.ok(g.movieAllowed("tmdb-tv-13579-s1-e5",l,doc));assert.ok(!g.movieAllowed("tmdb-movie-1",l));
 const books=Array.from({length:6},(_,i)=>({id:"b"+i,kind:"book"}));assert.equal(g.visibleBooks(books).length,4);
 w.SFCloud={user:{id:"member"}};assert.ok(g.story("unknown"));assert.equal(g.visibleBooks(books).length,6);
});
test("video-study preview is first three PUBLISHED episodes per ordered series, not per film or catalogue order",()=>{
 const w=fixture(),v=w.VideoStudyCatalog;const rows=[5,1,4,2,3].map(n=>({id:"a"+n,status:"published",series_id:"film",episode_number:n})).concat([1,2,3,4].map(n=>({id:"b"+n,status:"published",series_id:"other",episode_number:n})),[{id:"off",status:"offline",series_id:"film",episode_number:0}]);
 const ids=v.accessibleRows(rows).map(x=>x.id).sort().join(",");assert.equal(ids,"a1,a2,a3,b1,b2,b3");
 w.SFCloud={user:{id:"member"}};assert.equal(v.accessibleRows(rows).length,rows.length);
});
test("direct lessons and episode advancement use the same guest policy",()=>{
 const s=read("js/video-study-catalog.js");
 assert.match(s,/groups\(accessibleRows\(cachedRows\(\)\)\)/);
 assert.match(s,/accessibleRows\(items\)\.find\(x=>x.id===nextId\)/);
 assert.match(s,/accessibleRows\(lessonRows\)/);
 assert.match(s,/scope!==catalogueScope\(\)/);
});

test("remote rules update preview, story gate and books while members stay unrestricted",async()=>{
 const w={STORYFOX_SUPABASE:{url:"https://example.supabase.co",publishableKey:"public"}};
 const p={story_series:[["custom","自定义"]],animated_movies:[["film"]],documentaries:[],kids_names:["Bluey"],kids_limit:1,books_limit:2,magazines_limit:1,study_limit:1};
 let calls=0;const ctx={window:w,console,sessionStorage:{},AbortController,setTimeout,clearTimeout,fetch:async()=>{calls++;return {ok:true,json:async()=>[p]}}};
 vm.runInNewContext(read("js/guest-content.js"),ctx);vm.runInNewContext(read("js/video-study-catalog.js"),ctx);
 assert.ok(await w.GuestContent.refresh());assert.ok(await w.GuestContent.refresh());assert.equal(calls,1);
 assert.ok(w.GuestContent.story("custom"));assert.ok(!w.GuestContent.story("three-kingdoms"));
 const eps=[1,2,3].map(n=>({id:"c"+n,series_id:"s",status:"published",episode_number:n}));
 assert.equal(w.VideoStudyCatalog.accessibleRows(eps).length,1);
 assert.equal(w.GuestContent.visibleBooks(Array.from({length:4},(_,i)=>({id:"b"+i,kind:"book"}))).length,2);
 w.SFCloud={user:{id:"member"}};assert.equal(w.VideoStudyCatalog.accessibleRows(eps).length,3);
 p.study_limit=101;assert.equal(await w.GuestContent.refresh(true),false);assert.equal(w.GuestContent.studyLimit,1);
});
