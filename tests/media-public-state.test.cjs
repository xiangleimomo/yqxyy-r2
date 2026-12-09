const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
test('local public shelf state is ready before remote bookmarks and remote requests coalesce',async()=>{
 let calls=0,finish;const pending=new Promise(r=>finish=r);
 const window={SFCloud:{user:{id:'u'},client:{from(){const q={select(){return q},eq(){return q},then(resolve){calls++;return pending.then(resolve)}};return q}}}};
 vm.runInNewContext(fs.readFileSync('js/media-shelf.js','utf8'),{window,localStorage:{getItem:()=>null},console});
 const app={storage:()=>({})},a=window.MediaShelf.states(app),b=window.MediaShelf.states(app);
 assert.equal((await window.MediaShelf.states(app,{localOnly:true})).size,0);
 assert.equal(calls,1);finish({data:[{book_id:'film-test',last_read_at:'2026-12-09'}],error:null});
 assert.equal((await a).has('film-test'),true);assert.equal((await b).has('film-test'),true);
 await window.MediaShelf.states(app);assert.equal(calls,1);
});
