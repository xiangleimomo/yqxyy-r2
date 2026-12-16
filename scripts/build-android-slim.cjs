// APK-only site preparation. The published website and R2 are not modified.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const root = path.resolve(__dirname, '..');
cp.execFileSync(process.execPath,[path.join(root,'scripts/build-static.cjs')],{stdio:'inherit'});
const dist = path.join(root,'dist');
const dest = path.join(root,'android/app/src/main/assets/site');
fs.rmSync(dest,{recursive:true,force:true});
fs.cpSync(dist,dest,{recursive:true});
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
for(const file of ['js/app.js','index.html']){
  const content=fs.readFileSync(path.join(dest,file),'utf8');
  if(['EpisodeGames','data-go="games"','arcade/index','episode-games.js','mobile-games.js'].some(marker=>content.includes(marker)))
    throw new Error('Residual game entry: '+file);
}
cp.execFileSync(process.execPath,['--check',path.join(dest,'js/app.js')],{stdio:'inherit'});
console.log('APK-only game-free website prepared.');
