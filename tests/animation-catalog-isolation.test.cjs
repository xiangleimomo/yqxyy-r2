const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('Little Fox all courses do not wait for the movie catalogue',async()=>{
 let calls=0;const window={MovieClassroom:{getLibrary:async()=>{calls++;return {series:[],playableById:new Map()}}}};
 const ctx={window,location:{hash:'#/home/all'},console};
 vm.runInNewContext(fs.readFileSync('js/media-shelf.js','utf8'),ctx);
 const media=window.MediaShelf;media.states=async()=>new Map();media.bindCards=()=>{};media.cards=(app,rows)=>rows.map(x=>x.id).join(',');
 const root={innerHTML:'',querySelectorAll:()=>[],querySelector:()=>null},app={el:()=>root,getJSON:async p=>{assert.equal(p,'data/series-list.json');return [{seriesId:'little-fox-test',title:'Test',level:1}]},isGuest:()=>true,isGuestRestrictedLevel:()=>false,escapeHtml:x=>x};
 await media.render(app,'animation',{mode:'all'});assert.equal(calls,0);assert.match(root.innerHTML,/little-fox-test/);
 await media.render(app,'animation',{mode:'direct'});assert.equal(calls,1);
});
