const {test}=require('node:test'),assert=require('node:assert/strict');
test('R2 book relay reads unified shelf, respects hidden bundled and official IDs, never forwards credentials',async()=>{
 const download=(await import('../netlify/edge-functions/book-download.js')).default,original=global.fetch;let calls=[],status=200,hidden=[],rows=[],fail=false;
 global.fetch=async(url,options={})=>{calls.push({url:String(url),options});if(String(url).endsWith('/data/reading/v2/index.json'))return fail?new Response('',{status:503}):Response.json({schemaVersion:2,data:{rows,shelf:hidden.map(id=>({id,deleted:true}))}});return new Response(options.method==='HEAD'?null:'%PDF-test',{status,headers:{'content-type':'application/pdf','content-length':'9'}})};
 const request=(id,options={})=>new Request('https://site.test/book-download/'+id+'.pdf',options);
 try{
  let r=await download(request('pdf-reading-test',{headers:{range:'bytes=0-20',cookie:'private'}}));assert.equal(r.status,200);assert.equal(await r.text(),'%PDF-test');assert.equal(calls[1].url,'https://u.pone.rs/zkaylinz.pdf');assert.equal(calls[1].options.headers,undefined);
  rows=[{id:'new-book',source_url:'https://u.pone.rs/newbook.pdf'}];r=await download(request('new-book',{method:'HEAD'}));assert.equal(r.status,200);assert.equal(await r.text(),'');
  hidden=['pdf-reading-test','littlefox-c0006421'];assert.equal((await download(request('pdf-reading-test'))).status,404);assert.equal((await download(request('littlefox-c0006421'))).status,404);
  assert.equal((await download(request('unknown'))).status,404);assert.equal((await download(request('new-book',{method:'POST'}))).status,405);
  fail=true;assert.equal((await download(request('new-book'))).status,502);fail=false;status=206;assert.equal((await download(request('new-book'))).status,502);
  assert(!calls.some(x=>x.url.includes('supabase.co')));
 }finally{global.fetch=original}
});
