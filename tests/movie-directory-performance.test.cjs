const test=require('node:test');
const assert=require('node:assert/strict');
global.window={};
require('../js/movie-library.js');
require('../js/movies.js');
const library=window.MovieLibrary;
const classroom=window.MovieClassroom;

function cloud(rows,calls){
  return {from(table){
    assert.equal(table,'movie_library');
    let projection='',filters=[];
    const chain={
      select(fields){projection=fields;return chain;},
      order(){return chain;},
      eq(field,value){filters.push([field,value]);return chain;},
      async range(first,last){
        calls.push({first,last,projection,filters:[...filters]});
        await new Promise(resolve=>setImmediate(resolve));
        const filtered=rows.filter(row=>filters.every(([k,v])=>row[k]===v));
        return {error:null,data:filtered.slice(first,last+1).map(row=>{
          if(projection==='*')return {...row};
          return Object.fromEntries(projection.split(',').map(name=>[name,row[name]]));
        })};
      }
    };
    return chain;
  }};
}
function makeRows(count){
  return Array.from({length:count},(_,i)=>({
    id:'tv-'+i,category:'kids',media_type:'tv',tmdb_id:92685,
    title:'The Owl House',title_zh:'奇幻猫头鹰小屋',year:2020,
    poster_url:'cover.jpg',overview:'',season_number:Math.floor(i/1000)+1,
    episode_number:i%1000+1,published:true,sort_order:0,
    created_at:'2026-11-16T00:00:00Z',updated_at:'2026-11-16T00:00:00Z',
    created_by:'PRIVATE-EDITOR-ID',playback_sources:[]}));
}

test('concurrent visitors and navigation reuses one complete 3468-row pagination',async()=>{
  library.invalidate();
  const calls=[],client=cloud(makeRows(3468),calls);
  window.SFCloud={client};
  const [first,second]=await Promise.all([library.published(),library.published()]);
  assert.strictEqual(first,second);
  assert.equal(first.length,3468);
  assert.equal(calls.length,7);
  assert.deepEqual(calls.map(x=>x.first),[0,500,1000,1500,2000,2500,3000]);
  assert(calls.every(x=>x.projection===library.publicFields));
  assert(calls.every(x=>x.filters.some(([k,v])=>k==='published'&&v===true)));
  assert(!first[0].created_by,'Public catalogue must not fetch editor IDs');
  assert(!first[0].updated_at,'Public catalogue must omit unused timestamps');
  const cached=await library.published();
  assert.strictEqual(cached,first);
  assert.equal(calls.length,7,'subsequent navigation must not request more pages');
  library.invalidate();
  const afterAdminEdit=await library.published();
  assert.equal(afterAdminEdit.length,3468);
  assert.equal(calls.length,14,'admin edits must refresh every page');
  window.SFCloud={client:cloud(makeRows(25),calls)};
  const changedClient=await library.published();
  assert.equal(changedClient.length,25,'new client must not reuse another client\'s cache');
  assert.equal(calls.length,15);
});

test('movie directory assembly reuses in-flight and cached view until admin invalidation',async()=>{
  window.SFCloud={client:{}};
  classroom.invalidateLibrary();
  let builds=0;
  const original=classroom.buildLibrary;
  classroom.buildLibrary=async()=>{builds++;await new Promise(r=>setImmediate(r));return {version:builds};};
  try{
    const app={getJSON(){}};
    const [first,second]=await Promise.all([classroom.getLibrary(app),classroom.getLibrary(app)]);
    assert.strictEqual(first,second);
    assert.equal(builds,1);
    assert.strictEqual(await classroom.getLibrary(app),first);
    library.invalidate();
    const latest=await classroom.getLibrary(app);
    assert.notStrictEqual(latest,first);
    assert.equal(builds,2);
    classroom.invalidateLibrary();
    const third=await classroom.getLibrary(app);
    assert.equal(third.version,3);
    assert.equal(builds,3);
  }finally{classroom.buildLibrary=original;classroom.invalidateLibrary();}
});

test('invalidating during an in-flight public query never caches obsolete data',async()=>{
  library.invalidate();
  const calls=[],client=cloud(makeRows(501),calls);
  window.SFCloud={client};
  const pending=library.published();
  library.invalidate();
  const newer=library.published();
  await Promise.all([pending,newer]);
  assert.equal(calls.length,4);
  assert.strictEqual(await library.published(),await newer);
});

