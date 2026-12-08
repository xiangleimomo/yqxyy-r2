import { AwsClient } from 'aws4fetch';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { objectURL } from '../lib/r2.mjs';
import { project,publishableKey } from '../lib/book-cloud.js';
const require=createRequire(import.meta.url);
const C=require('../../assets/video-study/v1-core.js');
const response=(status,body)=>({statusCode:status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'},body:JSON.stringify(body)});
export async function handler(event){
 if(event.httpMethod!=='POST')return response(405,{error:'Method not allowed'});
 try{
  const token=event.headers.authorization||event.headers.Authorization;
  if(!/^Bearer [^ ]+$/.test(token||''))return response(401,{error:'需要登录'});
  const auth=await fetch(project+'/auth/v1/user',{headers:{apikey:publishableKey,Authorization:token},signal:AbortSignal.timeout(10000)});
  if(!auth.ok)return response(401,{error:'登录验证失败'});
  const user=await auth.json();if(user.app_metadata?.site_admin!==true)return response(403,{error:'仅管理员'});
  const raw=event.isBase64Encoded?Buffer.from(event.body||'','base64').toString('utf8'):event.body||'';
  if(Buffer.byteLength(raw)>2*1024*1024)return response(413,{error:'课程包超过2MB'});
  let p;try{p=C.validate(JSON.parse(raw))}catch{return response(400,{error:'标准课程包校验失败'})}
  if(p.status!=='published'||!p.media?.bilibili_url&&!p.media?.video_url)return response(400,{error:'须为已审核且有视频源的课程'});
  const id=String(p.course.id||'');if(!/^[A-Za-z0-9_-]{1,100}$/.test(id))return response(400,{error:'课程ID不合法'});
  const key='data/video-study/published/'+id+'/'+createHash('sha256').update(raw).digest('hex').slice(0,20)+'.json';
  const accessKeyId=process.env.R2_WRITE_ACCESS_KEY_ID,secretAccessKey=process.env.R2_WRITE_SECRET_ACCESS_KEY;
  if(!accessKeyId||!secretAccessKey)return response(503,{error:'尚未配置专用 R2 写入凭据；可在 R2 上传后填写课程路径'});
  const client=new AwsClient({accessKeyId,secretAccessKey,service:'s3',region:'auto'});
  const req=await client.sign(objectURL(key),{method:'PUT',headers:{'Content-Type':'application/json'},body:raw,signal:AbortSignal.timeout(20000)});
  const put=await fetch(req,{redirect:'error'});if(!put.ok)return response(502,{error:'R2写入失败'});
  return response(200,{path:'/'+key});
 }catch{return response(500,{error:'课程上传暂不可用'})}
}
