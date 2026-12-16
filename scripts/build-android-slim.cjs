// APK-only site preparation. The published website and R2 are not modified.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const root = path.resolve(__dirname, '..');
cp.execFileSync(process.execPath,[path.join(root,'scripts/build-static.cjs')],{stdio:'inherit'});
const dist = path.join(root,'dist');
const dest = path.join(root,'android/app/src/main/assets/site');
fs.rmSync(dest,{recursive:true,force:true});
// Runtime allowlist; source-lab is shared core only, not experimental UI.
fs.mkdirSync(dest,{recursive:true});
const roots=['index.html','assets','css','js','shiguang'];
const runtimeExt=/[.](?:html|js|mjs|css|json|png|jpe?g|webp|gif|avif|svg|ico|woff2?|ttf|otf|mp3|m4a|mp4|vtt|srt|wasm|pdf|txt)$/i;
for(const name of roots){
  fs.cpSync(path.join(dist,name),path.join(dest,name),{recursive:true,filter:src=>{
    if(fs.statSync(src).isDirectory())return true;
    const filename=path.basename(src);
    return !/[.](?:test|spec)[.]/.test(filename) &&
      (runtimeExt.test(filename)||/^(?:LICENSE|NOTICE|COPYING)(?:[.]md)?$/i.test(filename)||src.includes(path.sep+'vendor'+path.sep)&&filename==='README.md');
  }});
}
fs.mkdirSync(path.join(dest,'source-lab'),{recursive:true});
fs.copyFileSync(path.join(dist,'source-lab/core.js'),path.join(dest,'source-lab/core.js'));
function change(file, pairs){
  const p=path.join(dest,file);let content=fs.readFileSync(p,'utf8');
  for(const [from,to] of pairs){
    if(!content.includes(from))throw new Error('Unexpected source: '+file+' '+from);
    content=content.split(from).join(to);
  }
  fs.writeFileSync(p,content);
}
change('js/app.js', [
  [
    "const vocab=tab==='words'||tab==='games';",
    "const vocab=tab==='words';"
  ],
  [
    "${(ep.modules?.words || ep.modules?.vocabulary)?'<button class=\"module-card\" data-go=\"games\">🎮<b>Games</b><span>游戏</span></button>':''}",
    ""
  ],
  [
    "['words','games']",
    "['words']"
  ],
  [
    "['listenRead','words','quiz','games']",
    "['listenRead','words','quiz']"
  ],
  [
    "    if(ep.modules?.words || ep.modules?.vocabulary) tabs.push('games');\n",
    ""
  ],
  [
    ",games:'Games 词汇游戏'",
    ""
  ],
  [
    "    if(tab==='games') return EpisodeGames.panel(d);\n",
    ""
  ],
  [
    ",['games','游戏']",
    ""
  ],
  [
    "  if(tab==='games') EpisodeGames.bind(root,d);\n",
    ""
  ],
  [
    "    EpisodeGames.refreshAll();\n",
    ""
  ],
  [
    "<div><b>−2</b><span>开始或重玩 1 局 Games</span></div>",
    ""
  ],
  [
    "游戏积分不足时不能开始。",
    ""
  ]
]);
change('index.html', [
  [
    "  <link rel=\"stylesheet\" href=\"css/mobile-games.css?v=20261009-1\" />\n",
    ""
  ],
  [
    " · Games",
    ""
  ],
  [
    "  <script defer src=\"js/episode-games.js?v=20261009-6\"></script>\n",
    ""
  ],
  [
    "  <script defer src=\"js/mobile-games.js?v=20261209-private-2\"></script>\n",
    ""
  ]
]);
for(const file of ['arcade','js/episode-games.js','js/mobile-games.js','css/mobile-games.css']){
  fs.rmSync(path.join(dest,file),{recursive:true,force:true});
}
// Keep the shared provider core, but no experimental pages, test assets or server scripts.
const sourceCore=fs.readFileSync(path.join(dest,'source-lab/core.js'));
fs.rmSync(path.join(dest,'source-lab'),{recursive:true,force:true});
fs.mkdirSync(path.join(dest,'source-lab'),{recursive:true});
fs.writeFileSync(path.join(dest,'source-lab/core.js'),sourceCore);
// Retain third-party licensing notices in the distributable.
for(const name of ['LICENSE','README.md']){
  const src=path.join(root,'source-lab',name);
  if(fs.existsSync(src)&&name==='LICENSE')fs.copyFileSync(src,path.join(dest,'source-lab',name));
}
for(const dir of ['assets/bili-cc-lab','assets/covers/pdf-reading-test.jpg','assets/subtitles/inside-out-1.en.vtt']){
  // Do not remove sample cover/subtitle unless reference graph confirms it is unused.
  if(dir==='assets/bili-cc-lab')fs.rmSync(path.join(dest,dir),{recursive:true,force:true});
}
function pruneTests(dir){
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    const full=path.join(dir,entry.name);
    if(entry.isDirectory())pruneTests(full);
    else if(/[.]test[.](?:js|cjs|mjs)$/.test(entry.name))fs.rmSync(full);
  }
}
pruneTests(dest);
// Only remove artwork with an exact verified manifest and matching source hash.
const manifest=process.env.APK_ARTWORK_MANIFEST;
if(manifest){
  const crypto=require('node:crypto');
  const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
  for(const item of JSON.parse(fs.readFileSync(manifest,'utf8'))){
    if(typeof item.path!=='string'||! /^(assets\/covers\/|shiguang\/assets\/reference\/)/.test(item.path)||
       item.path.split('/').some(x=>!x||x==='.'||x==='..')||
       ! /[.](png|jpe?g|webp)$/i.test(item.path)||
       item.key!=='data/app-assets/v1/'+item.path+'.webp'||!/^[a-f0-9]{64}$/.test(item.sha256))
      throw new Error('Invalid artwork manifest entry');
    const file=path.join(dest,item.path);
    if(sha(fs.readFileSync(file))!==item.source_sha256)throw new Error('Artwork changed since verification: '+item.path);
    fs.rmSync(file);
  }
}
for(const file of ['js/app.js','index.html']){
  const content=fs.readFileSync(path.join(dest,file),'utf8');
  if(['EpisodeGames','data-go="games"','arcade/index','episode-games.js','mobile-games.js'].some(marker=>content.includes(marker)))
    throw new Error('Residual game entry: '+file);
}
cp.execFileSync(process.execPath,['--check',path.join(dest,'js/app.js')],{stdio:'inherit'});

