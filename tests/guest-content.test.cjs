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
