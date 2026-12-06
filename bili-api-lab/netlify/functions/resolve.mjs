// Independent diagnostic API. Only the selected test video, no media proxy or credentials.
const SAMPLE="BV1u1pq62EMv";
const json=(data,status=200)=>Response.json(data,{status,headers:{"cache-control":"no-store"}});
const list=x=>Array.isArray(x)?x:[];
function url(value,media=false){try{const u=new URL(String(value||"").replace(/^\/\//,"https://"));if(u.protocol!=="https:"||u.username||u.password||u.port)return null;if(media&&!/(^|\.)bilivideo\.(com|cn)$/.test(u.hostname))return null;if(!media&&!/(^|\.)(hdslb\.com|bilibili\.com|bilivideo\.com|bilivideo\.cn)$/.test(u.hostname))return null;return u.href}catch{return null}}
const stream=x=>url(x?.baseUrl||x?.base_url||x?.url,true);
const blocked=x=>x?.restricted||[401,403,412,429].includes(x?.http)||[-101,-104,-403,-404,-412,-352].includes(x?.code);
async function request(fetcher,path,params){const u=new URL("https://api.bilibili.com"+path);for(const [k,v] of Object.entries(params))u.searchParams.set(k,String(v));try{const r=await fetcher(u,{headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(8000)});if(!r.ok)return {ok:false,http:r.status,message:"HTTP "+r.status};const j=await r.json();if(j.code!==0)return{ok:false,http:r.status,code:j.code,message:"B站代码 "+j.code+" "+String(j.message||"").slice(0,140)};return{ok:true,http:r.status,data:j.data,message:"HTTP "+r.status+"，B站代码 0"}}catch(e){return{ok:false,message:"请求失败："+String(e.message).slice(0,140)}}}
function record(steps,stage,r){const {ok,http,code,message}=r;steps.push({stage,ok,http,code,message})}
export async function resolveSample(fetcher=fetch){const steps=[];const output={bvid:SAMPLE,source:null,tracks:[],steps};
 const view=await request(fetcher,"/x/web-interface/view",{bvid:SAMPLE});record(steps,"视频信息",view);if(!view.ok)return output;
 const m=view.data||{};output.title=m.title||SAMPLE;const page=m.pages?.[0];output.cid=page?.cid;
 if(!page?.cid||Number(m.state||0)!==0||m.is_upower_exclusive||Number(m.rights?.pay||0)||Number(m.rights?.ugc_pay||0)){steps.push({stage:"资源检查",ok:false,message:"无可用分P或资源受限，停止"});return output}
 const ids={bvid:SAMPLE,cid:page.cid};
 const d=await request(fetcher,"/x/player/playurl",{...ids,qn:32,fnval:16,fnver:0,fourk:0});record(steps,"DASH",d);
 if(blocked(d)){steps.push({stage:"播放流",ok:false,message:"上游限制请求，不重试或更换方式规避"});return output}
 if(d.ok&&(Number(d.data?.is_preview||0)||d.data?.is_preview===true)){steps.push({stage:"播放流",ok:false,message:"受限预览，停止"});return output}
 const dash=d.data?.dash;
 if(dash){const video=list(dash.video),audio=list(dash.audio);const v=video.filter(x=>/^avc[13]/i.test(x.codecs||"")&&Number(x.id)<=32&&stream(x)).sort((a,b)=>b.id-a.id)[0];const a=audio.find(x=>/^mp4a/i.test(x.codecs||"")&&stream(x));steps.push({stage:"轨道筛选",ok:!!(v&&a),message:"视频轨 "+video.length+"，音频轨 "+audio.length+"；兼容且通过地址校验："+(v&&a?"是":"否")});if(v&&a)output.source={type:"dash",video:stream(v),audio:stream(a)}}
 if(!output.source&&d.ok){const a=list(d.data?.durl);if(a.length===1&&stream(a[0]))output.source={type:"mp4",video:stream(a[0])}}
 if(!output.source&&d.ok){const f=await request(fetcher,"/x/player/playurl",{...ids,qn:32,fnval:1,fnver:0,fourk:0});record(steps,"MP4",f);if(blocked(f))return output;const a=list(f.data?.durl);if(f.ok&&!f.data?.is_preview&&a.length===1&&stream(a[0]))output.source={type:"mp4",video:stream(a[0])}}
 const sub=await request(fetcher,"/x/player/v2",ids);record(steps,"字幕",sub);output.tracks=list(sub.data?.subtitle?.subtitles).map(s=>({language:s.lan,label:s.lan_doc,url:url(s.subtitle_url)})).filter(s=>s.url);
 steps.push({stage:"结果",ok:!!output.source,message:output.source?"取得候选地址，尚未验证实际播放":"未取得兼容媒体地址"});return output;
}
export default async function handler(req){if(req.method!=="GET")return json({error:"Method not allowed"},405);const u=new URL(req.url);if(u.searchParams.get("bvid")!==SAMPLE)return json({error:"实验阶段仅支持 "+SAMPLE},400);return json(await resolveSample())}
export const config={rateLimit:{action:"rate_limit",aggregateBy:["ip"],windowSize:60,windowLimit:10}};