// Strip Bilibili login and CC buttons and their handlers in the APK snapshot.
// Keep the HLS runtime subtitle support, imported course subtitles and manual file input.
const vsHtml=path.join(dest,'assets/video-study/index.html');
let html=fs.readFileSync(vsHtml,'utf8');
html=html.replace(/<button id="(?:nativeLogin|nativeLogout|fetchBiliCC|fetchVsub)"[^>]*>[^<]*<\/button>/g,'');
fs.writeFileSync(vsHtml,html);
const vsJs=path.join(dest,'assets/video-study/v1-app.js');
let vs=fs.readFileSync(vsJs,'utf8');
vs=vs.replace(',nativeLogin=$("nativeLogin")','').replace(',nativeLogout=$("nativeLogout")','');
vs=vs.replace(/(?:if\(nativeLogin\))?nativeLogin[.]hidden=true;/g,'').replace(/(?:if\(nativeLogout\))?nativeLogout[.]hidden=true;/g,'');
const loginStart=vs.indexOf('if(nativeBridge){nativeLogin.onclick=');
const bridgeStart=vs.indexOf('nativeBridge.onmessage=',loginStart);
if(loginStart<0||bridgeStart<0)throw Error('Native login bridge changed');
vs=vs.slice(0,loginStart)+'if(nativeBridge){'+vs.slice(bridgeStart);
const eventStart=vs.indexOf('if(d.event==="login_required")');
const eventEnd=vs.indexOf('else if(d.event==="source")',eventStart);
if(eventStart<0||eventEnd<0)throw Error('Native login events changed');
vs=vs.slice(0,eventStart)+'if(d.event==="guest_mode"){nativeIdentity="游客模式";nativeLabel()}'+vs.slice(eventEnd);
vs=vs.replace(/^async function (?:fetchBiliSubtitles|fetchVsub)\(\).*\n/gm,'');
vs=vs.replace('$("fetchBiliCC").onclick=()=>fetchBiliSubtitles().catch(e=>notify(e.message));','').replace('$("fetchVsub").onclick=()=>fetchVsub().catch(e=>notify(e.message));','');
if(/nativeLogin|nativeLogout|fetchBiliSubtitles|fetchVsub\(/.test(vs))throw Error('Residual Bilibili login or subtitle collector');
fs.writeFileSync(vsJs,vs);
cp.execFileSync(process.execPath,['--check',vsJs],{stdio:'inherit'});
// Video-study content administration belongs to dot or the full website.
const catPath=path.join(dest,'js/video-study-catalog.js');
let cat=fs.readFileSync(catPath,'utf8');
let start=cat.indexOf(' async function admin(app){');
if(start<0)throw Error('Admin route changed');
// The website's full admin implementation stays on GitHub; the APK route is blocked.
const adminEnd=cat.indexOf(' return {render,groups,',start);
if(adminEnd<start)throw Error('Admin function boundary changed');
cat=cat.slice(0,start)+' async function admin(app){app.el().textContent="视频精学课程统一由 dot 制作发布；管理请使用网页版。";}\n'+cat.slice(adminEnd);
fs.writeFileSync(catPath,cat);
cp.execFileSync(process.execPath,['--check',catPath],{stdio:'inherit'});


// Remove development entry points and replace oversized announcement icon during CI.
for(const name of ['index.html','js/mobile-app.js']){
 const file=path.join(dest,name);let body=fs.readFileSync(file,'utf8');
 body=body.replace(/<a[^>]*href="\/source-lab\/"[\s\S]*?<\/a>/g,'');
 if(name==='js/mobile-app.js')body=body.replace(/<a href="#\/video-study\/admin">[^<]*<span>视频精学管理<\/span>›<\/a>/g,'');
 fs.writeFileSync(file,body);
 if(name.endsWith('.js'))cp.execFileSync(process.execPath,['--check',file],{stdio:'inherit'});
}
const optimizedIcon=process.env.APK_ANNOUNCEMENT_ICON;
if(optimizedIcon)fs.copyFileSync(optimizedIcon,path.join(dest,'assets/icons/announcements.png'));

console.log('APK-only slim website prepared.');
