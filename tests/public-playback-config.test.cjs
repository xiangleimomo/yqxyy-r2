const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('movie browse uses public snapshots, actual playback reads live settings',async()=>{
 let providers=0,rules=0,reads=0;
 const window={PublicCatalog:{read:async group=>{assert.equal(group,'playback-config');reads++;return {providers:[],directRule:{id:1,enabled:false}}}},MovieLibrary:{directRule:async()=>{rules++;return {id:1,enabled:true}}}};
 const ctx={window,console};
 for(const p of ['js/movie-source-admin.js','js/movies.js'])vm.runInNewContext(fs.readFileSync(p,'utf8'),ctx);
 window.MovieSourceAdmin.rows=async()=>{providers++;return []};
 await window.MovieSourceAdmin.providers();assert.equal((await window.MovieClassroom.readDirectRule(false)).enabled,false);
 assert.equal(providers+rules,0);assert.equal(reads,2);
 await window.MovieSourceAdmin.providers(true);assert.equal((await window.MovieClassroom.readDirectRule(true)).enabled,true);
 assert.equal(providers,1);assert.equal(rules,1);
});
