import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildCatalogue,INDEX} from '../scripts/publish-unified-movies.mjs';
import {loadReleased,applyEdit,execute,normalizeRow} from '../scripts/r2-native-movie-admin.mjs';
const film={id:'tmdb-movie-10193',category:'animated',media_type:'movie',tmdb_id:10193,title:'Toy Story 3',title_zh:'玩具总动员3',year:2010,published:true,season_number:1,episode_number:1,poster_url:'',overview:'',sort_order:0,playback_sources:[]};
const config={directRule:null,providers:[]};
function setup(rows=[film]){
 const b=buildCatalogue(rows,config),m=new Map([[INDEX,b.body],...b.objects.map(o=>[o.key,o.body])]),writes=[];
 return {m,writes,store:{get:async k=>m.get(k)??null,put:async(k,v)=>{writes.push(k);m.set(k,v)}},version:JSON.parse(b.body).version};
}
const req=(version,rows)=>({schemaVersion:1,expected_version:version,authorized:true,operation:'upsert',rows});
test('reads current immutable details from R2 and does not query Supabase',async()=>{
 const x=setup();assert.equal((await loadReleased(x.store)).rows[0].id,film.id);
 assert.equal((await execute({store:x.store})).status,'r2_native_verified');
 assert.equal(x.writes.length,0);
});
test('preview adds new resource and edits same movie without duplicate or writes',async()=>{
 const x=setup(),other={...film,id:'tmdb-movie-862',tmdb_id:862,title:'Toy Story',title_zh:'玩具总动员'};
 const result=await execute({store:x.store,request:req(x.version,[{...film,sort_order:2},other])});
 assert.equal(result.total,2);assert.equal(result.status,'preview_verified');assert.equal(x.writes.length,0);
});
test('rejects stale request, duplicate identity, unauthorized row, arbitrary URL and reassigned ID',async()=>{
 const x=setup(),s=await loadReleased(x.store);
 assert.throws(()=>applyEdit(s,req('bad',[film])),/Stale/);
 assert.throws(()=>applyEdit(s,req(x.version,[film,film])),/Duplicate/i);
 assert.throws(()=>applyEdit(s,{...req(x.version,[film]),authorized:false}),/authorized/i);
 assert.throws(()=>normalizeRow({...film,id:'other'}),/Noncanonical/);
 assert.throws(()=>normalizeRow({...film,playback_sources:[{kind:'direct',label:'test',url:'http://example.org/x'}]}),/HTTPS/);
});
test('formal publication commits updated index after immutable files, preserving existing resource ID',async()=>{
 const x=setup();const r=await execute({store:x.store,request:req(x.version,[{...film,sort_order:5}]),apply:true,publicRead:async(k,v)=>assert.equal(x.m.get(k),v)});
 assert.equal(r.status,'verified');assert.equal((await loadReleased(x.store)).rows[0].sort_order,5);assert.equal(x.writes.at(-1),INDEX);
});
test('detects tampered detail and refuses any mutation',async()=>{
 const x=setup(),p=JSON.parse(x.m.get(INDEX)).movie_detail_path.slice(1);x.m.set(p,'{}');await assert.rejects(loadReleased(x.store),/digest mismatch/);assert.equal(x.writes.length,0);
});

test('unpublish keeps other identities and playback changes never rewrite resource rows',async()=>{
 const other={...film,id:'tmdb-movie-862',tmdb_id:862},x=setup([film,other]),s=await loadReleased(x.store);
 const r=applyEdit(s,{schemaVersion:1,expected_version:x.version,authorized:true,operation:'unpublish',ids:[film.id]});
 assert.deepEqual(r.rows.map(x=>x.id),[other.id]);assert.equal(x.writes.length,0);
 const config={directRule:{id:1,enabled:true,movie_url:'https://example.test/{tmdbId}',tv_url:'https://example.test/{tmdbId}/{seasonNumber}/{episodeNumber}'},providers:[]};
 const next=applyEdit(s,{schemaVersion:1,expected_version:x.version,authorized:true,operation:'playback',config});
 assert.equal(next.rows.length,2);assert.equal(next.config.directRule.enabled,true);
});
