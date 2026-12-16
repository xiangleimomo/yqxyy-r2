import { simplified } from '../../shiguang/js/chinese.js';
const clean=s=>simplified(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export function matches(track,title,artist,duration) {
  const artists=Array.isArray(track.artists)?track.artists.map(a=>a.name).join(' '):track.artistName;
  const seconds=track.duration>10000?track.duration/1000:track.duration;
  return clean(track.trackName||track.name)===clean(title)&&clean(artists)===clean(artist)&&(!duration||!seconds||Math.abs(seconds-duration)<=3);
}
const cooldown=new Map();
export async function handleLyricsRequest(req,{fetcher=fetch}={}) {
 const json=(d,status=200)=>Response.json(d,{status,headers:{'Cache-Control':status===200?'public, max-age=3600':'no-store'}});
 const q=new URL(req.url).searchParams,title=(q.get('title')||'').trim(),artist=(q.get('artist')||'').trim(),duration=Number(q.get('duration'))||0;
 if(req.method!=='GET'||!title||!artist||title.length>160||artist.length>120||duration<0||duration>86400)return json({error:'请先填写准确的歌名和歌手。'},400);
 async function read(url,provider) {
   if(Date.now()<(cooldown.get(provider)||0))throw Error('cooldown');
   const r=await fetcher(url,{headers:{'User-Agent':'ShiguangArchive/1.1 (https://shiguang-archive.netlify.app)'},signal:AbortSignal.timeout(6000)});
   if(r.status===429||r.status===503){cooldown.set(provider,Date.now()+Math.max(1,Number(r.headers.get('retry-after'))||60)*1000);throw Error('busy');}
   if(!r.ok)throw Error('unavailable');return r.json();
 }
 let plain=null;
 try {
   const p=new URLSearchParams({track_name:title,artist_name:artist});
   const records=await read('https://lrclib.net/api/search?'+p,'lrclib');
   const candidates=(Array.isArray(records)?records:[]).filter(t=>matches(t,title,artist,duration));
   const d=candidates.find(t=>t.syncedLyrics)||candidates[0];
   if(d?.instrumental)return json({instrumental:true,provider:'LRCLIB'});
   if(d?.syncedLyrics)return json({syncedLyrics:d.syncedLyrics.slice(0,150000),provider:'LRCLIB'});
   if(d?.plainLyrics)plain={plainLyrics:d.plainLyrics.slice(0,150000),provider:'LRCLIB'};
 }catch{}
 try {
   const p=new URLSearchParams({s:title+' '+artist,type:'1',limit:'20'});
   const d=await read('https://music.163.com/api/search/get?'+p,'netease');
   const track=d.result?.songs?.find(t=>matches(t,title,artist,duration));
   if(track&&Number.isSafeInteger(track.id)&&track.id>0){
     const l=await read(`https://music.163.com/api/song/lyric?id=${track.id}&lv=-1&kv=-1&tv=-1`,'netease');
     const text=l.lrc?.lyric;if(text&&/\[\d+:\d+/.test(text))return json({syncedLyrics:text.slice(0,150000),provider:'网易云音乐'});
   }
 }catch{}
 if(plain)return json(plain);
 try {const d=await read('https://api.lyrics.ovh/v1/'+encodeURIComponent(artist)+'/'+encodeURIComponent(title),'ovh');if(d.lyrics)return json({plainLyrics:String(d.lyrics).slice(0,150000),provider:'lyrics.ovh（普通歌词）'});}catch{}
 return json({error:'暂未匹配到歌词。可以编辑歌曲导入 LRC 文件或粘贴歌词，音乐仍可正常播放。'},404);
}
export default handleLyricsRequest;
