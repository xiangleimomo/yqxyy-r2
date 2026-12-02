'use strict';
const fs=require('node:fs');
const path=require('node:path');
(async()=>{
  const asset=path.join(__dirname,'../android-tv/app/src/main/assets/tv-config.json');
  const cfg=JSON.parse(fs.readFileSync(asset,'utf8'));
  const headers={apikey:cfg.key,Accept:'application/json'};
  if(cfg.key.startsWith('eyJ'))headers.Authorization='Bearer '+cfg.key;
  const root=cfg.url.replace(/\/$/,'')+'/rest/v1/';
  async function rows(table,query){
    const r=await fetch(root+table+'?'+query,{headers,signal:AbortSignal.timeout(15000)});
    if(!r.ok)throw new Error(table+' HTTP '+r.status);
    return r.json();
  }
  const rules=await rows('movie_direct_rule','select=enabled,movie_url,tv_url&id=eq.1');
  const rule=rules[0];
  if(!rule||rule.enabled!==true||
     !rule.movie_url?.startsWith('https://')||
     !rule.tv_url?.startsWith('https://')||
     !rule.movie_url.includes('{tmdbId}')||
     !rule.tv_url.includes('{tmdbId}')||
     !rule.tv_url.includes('{seasonNumber}')||
     !rule.tv_url.includes('{episodeNumber}'))
    throw new Error('Published direct playback rule is missing or invalid');
  let providers=[];
  try{providers=await rows('movie_source_providers','select=name,movie_url,tv_url&enabled=eq.true&order=sort_order.asc');}
  catch(e){console.warn('Optional web providers unavailable:',e.message);}
  const builtIns=[
    {name:'111Movies',movie_url:'https://111movies.net/movie/{tmdbId}',tv_url:'https://111movies.net/tv/{tmdbId}/{seasonNumber}/{episodeNumber}'},
    {name:'VidFast',movie_url:'https://vidfast.vc/movie/{tmdbId}?autoPlay=false&sub=en',tv_url:'https://vidfast.vc/tv/{tmdbId}/{seasonNumber}/{episodeNumber}?autoPlay=false&sub=en'},
    {name:'VidLink',movie_url:'https://vidlink.pro/movie/{tmdbId}',tv_url:'https://vidlink.pro/tv/{tmdbId}/{seasonNumber}/{episodeNumber}'},
    {name:'VidSrc',movie_url:'https://vidsrc.sh/embed/movie/{tmdbId}',tv_url:'https://vidsrc.sh/embed/tv/{tmdbId}/{seasonNumber}/{episodeNumber}'},
    {name:'VidCore',movie_url:'https://vidcore.org/embed/movie/{tmdbId}',tv_url:'https://vidcore.org/embed/tv/{tmdbId}/{seasonNumber}/{episodeNumber}'},
    {name:'VidRock',movie_url:'https://vidrock.net/movie/{tmdbId}',tv_url:'https://vidrock.net/tv/{tmdbId}/{seasonNumber}/{episodeNumber}'},
    {name:'2Embed',movie_url:'https://www.2embed.cc/embed/{tmdbId}',tv_url:'https://www.2embed.cc/embedtv/{tmdbId}&s={seasonNumber}&e={episodeNumber}'},
    {name:'AutoEmbed',movie_url:'https://autoembed.me/movie/tmdb/{tmdbId}',tv_url:'https://autoembed.me/tv/tmdb/{tmdbId}-{seasonNumber}-{episodeNumber}'}
  ];
  const seen=new Set(builtIns.map(p=>p.name+'|'+p.movie_url));
  const allProviders=[...builtIns,...providers.filter(p=>!seen.has(p.name+'|'+p.movie_url))];
  const output=path.join(__dirname,'../android-tv/app/src/main/assets/tv-direct-rule.json');
  fs.writeFileSync(output,JSON.stringify({enabled:true,movie_url:rule.movie_url,tv_url:rule.tv_url,providers:allProviders}));
  console.log('Bundled published direct playback rule:',rule.movie_url,rule.tv_url,'providers:',allProviders.length);
})().catch(e=>{console.error(e);process.exit(1);});
