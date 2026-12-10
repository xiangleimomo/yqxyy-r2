const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('movie browse and playback use the same published R2 playback configuration, never live DB',async()=>{
 let providers=0,rules=0,reads=0;
 const window={PublicCatalog:{read:async()=>{throw Error('Old separate snapshot must not be used')}},MovieLibrary:{r2Index:async()=>{reads++;return {playback:{providers:[{id:1,name:'Example',movie_url:'https://example.test/{tmdbId}',tv_url:'',enabled:true}],directRule:{id:1,enabled:false}}}},directRule:async()=>{rules++;throw Error('Live DB forbidden')}}};
 const ctx={window,console};
 for(const p of ['js/movie-source-admin.js','js/movies.js'])vm.runInNewContext(fs.readFileSync(p,'utf8'),ctx);
 window.MovieSourceAdmin.rows=async()=>{providers++;throw Error('Live DB forbidden')};
 for(const live of [false,true]){
  assert.equal((await window.MovieSourceAdmin.providers(live))[0].id,'managed-1');
  assert.equal((await window.MovieClassroom.readDirectRule(live)).enabled,false);
 }
 assert.equal(providers+rules,0);assert.equal(reads,4);
 window.MovieLibrary.r2Index=async()=>{throw Error('R2 unavailable')};
 await assert.rejects(()=>window.MovieClassroom.readDirectRule(true),/R2 unavailable/);
 assert.equal((await window.MovieSourceAdmin.providers(true)).length,0);
 assert.equal(providers+rules,0);
});
