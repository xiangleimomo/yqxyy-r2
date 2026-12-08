// VSub adapter for the public go-bili-jimaku response format.
// The public userscript uses a selected jimakuId; no verified BV-only search API is assumed.
const json=(data,status=200)=>Response.json(data,{status,headers:{"cache-control":"no-store"}});
export default async function handler(req){
 if(req.method!=="GET")return json({error:"仅支持 GET"},405);
 const u=new URL(req.url),bvid=u.searchParams.get("bvid")||"",p=Number(u.searchParams.get("p")||1),lan=u.searchParams.get("lan")||"en-US",jimakuId=u.searchParams.get("jimakuId")||"";
 if(!/^BV[0-9A-Za-z]{10}$/.test(bvid)||!Number.isSafeInteger(p)||p<1||p>1000)return json({error:"BV号或分P无效"},400);
 if(!/^[A-Za-z0-9_-]{1,80}$/.test(jimakuId))return json({error:"请先在 VSub 页面选定字幕记录并填写 jimakuId；目前未确认公开的 BV 自动检索接口",requiresJimakuId:true,vsubUrl:"https://vsub.cn/jimaku/bilijimaku"},400);
 if(!/^[A-Za-z0-9_-]{2,20}$/.test(lan))return json({error:"字幕语言代码无效"},400);
 const target=new URL("https://vsub.cn/jimaku-api/getJimaku");
 for(const [k,v] of Object.entries({bvid,lan,jimakuId}))target.searchParams.set(k,v);
 try{
  const r=await fetch(target,{headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error("VSub HTTP "+r.status);
  const d=await r.json();
  if(Number(d.code)!==200||!Array.isArray(d.data?.detail))return json({error:String(d.message||"VSub 未返回可用字幕"),providerCode:d.code??null},502);
  const cues=d.data.detail.map(x=>({from:Number(x.s),to:Number(x.e),content:String(x.t||"")})).filter(x=>Number.isFinite(x.from)&&Number.isFinite(x.to)&&x.from>=0&&x.to>x.from&&x.content).slice(0,20000);
  if(!cues.length)throw Error("VSub 字幕正文为空或格式不受支持");
  return json({provider:"VSub",bvid,p,lan,jimakuId,title:String(d.data.title||""),cues});
 }catch(e){return json({error:String(e.message||e).slice(0,240)},502)}
}
export const config={rateLimit:{action:"rate_limit",aggregateBy:["ip"],windowSize:60,windowLimit:10}};