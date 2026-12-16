import { simplifyLyrics } from './chinese.js';
export function parseLRC(text='') {
  const offset=Number(text.match(/\[offset:([+-]?\d+)\]/i)?.[1]||0)/1000, lines=[];
  for(const raw of String(text).slice(0,200000).split(/\r?\n/)) {
    const stamps=[...raw.matchAll(/\[(\d+):(\d{2})(?:\.(\d{1,3}))?\]/g)];
    const content=raw.replace(/\[[^\]]*\]/g,'').trim();
    for(const m of stamps)lines.push({time:Number(m[1])*60+Number(m[2])+Number('0.'+(m[3]||'0'))+offset,text:content});
  }
  return lines.sort((a,b)=>a.time-b.time);
}
export function lyricIndex(lines,time) { let i=-1;for(let n=0;n<lines.length&&lines[n].time<=time;n++)i=n;return i; }
const cache=new Map(),inflight=new Map();
export function getLyrics(track,duration,fetcher=fetch) {
  if(track.metadata?.lyrics) return Promise.resolve(simplifyLyrics({syncedLyrics:track.metadata.lyrics,plainLyrics:track.metadata.lyrics,provider:'自己保存的歌词'}));
  const params=new URLSearchParams({title:track.title,artist:track.creator||''});
  if(duration>=1&&duration<=86400)params.set('duration',String(Math.round(duration)));
  const key=params.toString();if(cache.has(key))return Promise.resolve(cache.get(key));if(inflight.has(key))return inflight.get(key);
  const task=(async()=>{
    if(!track.creator)throw Error('请先补齐歌手信息，或编辑歌曲导入 LRC 歌词。');
    const r=await fetcher(`/.netlify/functions/shiguang-lyrics?${params}`,{signal:AbortSignal.timeout(30000)});
    const data=simplifyLyrics(await r.json());if(!r.ok)throw Error(data.error||'歌词暂时不可用，可编辑歌曲导入 LRC 文件。');
    cache.set(key,data);if(cache.size>50)cache.delete(cache.keys().next().value);return data;
  })();inflight.set(key,task);task.finally(()=>inflight.delete(key)).catch(()=>{});return task;
}
