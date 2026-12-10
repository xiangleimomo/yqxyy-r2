import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildCatalogue,publishCatalogue,INDEX} from '../scripts/publish-unified-movies.mjs';
const film={id:'tmdb-movie-1',category:'animated',media_type:'movie',tmdb_id:1,title:'Example',title_zh:'示例',year:2020,published:true,season_number:1,episode_number:1,playback_sources:[]};
const tv={...film,id:'tmdb-tv-1-s1-e1',media_type:'tv',category:'kids'};
const config={directRule:null,providers:[]};
test('film and TV identities remain separate; TV episodes are grouped',()=>{
 const x=buildCatalogue([film,tv,{...tv,id:'tmdb-tv-1-s1-e2',episode_number:2}],config),v=JSON.parse(x.body);
 assert.equal(v.total,3);assert.equal(v.rows.length,2);assert.equal(v.shows[0].episodes.length,2);assert.equal(v.shows[0].seasons[0].episode_count,2);
 assert(!('playback_sources' in v.rows[0]));assert.equal(x.objects.length,2);
 assert.throws(()=>buildCatalogue([film,{...film,id:'duplicate'}],config),/Duplicate resource identity/);
});
test('detail objects verified before index, no repeated write on unchanged data',async()=>{
 const m=new Map(),writes=[],store={get:async k=>m.get(k)??null,put:async(k,b)=>{writes.push(k);m.set(k,b)}};
 const args={store,rows:[film,tv],config,publicRead:async(k,b)=>assert.equal(m.get(k),b)};
 assert.equal((await publishCatalogue(args)).status,'verified');assert.equal(writes.at(-1),INDEX);
 const n=writes.length;await publishCatalogue(args);assert.equal(writes.length,n);
});

test('scheduled unchanged export reads and verifies only the released index',async()=>{
 const m=new Map(),gets=[],writes=[],store={get:async k=>{gets.push(k);return m.get(k)??null},put:async(k,b)=>{writes.push(k);m.set(k,b)}};
 const args={store,rows:[film,tv],config};
 await publishCatalogue(args);gets.length=0;writes.length=0;
 const checked=[];const result=await publishCatalogue({...args,verifyAll:false,publicRead:async(k,b)=>{checked.push(k);assert.equal(m.get(k),b)}});
 assert.equal(result.status,'unchanged_verified');assert.deepEqual(gets,[INDEX]);assert.deepEqual(checked,[INDEX]);assert.equal(writes.length,0);
});
