import {intake,isHash,PREFIX} from './protocol.mjs';
export function makeHandler({env,store,fetcher=fetch}){
 const allowed=new Set(['https://yqxxyy.netlify.app','https://yqxyy-r2.netlify.app','https://yqxyy.netlify.app']);
 return async req=>{
  const origin=req.headers.get('origin')||'',headers={'Cache-Control':'no-store','Vary':'Origin',...(allowed.has(origin)?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'}:{})};
  const json=(v,status=200)=>Response.json(v,{status,headers});
  if(origin&&!allowed.has(origin))return json({error:'请求来源无效'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return json({error:'仅支持管理员提交'},405);
  const authorization=req.headers.get('authorization')||'';
  if(!/^Bearer \S+$/.test(authorization))return json({error:'请登录'},401);
  try{
   const r=await fetcher(env('SUPABASE_URL')+'/auth/v1/user',{headers:{authorization,apikey:env('SUPABASE_ANON_KEY')},signal:AbortSignal.timeout(10000)});
   if(!r.ok||(await r.json()).app_metadata?.site_admin!==true)return json({error:'仅管理员可提交内容'},403);
   const text=await req.text();if(new TextEncoder().encode(text).length>512*1024)return json({error:'请求过大'},413);
   const d=JSON.parse(text);
   if(d.action==='status'){
    if(!isHash(d.id))throw Error('Invalid request ID');
    const raw=await store.get(PREFIX+'receipts/'+d.id+'.json');
    return json({status:raw?JSON.parse(raw).status:'queued',receipt:raw?JSON.parse(raw):null});
   }
   if(d.action!=='submit_movie')return json({error:'不支持的管理操作'},400);
   // New film metadata is explicitly authorized for public storage; no user identity,
   // private draft data, cookies, or credentials are persisted.
   const result=await intake(store,'movie',d.request);
   return json({request_id:result.id,status:'queued',already_exists:result.already_exists});
  }catch(e){return json({error:String(e.message||'提交失败').replace(/https?:\/\/\S+/g,'[地址]').slice(0,180)},400)}
 };
}
