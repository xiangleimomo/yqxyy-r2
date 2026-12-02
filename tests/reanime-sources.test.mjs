import test from 'node:test';
import assert from 'node:assert/strict';
import handler, {pageData, sourcesFor} from '../netlify/functions/reanime-sources.mjs';
const slug = 'nausica-of-the-valley-of-the-wind-jb32s8';
function flatten(value) {
  const values = [];
  function add(item) {
    const index = values.length; values.push(null);
    values[index] = item === null || typeof item !== 'object' ? item
      : Array.isArray(item) ? item.map(add) : Object.fromEntries(Object.entries(item).map(([k,v]) => [k,add(v)]));
    return index;
  }
  add(value); return {type:'data',data:values};
}
const anime = {anime_id:slug,anilist_id:572,mal_id:572,themoviedb_id:81,title:{english:'Nausicaä'},format:'MOVIE',season_year:1984,episodes_total:1};
const servers = ['dub','sub'].flatMap(dataType => ['HD-1','HD-2'].map((serverName,i) => ({dataType,serverName,dataLink:'https://flixcloud.cc/e/it512sa73w69?v='+(i+1)})));

test('public search/detail/episode source contract preserves DUB audio and original page', async () => {
  const original = globalThis.fetch, requested=[];
  globalThis.fetch = async (url,options) => {
    requested.push(String(url)); assert.equal(options.redirect,'error'); assert.equal(new URL(url).origin,'https://reanime.cz');
    const value = String(url).includes('/search/') ? {nodes:[flatten({initial:{results:[anime]}})]}
      : String(url).includes('/watch/') ? {nodes:[flatten({anime,episodes:[{number:1,title:'Movie',dubbed:true,subbed:true}]})]}
      : {success:true,servers};
    return Response.json(value);
  };
  try {
    const call = async q => { const response=await handler(new Request('https://site.test/?'+q));assert.equal(response.status,200);return response.json(); };
    assert.equal((await call('q=风之谷')).results[0].slug,slug);
    const detail=(await call('action=detail&slug='+slug)).anime;
    assert.equal(detail.tmdbId,81);assert.equal(detail.episodes[0].dub,true);
    const result=await call('action=sources&slug='+slug+'&episode=1');
    assert.equal(result.sources.length,4);
    const dub=result.sources.find(s=>s.language==='dub'&&s.server==='HD-2');
    assert.equal(new URL(dub.url).searchParams.get('a'),'1');assert.equal(new URL(dub.url).searchParams.get('v'),'2');
    assert.match(dub.sourcePage,/ep=1&lang=dub&server=HD-2/);
    assert(requested[0].includes(encodeURIComponent('风之谷')));
    const invalid=await handler(new Request('https://site.test/?action=sources&slug='+slug+'&episode=2'));
    assert.equal(invalid.status,400);
  } finally { globalThis.fetch=original; }
});
test('rejects invalid input without requesting upstream and reports blocked upstream', async () => {
  const original=globalThis.fetch;let count=0;
  globalThis.fetch=async()=>{count++;return new Response('<html>challenge</html>',{headers:{'content-type':'text/html'}});};
  try {
    for(const query of ['q=','q='+ 'x'.repeat(81),'action=detail&slug=https://evil.test','action=sources&slug=valid&episode=-1','action=invalid']) {
      assert.equal((await handler(new Request('https://site.test/?'+query))).status,400);
    }
    assert.equal(count,0);
    assert.equal((await handler(new Request('https://site.test/?q=film',{method:'POST'}))).status,405);
    const blocked=await handler(new Request('https://site.test/?q=film'));
    assert.equal(blocked.status,502);assert.match((await blocked.json()).error,/验证页面/);
  } finally {globalThis.fetch=original;}
});
test('filters external embed hosts, duplicates and malformed page data', () => {
  const rows=[...servers,servers[0],{...servers[0],dataLink:'https://evil.test/e/test?v=1'},
    {...servers[0],dataLink:'https://flixcloud.cc@evil.test/e/test?v=1'}, {...servers[0],dataLink:'https://flixcloud.cc/e/test?v=99'}];
  assert.equal(sourcesFor(rows,slug,1).length,4);
  assert.throws(()=>pageData({nodes:[{data:[{initial:99}]}]},'initial'),/资料无效/);
  assert.throws(()=>pageData({nodes:[]},'initial'),/格式已变化/);
});
