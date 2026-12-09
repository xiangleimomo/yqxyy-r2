import {sourceTask,makeManifest,sha,isPone,boundedText} from './protocol.mjs';
export function makeHandler({env,fetcher=fetch}){
 return async req=>{
  const origin=req.headers.get('origin')||'',allowed=['https://yqxxyy.netlify.app','https://yqxyy-r2.netlify.app','https://yqxyy.netlify.app'].includes(origin);
  const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',...(allowed?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'}:{})};
  const json=(body,status=200)=>Response.json(body,{status,headers});
  if(origin&&!allowed)return json({error:'请求来源无效'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return json({error:'仅支持素材上传'},405);
  const authorization=req.headers.get('authorization')||'',project=env('SUPABASE_URL'),apikey=env('SUPABASE_ANON_KEY');
  if(!/^Bearer \S+$/.test(authorization))return json({error:'请先登录'},401);
  const apiHeaders={authorization,apikey,'Content-Type':'application/json'};
  async function putPone(body,name){
   for(const ext of ['json','txt']){
    const form=new FormData();form.append('files[]',new Blob([body],{type:ext==='json'?'application/json':'text/plain'}),name+'.'+ext);
    try{
     const r=await fetcher('https://pone.rs/upload',{method:'POST',body:form,signal:AbortSignal.timeout(18000),redirect:'error'});
     if(!r.ok)continue;
     const d=await r.json(),url=d.files?.[0]?.url;
     if(d.success&&d.files?.length===1&&isPone(url)&&await boundedText(await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(12000)}))===body)return url;
    }catch{}
   }
   throw Error('Pone素材上传或读回验证失败');
  }
  async function find(id){const url=new URL(project+'/rest/v1/video_study_source_tasks');url.searchParams.set('task_id','eq.'+id);url.searchParams.set('select','*');const r=await fetcher(url,{headers:apiHeaders,signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('任务目录读取失败');return (await r.json())[0]}
  try{
   const user=await fetcher(project+'/auth/v1/user',{headers:apiHeaders,signal:AbortSignal.timeout(10000)});
   if(!user.ok||(await user.json()).app_metadata?.site_admin!==true)return json({error:'仅管理员可创建素材任务'},403);
   let task;try{task=sourceTask(JSON.parse(await boundedText(new Response(req.body,{headers:req.headers}))))}catch(e){return json({error:String(e.message).slice(0,180)},400)}
   const prior=await find(task.task_id);if(prior)return json({task:prior,already_exists:true});
   // Source materials are written ONLY to Pone. No R2 client or credentials.
   const en=await putPone(JSON.stringify(task.tracks.en),'en'),zh=task.tracks.zh?await putPone(JSON.stringify(task.tracks.zh),'zh'):null;
   const manifest=JSON.stringify(makeManifest(task,{en,zh})),source_url=await putPone(manifest,'source');
   const row={task_id:task.task_id,course_id:task.meta.course_id,title_zh:task.meta.title_zh,source_url,source_sha256:sha(manifest),en_count:task.tracks.en.cues.length,zh_count:task.tracks.zh?.cues.length||0};
   const saved=await fetcher(project+'/rest/v1/video_study_source_tasks',{method:'POST',headers:{...apiHeaders,Prefer:'return=representation'},body:JSON.stringify(row),signal:AbortSignal.timeout(10000)});
   if(!saved.ok){const same=await find(task.task_id);if(same)return json({task:same,already_exists:true});throw Error('素材已上传，但任务登记失败，请重试')}
   const result=(await saved.json())[0];if(!result?.source_url)throw Error('任务登记未核验');
   return json({task:result});
  }catch(e){return json({error:String(e.message||'素材提交失败').replace(/https?:\/\/\S+/g,'[地址]').slice(0,180)},502)}
 };
}
