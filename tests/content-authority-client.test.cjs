const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const load=(context,path)=>vm.runInNewContext(fs.readFileSync(path,'utf8'),context);
test('public books use R2 and private ownership query is scoped to current user only',async()=>{
 const calls=[],window={ContentAdmin:{publicIndex:async kind=>{assert.equal(kind,'reading');return {data:{rows:[{id:'book-1',content_kind:'book',title:'A',source_url:'https://u.pone.rs/test.pdf'}],shelf:[{id:'hidden',deleted:true,sort_order:0}]}}}},STORYFOX_SUPABASE:{url:'https://example.test'},SFCloud:{user:{id:'u'},client:{from(t){calls.push(t);assert.equal(t,'book_ownership');return {select(){return {eq(k,v){assert.equal(k,'user_id');assert.equal(v,'u');return Promise.resolve({data:[{book_id:'book-1'}]})}}}}}}}};
 load({window,console},'js/books.js');const app={getJSON:async file=>file==='data/books.json'?[{id:'hidden',kind:'book'}]:[]};
 const rows=await window.BookReader.library(app);assert.equal(rows.length,1);assert.equal(rows[0].id,'book-1');assert.equal(rows[0].ownerId,undefined);assert.equal(calls.length,0);
 const privateRows=await window.BookReader.library(app,true);assert.equal(privateRows[0].ownerId,'u');assert.equal(calls.length,1);
});
test('announcements read R2 as guest and do not query any database',async()=>{
 const window={ContentAdmin:{publicIndex:async()=>({version:'a'.repeat(64),data:{rows:[{id:'public',published:true},{id:'draft',published:false}]}})}};
 load({window,location:{hostname:'site.test'},Date,console},'js/announcements.js');
 const rows=await window.SiteAnnouncements.rows();assert.equal(rows.length,1);assert.equal(rows[0].id,'public');
 await assert.rejects(()=>window.SiteAnnouncements.rows(true),/管理员/);
});
test('new public management submits queued requests, not Supabase content writes',()=>{
 for(const [file,re] of [['js/movie-library.js',/\.from\('movie_library'\)\.(?:upsert|delete|insert|update)/],['js/movie-source-admin.js',/\.from\('movie_(?:direct_rule|source_providers)'\)\.(?:upsert|delete|insert|update)/],['js/book-admin.js',/\.from\('story_book(?:s|_shelf)'\)/],['js/announcements.js',/\.from\('site_announcements'\)/],['js/video-study-catalog.js',/\.from\("video_study_(?:catalog|source_tasks)"\)/]])assert.doesNotMatch(fs.readFileSync(file,'utf8'),re,file);
 assert.match(fs.readFileSync('js/movie-library.js','utf8'),/ContentAdmin\.submitMovie/);
 assert.match(fs.readFileSync('assets/video-study/v1-storage.js','utf8'),/content-admin-inbox/);
});
