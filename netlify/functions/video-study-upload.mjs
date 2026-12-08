import { AwsClient } from 'aws4fetch';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { objectURL } from '../lib/r2.mjs';
import { project,publishableKey } from '../lib/book-cloud.js';
const require=createRequire(import.meta.url);
const C=require('../../assets/video-study/v1-core.js');
const A=require('../../assets/video-study/v1-admin-core.js');
const response=(status,body)=>({statusCode:status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'},body:JSON.stringify(body)});
export function prepareUpload(input){
 if(input?.authorized!==true)throw Error('需要确认资源公开使用授权');
 const p=C.validate(input.course);
 if(p.status!=='published'||!p.media?.bilibili_url&&!p.media?.video_url)throw Error('须为已审核且有视频源的课程');
 const id=String(p.course.id||'');if(!/^[A-Za-z0-9_-]{1,100}$/.test(id))throw Error('课程ID不合法');
 const media={...p.media};delete media.subtitle_tracks;
 let tracks=null,pack={...p,media};
 if(input.tracks){
  tracks={en:A.track(input.tracks.en),zh:A.track(input.tracks.zh)};
  if(p.words.length||p.grammar.length||p.quiz.length)throw Error('已有教学引用的完整课程包不能重新对齐字幕');
  const built=A.create({id,title_zh:p.course.title_zh,title_en:p.course.title_en,cefr:p.course.cefr,category:p.course.category,media:{type:media.bilibili_url?'bilibili':'hls',url:media.bilibili_url||media.video_url},...tracks});
  pack={...p,media:built.pack.media,subtitles:built.pack.subtitles};
 }
 const hash=createHash('sha256').update(JSON.stringify({pack,tracks})).digest('hex').slice(0,20);
 const base='data/video-study/published/'+id+'/'+hash+'/';
 const objects=[];
 if(tracks){const refs={en:'/'+base+'en.json',zh:'/'+base+'zh.json'};pack.media.subtitle_tracks=refs;for(const lang of ['en','zh'])objects.push({key:base+lang+'.json',body:JSON.stringify({language:lang,cues:tracks[lang]})})}
 C.validate(pack);
 objects.push({key:base+'course.json',body:JSON.stringify(pack)});
 return {objects,path:'/'+base+'course.json',tracks:pack.media.subtitle_tracks||null};
}
export async function handler(event){
 if(event.httpMethod!=='POST')return response(405,{error:'Method not allowed'});
 try{
  const token=event.headers.authorization||event.headers.Authorization;
  if(!/^Bearer [^ ]+$/.test(token||''))return response(401,{error:'需要登录'});
  const auth=await fetch(project+'/auth/v1/user',{headers:{apikey:publishableKey,Authorization:token},signal:AbortSignal.timeout(10000)});
  if(!auth.ok)return response(401,{error:'登录验证失败'});
  const user=await auth.json();if(user.app_metadata?.site_admin!==true)return response(403,{error:'仅管理员'});
  const raw=event.isBase64Encoded?Buffer.from(event.body||'','base64').toString('utf8'):event.body||'';
  if(Buffer.byteLength(raw)>4*1024*1024)return response(413,{error:'课程及字幕超过4MB'});
  let bundle;try{bundle=prepareUpload(JSON.parse(raw))}catch(e){return response(400,{error:String(e.message).slice(0,200)})}
  // Prefer dedicated writer; existing server-side R2 credentials may already
  // have object-write permission. No credentials are returned to the client.
  const dedicated=process.env.R2_WRITE_ACCESS_KEY_ID&&process.env.R2_WRITE_SECRET_ACCESS_KEY;
  const accessKeyId=dedicated?process.env.R2_WRITE_ACCESS_KEY_ID:process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey=dedicated?process.env.R2_WRITE_SECRET_ACCESS_KEY:process.env.R2_SECRET_ACCESS_KEY;
  if(!accessKeyId||!secretAccessKey)return response(503,{error:'尚未配置R2写入凭据'});
  const client=new AwsClient({accessKeyId,secretAccessKey,service:'s3',region:'auto'});
  // Publish the package last. On partial failure no course path is returned
  // and the catalogue is not changed. Identical retry uses identical keys.
  for(const obj of bundle.objects){
   const req=await client.sign(objectURL(obj.key),{method:'PUT',headers:{'Content-Type':'application/json; charset=utf-8'},body:obj.body,signal:AbortSignal.timeout(15000)});
   const put=await fetch(req,{redirect:'error'});if(!put.ok)return response(502,{error:put.status===403?'R2凭据没有写入权限，请配置专用写入凭据':'R2写入失败 HTTP '+put.status});
  }
  return response(200,{path:bundle.path,tracks:bundle.tracks});
 }catch{return response(500,{error:'课程上传暂不可用'})}
}
