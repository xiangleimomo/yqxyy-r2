import { prepareUpload } from './bundle.mjs';
import C from './v1-core.mjs';
const isPone=p=>typeof p==='string'&&/^https:\/\/u\.pone\.rs\/[A-Za-z0-9_-]+\.(?:json|txt)$/.test(p);
const limit=4*1024*1024;
export async function boundedText(response){
 if(!response.ok)throw Error('存储读回失败 HTTP '+response.status);
 if(Number(response.headers.get('content-length'))>limit)throw Error('课程资源过大');
 const reader=response.body.getReader(),decoder=new TextDecoder();let bytes=0,raw='';
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>limit)throw Error('课程资源过大');raw+=decoder.decode(value,{stream:true})}return raw+decoder.decode()}finally{await reader.cancel().catch(()=>{})}
}
export async function publishBundle(bundle,{r2Write,poneWrite}){
 // Write complete revision to R2 first; if it fails, create a complete Pone
 // revision. Catalogue is updated only by administrator after verification.
 try{if(!r2Write)throw Error('R2未配置');for(const o of bundle.objects)await r2Write(o);return {storage:'r2',path:bundle.path,tracks:bundle.tracks}}
 catch(_storageError){
  const pack=JSON.parse(bundle.objects.at(-1).body),refs={};
  for(const o of bundle.objects.slice(0,-1)){
   const lang=o.key.endsWith('/en.json')?'en':'zh',url=await poneWrite(o.body,lang+'.json');
   if(!isPone(url))throw Error('Pone字幕地址不合法');
   refs[lang]=url;
  }
  if(Object.keys(refs).length===2)pack.media.subtitle_tracks=refs;
  C.validate(pack);
  const path=await poneWrite(JSON.stringify(pack),'course.json');
  if(!isPone(path))throw Error('Pone课程地址不合法');
  return {storage:'pone',path,tracks:pack.media.subtitle_tracks||null};
 }
}
export function makeHandler({env,fetcher=fetch,makeWriter}){
 return async req=>{
  const origin=req.headers.get('origin')||'',allowed=['https://yqxxyy.netlify.app','https://yqxyy-r2.netlify.app','https://yqxyy.netlify.app'].includes(origin);
  const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',...(allowed?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}:{})};
  const json=(body,status=200)=>Response.json(body,{status,headers});
  if(origin&&!allowed)return json({error:'请求来源无效'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  const project=env('SUPABASE_URL'),apikey=env('SUPABASE_ANON_KEY'),authorization=req.headers.get('authorization')||'';
  async function admin(){if(!/^Bearer \S+$/.test(authorization))return false;const r=await fetcher(project+'/auth/v1/user',{headers:{authorization,apikey},signal:AbortSignal.timeout(10000)});return r.ok&&(await r.json()).app_metadata?.site_admin===true}
  async function poneWrite(body,name){
   const form=new FormData();form.append('files[]',new Blob([body],{type:'application/json'}),name);
   const up=await fetcher('https://pone.rs/upload',{method:'POST',body:form,signal:AbortSignal.timeout(25000),redirect:'error'});
   if(!up.ok)throw Error('Pone上传失败 HTTP '+up.status);
   const d=await up.json(),url=d.files?.[0]?.url;
   if(!d.success||d.files?.length!==1||!isPone(url))throw Error('Pone未返回有效JSON文件地址');
   if(await boundedText(await fetcher(url,{signal:AbortSignal.timeout(15000),redirect:'error'}))!==body)throw Error('Pone读回内容不一致');
   return url;
  }
  try{
   if(req.method==='GET'){
    const path=new URL(req.url).searchParams.get('path')||'';
    if(!isPone(path))return json({error:'仅支持已登记的Pone课程JSON地址'},400);
    let authorized=await admin();
    if(!authorized){
     const q=new URL(project+'/rest/v1/video_study_catalog');q.searchParams.set('select','id');q.searchParams.set('course_path','eq.'+path);q.searchParams.set('status','eq.published');q.searchParams.set('limit','1');
     const r=await fetcher(q,{headers:{apikey},signal:AbortSignal.timeout(10000)});
     authorized=r.ok&&(await r.json()).length===1;
    }
    if(!authorized)return json({error:'课程未上架或无权读取'},403);
    const raw=await boundedText(await fetcher(path,{redirect:'error',signal:AbortSignal.timeout(15000)}));return json(C.validate(JSON.parse(raw)));
   }
   if(req.method!=='POST')return json({error:'不支持的请求'},405);
   if(!await admin())return json({error:'仅管理员可保存课程'},403);
   if(Number(req.headers.get('content-length'))>limit)return json({error:'课程包过大'},413);
   const reader=req.body?.getReader();if(!reader)return json({error:'无课程数据'},400);let n=0,raw='',decoder=new TextDecoder();
   try{while(true){const {value,done}=await reader.read();if(done)break;n+=value.byteLength;if(n>limit)return json({error:'课程包过大'},413);raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{await reader.cancel().catch(()=>{})}
   let bundle;try{bundle=prepareUpload(JSON.parse(raw))}catch(e){return json({error:String(e.message).slice(0,200)},400)}
   // No fallback on invalid authorization or content. Only storage failures.
   let writer=null;try{writer=makeWriter(env,fetcher)}catch{}
   const result=await publishBundle(bundle,{r2Write:writer,poneWrite});
   return json(result);
  }catch(e){return json({error:'课程存储或读取失败；'+String(e.message||'').replace(/https?:\/\/\S+/g,'[地址]').slice(0,180)},502)}
 }
}
