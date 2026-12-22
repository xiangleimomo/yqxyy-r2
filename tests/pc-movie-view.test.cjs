const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const guard=require('../js/web-embed-guard.js');
const code=fs.readFileSync(require('node:path').join(__dirname,'../js/movies.js'),'utf8');
const embed=(path,label='配置嵌入')=>({url:'https://player.example.test/'+path,label,embedded:true});
const fixture=(options={})=>{
 const frames=[],navCalls=[],menus=[],requests=[];
 class Element{
  constructor(tag){this.tag=tag;this.attrs={};this.children=[];this.dataset={};this.classList={add(){},remove(){},toggle(){}};this.isConnected=true;}
  append(...items){this.children.push(...items)}
  replaceChildren(...items){this.children=items}
  after(){} remove(){this.isConnected=false}
  setAttribute(k,v){this.attrs[k]=v}
  removeAttribute(k){delete this.attrs[k]}
  addEventListener(){} load(){} pause(){} canPlayType(){return ''}
  closest(){return stage}
  querySelector(s){return s===':scope > button'?this.children.find(c=>c.tag==='button'):null}
 }
 const stage=new Element('stage'),player=new Element('video'),status=new Element('status'),root=new Element('root');
 root.querySelector=s=>s==='video'?player:s==='.movie-watch-frame'?stage:null;
 const document={createElement(tag){const el=new Element(tag);if(tag==='iframe')frames.push(el);return el},getElementById:()=>status};
 const window={location:{origin:'https://site.example.test'},SFWebEmbedGuard:{...guard,strictMode:()=>false,addControls(){}},MediaShelf:{bindCards(){},bindPlayer(){},record(){}},addEventListener(){},removeEventListener(){}};
 const navigator={userAgent:options.ua||'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0',userAgentData:{mobile:!!options.mobile},platform:'Win32'};
 const ctx=vm.createContext({window,navigator,document,URL,location:{hash:'#/movie/film',href:'https://site.example.test/#/movie/film'},localStorage:{getItem:()=>null},setTimeout:()=>1,clearTimeout(){},fetch:async(...a)=>{requests.push(a);throw Error('Unexpected request')}});
 vm.runInContext(code,ctx);
 const c=window.MovieClassroom;
 const movie={id:'film',title:'Film',titleZh:'影片',tmdbId:42,mediaType:options.tv?'tv':'movie',embeddedSources:[embed('configured'),embed('backup','备用嵌入')],directSources:[],...options.movie};
 const group={id:'group',films:[['film','Film','影片']],dynamicCategory:options.category||'animated',dynamicTv:!!options.tv};
 const library={series:[group],playableById:new Map([['film',movie]])};
 c.getLibrary=async()=>library;c.buildLibrary=async()=>library;c.episodeNavigation=async()=>({rows:[{id:'film',season_number:1}],prev:null,next:null});
 c.attachEpisodeNavigation=(...args)=>navCalls.push(args);
 c.attachSourceMenu=(stage,menu)=>menus.push(menu);
 c.attachMovieControls=()=>{};c.attachDirectPoster=()=>{};
 if(options.bridge)window.YQXMovieHandoff={postMessage(){}};
 if(options.lesson)c.movieLesson={id:'film',route:'#/movie/film',pack:{media:{segment_start_ms:0}},back:'#/video-study'};
 const app={el:()=>root,escapeHtml:String};
 return {c,movie,group,app,frames,navCalls,menus,requests,player,stage,root,render:(choice,transport,source,classic,compat)=>c.renderWatch(app,'film',choice,transport,source,classic,compat)};
};
test('PC movie, documentary, and TV episode use configured classic embed by default',async()=>{
 for(const options of [{category:'animated'},{category:'documentary'},{category:'kids',tv:true,movie:{directRuleMetadata:{season_number:2,episode_number:3}}}]){
  const f=fixture(options);await f.render();
  assert.equal(f.frames.length,1);assert.equal(f.frames[0].src,'https://player.example.test/configured');
  assert.equal(f.frames[0].attrs.sandbox,'allow-scripts allow-same-origin');
  assert.equal(f.c.movieStudyContext,undefined);
  assert.equal(f.requests.length,0);
  if(options.tv)assert.equal(f.navCalls.length,1);
  assert.ok(f.menus[0].children.some(b=>b.textContent==='备用嵌入'));
 }
});
test('PC preserves explicit dub sources, including preference, deduplication and invalid URL rejection',async()=>{
 const f=fixture({movie:{originalEmbedSources:[embed('dub1','DUB HD-1'),embed('dub2','DUB HD-2'),embed('dub2','DUB duplicate'),{url:'http://bad.test/',label:'DUB invalid'}],directSources:[{url:'https://media.example.test/video.mp4'}]}});
 await f.render();assert.equal(f.frames[0].src,'https://player.example.test/dub2');
 assert.equal(f.menus[0].children.filter(b=>b.tag==='button').length,2);
 const invalid=fixture({movie:{originalEmbedSources:[{url:'http://example.test/','label':'DUB invalid'}]}});
 await invalid.render();assert.equal(invalid.frames.length,0);assert.match(invalid.root.innerHTML,/暂无可用/);
});
test('PC switches embed source, preserves sandbox for new sources, and uses explicit compatibility only for the exact source',async()=>{
 const f=fixture();await f.render('provider-1','embed-only',null,false,'https://player.example.test/configured');
 assert.equal(f.frames[0].src,'https://player.example.test/backup');assert.ok(f.frames[0].attrs.sandbox);
 await f.render('provider-0','embed-only',null,false,'https://player.example.test/configured');
 assert.equal(f.frames[1].attrs.sandbox,undefined);assert.match(f.frames[1].attrs.allow,/camera 'none'/);
});
test('PC direct-only titles retain ordinary video player, never start local extraction',async()=>{
 const f=fixture({movie:{embeddedSources:[],directSources:[{url:'https://media.example.test/video.mp4',label:'已配置视频'}]}});await f.render();
 assert.equal(f.frames.length,0);assert.equal(f.player.src,'https://media.example.test/video.mp4');assert.equal(f.requests.length,0);
});
test('explicit PC lessons and Android lessons retain study workspace; Android ordinary playback stays separate',async()=>{
 const pc=fixture({lesson:true});await pc.render('provider-2','embed-only');assert.equal(pc.frames[0].src,'/assets/video-study/?embed=1&movie=1');assert.ok(pc.c.movieStudyContext.lessonPack);
 const androidLesson=fixture({ua:'Android YQXYYAndroid/1.8.38',bridge:true,lesson:true});await androidLesson.render('provider-2','embed-only');assert.equal(androidLesson.frames[0].src,'/assets/video-study/?embed=1&movie=1');assert.ok(androidLesson.c.movieStudyContext.lessonPack);
 const android=fixture({ua:'Android YQXYYAndroid/1.8.38'});await android.render();assert.ok(android.frames[0].src.startsWith('https://'));assert.equal(android.frames[0].attrs.sandbox,undefined);
});
test('PC rejected URLs and movie-only historical episode default fail closed',async()=>{
 const f=fixture({tv:true,movie:{embeddedSources:[{url:'https://ads.doubleclick.net/watch',label:'Ad'}],embedUrl:'https://dulo.mov/watch/movie/42'}});
 await f.render();assert.equal(f.frames.length,0);assert.match(f.root.innerHTML,/暂无可用/);
});
test('aggregate hub keeps the same explicit compatibility controls and guarded default',()=>{
 const hub=fs.readFileSync(require('node:path').join(__dirname,'../js/movie-hub.js'),'utf8');
 assert.match(hub,/const select=\(provider,compatibility=false\)=>/);
 assert.match(hub,/compatibility:compatibility===true/);
 assert.match(hub,/onCompatibility:enabled=>select\(provider,enabled\)/);
 assert.match(hub,/onclick=\(\)=>select\(embeds.find/);
});