test('formal film metadata merges into original shelf, not a second card or a TV episode',async()=>{
 const origStatic=classroom.staticResources,origCatalog=library.catalog,origRule=classroom.readDirectRule;
 const old={id:'toy-story',films:[['toy-story-3','Toy Story 3','玩具总动员3',2010]],sources:[]};
 const row={id:'tmdb-movie-10193',media_type:'movie',tmdb_id:10193,category:'animated',title:'Toy Story 3',title_zh:'玩具总动员3',year:2010,published:true};
 const tv={...row,id:'tmdb-tv-10193-s1-e1',media_type:'tv',category:'kids',season_number:1,episode_number:1};
 const unique={...row,id:'tmdb-movie-123',tmdb_id:123};
 classroom.staticResources=async()=>({series:[old],settings:{mode:'vidmario'},hub:{films:[{id:'toy-story-3',tmdbId:10193}]},configuredProviders:[],posters:{},managedProviders:[]});
 library.catalog=async()=>[row,tv,unique];
 classroom.readDirectRule=async()=>null;
 try{
   const result=await classroom.buildLibrary({});
   assert.equal(result.series.flatMap(g=>g.films).filter(f=>['toy-story-3',row.id].includes(f[0])).length,1);
   assert.equal(result.playable.filter(m=>m.mediaType==='movie'&&m.tmdbId===10193).length,1);
   assert.strictEqual(result.playableById.get(row.id),result.playableById.get('toy-story-3'));
   assert.equal(result.playableById.get('toy-story-3').movieResourceId,row.id);
   assert.equal(result.playableById.get('toy-story-3').databaseRecord,true);
   assert.equal(result.playableById.get('toy-story-3').catalogSummary,true);
   assert.ok(result.playableById.has(tv.id));assert.ok(result.playableById.has(unique.id));
   const full={...row,playback_sources:[{kind:'direct',url:'https://example.com/movie.m3u8',label:'existing'}]};
   const selected=await classroom.buildLibrary({},[full]);
   assert.equal(selected.playableById.get(row.id).catalogSummary,false);
   assert.ok(selected.playableById.get(row.id).manualDirectSources.some(s=>s.url==='https://example.com/movie.m3u8'));
   assert.equal(old.films[0][0],'toy-story-3');
 }finally{classroom.staticResources=origStatic;library.catalog=origCatalog;classroom.readDirectRule=origRule}
});

test('production library reads canonical R2 index and detail only, no DB fallback',async()=>{
 const oldFetch=global.fetch,oldPC=window.PublicCatalog,oldCloud=window.SFCloud;
 const hash='a'.repeat(64),path='/data/movie-library/v2/objects/'+hash+'.json';
 const film={id:'tmdb-movie-10193',tmdb_id:10193,media_type:'movie',category:'animated',published:true,title:'Toy Story 3',detail_path:path};
 const tv={id:'tmdb-tv-123-s1-e1',tmdb_id:123,media_type:'tv',category:'kids',published:true,title:'TV',season_number:1,episode_number:1,detail_path:path};
 const v={schemaVersion:2,version:hash,rows:[film,tv],shows:[{key:'kids:123',tmdb_id:123,category:'kids',detail_path:path,seasons:[{season_number:1,episode_count:1}],episodes:[{id:tv.id,season_number:1,episode_number:1}]}],movie_detail_path:path,total:2,playback:{providers:[],directRule:null}};
 const calls=[];window.PublicCatalog={};window.SFCloud={client:{from(){throw Error('Unexpected DB query')}}};
 global.fetch=async url=>{calls.push(url);return {ok:true,json:async()=>url===library.r2Path?v:{schemaVersion:2,rows:[{...film,playback_sources:[]},{...tv,playback_sources:[]}]}}};
 library.invalidate();
 try{
  assert.equal((await library.catalog()).length,2);
  assert.equal((await library.seasons(123,'kids'))[0].episode_count,1);
  assert.equal((await library.episodePage(123,'kids',1))[0].id,tv.id);
  assert.equal((await library.episodeIndex(123,'kids'))[0].id,tv.id);
  assert.equal((await library.episode(film.id)).id,film.id);
  assert.equal(await library.episode('missing'),null);assert.deepEqual(calls,[library.r2Path,path]);
  library.invalidate();global.fetch=async()=>({ok:false,status:503});
  await assert.rejects(()=>library.catalog(),/R2影视目录读取失败/);
 }finally{global.fetch=oldFetch;window.PublicCatalog=oldPC;window.SFCloud=oldCloud;library.invalidate()}
});
