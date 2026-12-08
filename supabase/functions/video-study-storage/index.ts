import { AwsClient } from 'npm:aws4fetch@1.0.20';
import { makeHandler,boundedText } from './handler.mjs';
function makeWriter(env,http){
 const endpoint=env('R2_ENDPOINT'),bucket=env('R2_BUCKET');
 const accessKeyId=env('R2_WRITE_ACCESS_KEY_ID')||env('R2_ACCESS_KEY_ID'),secretAccessKey=env('R2_WRITE_SECRET_ACCESS_KEY')||env('R2_SECRET_ACCESS_KEY');
 if(!endpoint||!bucket||!accessKeyId||!secretAccessKey)return null;
 const base=new URL(endpoint);
 if(base.protocol!=='https:'||base.username||base.password||base.port||base.pathname!=='/'||base.search||base.hash||!/^[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com$/.test(base.hostname)||!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket))return null;
 const client=new AwsClient({accessKeyId,secretAccessKey,service:'s3',region:'auto',fetch:http});
 return async ({key,body})=>{
  if(!/^data\/video-study\/published\/[A-Za-z0-9_-]+\/[a-f0-9]{20}\/(?:en|zh|course)\.json$/.test(key))throw Error('R2 key invalid');
  const url=new URL('/'+[bucket,...key.split('/')].map(encodeURIComponent).join('/'),base);
  const put=await client.fetch(url,{method:'PUT',headers:{'content-type':'application/json; charset=utf-8'},body,signal:AbortSignal.timeout(12000),redirect:'error'});
  if(!put.ok)throw Error('R2 PUT HTTP '+put.status);
  const read=await client.fetch(url,{method:'GET',signal:AbortSignal.timeout(12000),redirect:'error'});
  if(await boundedText(read)!==body)throw Error('R2读回不一致');
  const publicRead=await http('https://pub-bf9dac62ea094bcdae4eca9e743f9b61.r2.dev/'+key,{signal:AbortSignal.timeout(12000),redirect:'error'});
  if(await boundedText(publicRead)!==body)throw Error('R2公开读取未通过');
 };
}
Deno.serve(makeHandler({env:name=>Deno.env.get(name),makeWriter}));
