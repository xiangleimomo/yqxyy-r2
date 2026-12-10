import {intake,isHash,PREFIX,sourceRecord} from './protocol.mjs';
import {sourceTask,makeManifest,sha,isPone,boundedText} from './source-protocol.mjs';
import {submitOwnedBook,reviewBook} from './owned-books.mjs';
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
   if(!r.ok)return json({error:'登录已失效'},401);
   const user=await r.json();
   const text=await boundedText(new Response(req.body,{headers:req.headers}),4*1024*1024);
   const d=JSON.parse(text);
   if(d.action==='submit_owned_book')return json(await submitOwnedBook({env,fetcher,store,user,authorization,request:d.request}));
   if(user.app_metadata?.site_admin!==true)return json({error:'仅管理员可提交内容'},403);
   if(d.action==='review_book')return json(await reviewBook({env,fetcher,store,user,request:d.request}));
   if(d.action==='status'){
    if(!isHash(d.id))throw Error('Invalid request ID');
    const raw=await store.get(PREFIX+'receipts/'+d.id+'.json');
    return json({status:raw?JSON.parse(raw).status:'queued',receipt:raw?JSON.parse(raw):null});
   }
   if(d.action==='list_sources'){
    const keys=await store.list('source'),rows=[];
    for(const key of keys.slice(-100)){const raw=await store.get(key);if(raw!==null)rows.push({...sourceRecord(JSON.parse(raw)),stage:'pending'})}
    return json({tasks:rows});
   }
   if(d.action==='submit_source'){
    const task=sourceTask(d.payload);
    const v=task.meta.video;
    if(v.type==='bilibili'&&task.meta.course_id!=='vs-bili-'+v.bvid.toLowerCase()+'-p'+v.p)throw Error('BV+分P必须使用唯一课程ID');
    if(v.type==='movie'){
     const index=await fetcher('https://pub-bf9dac62ea094bcdae4eca9e743f9b61.r2.dev/data/movie-library/v2/index.json',{signal:AbortSignal.timeout(20000),cache:'no-store'});
     const data=JSON.parse(await boundedText(index,8*1024*1024));
     if(data.schemaVersion!==2||!data.rows?.some(x=>x.id===v.movie_resource_id&&x.media_type==='movie'&&x.published===true))throw Error('电影尚未在R2正式目录上架');
     if(task.meta.course_id!=='vs-film-tmdb'+v.movie_resource_id.slice('tmdb-movie-'.length))throw Error('电影原始素材须使用唯一电影课程ID');
    }
    const key=PREFIX+'source/'+task.task_id+'.json',prior=await store.get(key);
    if(prior!==null)return json({task:sourceRecord(JSON.parse(prior)),already_exists:true,status:'queued'});
    async function putPone(body,name){
     for(const ext of ['json','txt']){
      const form=new FormData();form.append('files[]',new Blob([body],{type:ext==='json'?'application/json':'text/plain'}),name+'.'+ext);
      try{
       const r=await fetcher('https://pone.rs/upload',{method:'POST',body:form,signal:AbortSignal.timeout(18000),redirect:'error'});
       if(!r.ok)continue;const data=await r.json(),url=data.files?.[0]?.url;
       if(data.success&&data.files?.length===1&&isPone(url)&&await boundedText(await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(12000)}))===body)return url;
      }catch{}
     }
     throw Error('Pone素材上传或读回失败');
    }
    const en=await putPone(JSON.stringify(task.tracks.en),'en'),zh=task.tracks.zh?await putPone(JSON.stringify(task.tracks.zh),'zh'):null;
    const manifest=JSON.stringify(makeManifest(task,{en,zh})),source_url=await putPone(manifest,'source');
    const result=await intake(store,'source',{authorized:true,task_id:task.task_id,course_id:task.meta.course_id,title_zh:task.meta.title_zh,source_url,source_sha256:sha(manifest),en_count:task.tracks.en.cues.length,zh_count:task.tracks.zh?.cues.length||0});
    return json({task:result.record,already_exists:result.already_exists,status:'queued'});
   }
   if(d.action==='submit_public'){
    if(!['reading','announcement'].includes(d.kind))return json({error:'不支持的公开内容类别'},400);
    const result=await intake(store,d.kind,d.request);
    return json({request_id:result.id,status:'queued',already_exists:result.already_exists});
   }
   if(d.action!=='submit_movie')return json({error:'不支持的管理操作'},400);
   // New film metadata is explicitly authorized for public storage; no user identity,
   // private draft data, cookies, or credentials are persisted.
   const result=await intake(store,'movie',d.request);
   return json({request_id:result.id,status:'queued',already_exists:result.already_exists});
  }catch(e){return json({error:String(e.message||'提交失败').replace(/https?:\/\/\S+/g,'[地址]').slice(0,180)},400)}
 };
}
