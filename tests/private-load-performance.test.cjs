const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function load(file,window,extra={}){vm.runInNewContext(fs.readFileSync('js/'+file,'utf8'),{window,console,...extra});}
test('family dashboard requests coalesce and reject old account responses',async()=>{
 let calls=0,finish=[];const window={SFCloud:{user:{id:'a'},client:{rpc(){calls++;return new Promise(r=>finish.push(r));}}}};
 load('family.js',window);const f=window.SFFamily,a=f.rpc('dashboard'),b=f.rpc('dashboard');assert.equal(calls,1);
 window.SFCloud.user={id:'b'};const c=f.rpc('dashboard');assert.equal(calls,2);
 finish[0]({data:{owner:'a'},error:null});finish[1]({data:{owner:'b'},error:null});
 const out=await Promise.allSettled([a,b,c]);assert.equal(out[0].status,'rejected');assert.equal(out[1].status,'rejected');assert.equal(out[2].value.owner,'b');
});
test('honors read-only requests share network work, not mutable rows, and do not refresh badge count',async()=>{
 let calls=0,refresh=0;const window={SFCloud:{user:{id:'u'},client:{rpc:async()=>{calls++;return {data:[{id:'badge'}],error:null};}}},UtilityCounts:{refreshHonors(){refresh++;}}};
 load('medals.js',window);const [a,b]=await Promise.all([window.SFMedals.rpc('available',{resource_key:'x'}),window.SFMedals.rpc('available',{resource_key:'x'})]);assert.equal(calls,1);assert.equal(refresh,0);a.push({id:'local'});assert.equal(b.length,1);
 await window.SFMedals.rpc('complete',{});assert.equal(refresh,1);
});
test('published announcements coalesce and cache; admin uses fresh data',async()=>{
 let calls=0;const window={SFCloud:{user:{id:'u'},client:{}}};load('announcements.js',window,{location:{hostname:'example.test'}});
 const api=window.SiteAnnouncements;api.liveRows=async(client,admin)=>{calls++;return [{id:'x',published:!admin}];};
 const [a,b]=await Promise.all([api.rows(),api.rows()]);assert.equal(calls,1);assert.equal(a[0].published,true);assert.equal(b[0].published,true);
 await api.rows();assert.equal(calls,1);assert.equal((await api.rows(true))[0].published,false);assert.equal(calls,2);
});
