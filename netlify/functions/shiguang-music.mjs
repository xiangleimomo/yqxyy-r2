import { simplified } from '../../shiguang/js/chinese.js';
export async function handleMusicRequest(request, { fetcher = fetch } = {}) {
  const json = (data, status=200) => Response.json(data,{status,headers:{'Cache-Control':'public, max-age=300'}});
  const q=(new URL(request.url).searchParams.get('q')||'').trim();
  if(request.method!=='GET'||!q||q.length>160)return json({error:'请输入歌名或歌手，最多 160 字。'},400);
  try {
    const url=new URL('https://itunes.apple.com/search');url.search=new URLSearchParams({term:q,entity:'song',media:'music',country:'HK',limit:'15'});
    const r=await fetcher(url,{signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error();
    const d=await r.json();
    return json((d.results||[]).filter(t=>t.kind==='song').map(t=>({title:simplified(t.trackName).slice(0,160),artist:simplified(t.artistName).slice(0,120),album:simplified(t.collectionName).slice(0,160),cover:/^https:\/\//.test(t.artworkUrl100||'')?t.artworkUrl100:'',source:/^https:\/\/(music|itunes)\.apple\.com\//.test(t.trackViewUrl||'')?t.trackViewUrl:''})));
  } catch { return json({error:'音乐目录暂时无法连接，可继续上传并手动填写。'},502); }
}
export default handleMusicRequest;
