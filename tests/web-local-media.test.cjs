const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const read=p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8"),root="extensions/local-media-assistant/";
test("local extension has minimal permissions and document-scoped handoff",()=>{
 const manifest=JSON.parse(read(root+"manifest.json")),worker=read(root+"worker.js"),bridge=read(root+"bridge.js");
 assert.equal(manifest.manifest_version,3);assert.deepEqual(manifest.permissions,["activeTab","scripting","storage"]);
 assert.equal(manifest.host_permissions,undefined);assert.match(worker,/documentId:p.documentId/);assert.match(worker,/d.authorized!==true/);
 assert.match(bridge,/e.source!==window\|\|e.origin!==location.origin/);assert.match(worker,/expires:Date.now\(\)\+ttl/);
});
test("direct source inspection accepts only one visible non-DRM video with public direct URL",()=>{
 const s=read(root+"popup.js"),src=s.slice(s.indexOf("function inspectMedia()"),s.indexOf('$("scan").onclick'));
 const v={paused:false,readyState:4,ended:false,mediaKeys:null,currentSrc:"https://media.example.test/video.m3u8?temporary=1",getBoundingClientRect:()=>({width:640,height:360}),getAttribute:()=>null,querySelectorAll:()=>[]};
 const run=videos=>vm.runInNewContext(src+";inspectMedia()",{URL,location:{protocol:"https:",href:"https://media.example.test/watch"},document:{querySelectorAll:()=>videos},getComputedStyle:()=>({visibility:"visible",display:"block"})});
 assert.equal(run([v]).urls[0],v.currentSrc);assert.ok(run([{...v,currentSrc:"blob:https://media.example.test/abc"}]).error);
 assert.ok(run([{...v,mediaKeys:{}}]).error);assert.ok(run([v,v]).error);assert.ok(run([{...v,currentSrc:"https://user:pw@media.example.test/video.mp4"}]).error);
});
test("web-only route opens direct study workspace and keeps lesson package",()=>{
 const m=read("js/movies.js"),a=read("assets/video-study/v1-app.js");
 assert.match(m,/const localWeb=desktopWeb&&!production&&!classicWeb/);
 assert.match(m,/localWaiting\?\{url:'',embedded:false\}/);
 assert.match(m,/cloudSource\?\.resourceId!==resourceId/);
 assert.match(m,/localImport:result=>/);assert.match(m,/lessonPack:sharedLesson\?\.pack\|\|null/);
 assert.match(a,/if\(!movieContext\?\.localImport\|\|nativeBridge\)return/);
 assert.match(a,/d.id!==pending\|\|d.resourceId!==resourceId/);
 assert.match(a,/setupWebLocal\(\);/);
});

test("local browser choices reuse existing source roster, deduplicate only locally, and isolate DUB",()=>{
 const m=read("js/movies.js"),context={window:{},navigator:{userAgent:"Chrome/120"},URL};
 vm.runInNewContext(m,context);const app=context.window.MovieClassroom,group={dynamicCategory:"animated"},movie={id:"tmdb-movie-671",tmdbId:671,mediaType:"movie"};
 const original=app.browserProductionSources(movie,group),local=app.localBrowserSources(movie,group);
 assert.equal(original.length,18);assert.equal(local.length,13);assert.equal(new Set(local.map(s=>s.url)).size,13);
 assert.deepEqual(Array.from(local.slice(0,2),s=>s.label.slice(0,2)),["26","09"]);
 const dub=app.localBrowserSources({...movie,originalEmbedSources:[{label:"DUB HD-1",url:"https://example.test/dub1"},{label:"DUB HD-2",url:"https://example.test/dub2"}]},group);
 assert.equal(dub.length,2);assert.equal(dub[0].label,"DUB HD-2");
 assert.match(read(root+"worker.js"),/sourcePage:p.sourcePage,url/);
 assert.match(read(root+"popup.js"),/matchesSourcePage\(tab.url,pending.sourcePage\)/);
});
