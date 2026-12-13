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
