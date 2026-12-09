import { AwsClient } from "npm:aws4fetch@1.0.20";
const groups = new Set(["movies-animated","movies-kids","movies-documentary","movies-animation","books","magazines","video-study-legacy","playback-config"]);
const url = Deno.env.get("SUPABASE_URL") || "";
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const reply = (status: number, data: unknown) => Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
async function rpc(name: string, body: unknown) {
 const r=await fetch(url+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error("DB "+name+" HTTP "+r.status);
 return await r.json();
}
function writer(){
 const endpoint=Deno.env.get("R2_ENDPOINT")||"",bucket=Deno.env.get("R2_BUCKET")||"";
 const accessKeyId=Deno.env.get("R2_WRITE_ACCESS_KEY_ID")||Deno.env.get("R2_ACCESS_KEY_ID")||"",secretAccessKey=Deno.env.get("R2_WRITE_SECRET_ACCESS_KEY")||Deno.env.get("R2_SECRET_ACCESS_KEY")||"";
 if(!endpoint||!bucket||!accessKeyId||!secretAccessKey)throw Error("R2 configuration missing");
 const base=new URL(endpoint);
 if(base.protocol!=="https:"||base.username||base.password||base.port||base.pathname!=="/"||base.search||base.hash||!/^[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com$/.test(base.hostname)||!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket))throw Error("R2 configuration invalid");
 const client=new AwsClient({accessKeyId,secretAccessKey,service:"s3",region:"auto"});
 return async (group: string,body: string)=>{
  if(!groups.has(group))throw Error("invalid group");
  const key="data/public-catalog/v1/"+group+".json";
  const target=new URL("/"+[bucket,...key.split("/")].map(encodeURIComponent).join("/"),base);
  const put=await client.fetch(target,{method:"PUT",headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-cache"},body,signal:AbortSignal.timeout(15000),redirect:"error"});
  if(!put.ok)throw Error("R2 PUT HTTP "+put.status);
  const read=await client.fetch(target,{method:"GET",signal:AbortSignal.timeout(15000),redirect:"error"});
  if(!read.ok||await read.text()!==body)throw Error("R2 signed readback mismatch");
  const publicRead=await fetch("https://pub-bf9dac62ea094bcdae4eca9e743f9b61.r2.dev/"+key,{cache:"no-store",signal:AbortSignal.timeout(15000),redirect:"error"});
  if(!publicRead.ok||await publicRead.text()!==body)throw Error("R2 public readback mismatch");
 };
}
Deno.serve(async req=>{
 if(req.method!=="POST")return reply(405,{error:"POST required"});
 const token=req.headers.get("x-catalog-worker")||"";
 if(!/^[a-f0-9]{64}$/.test(token))return reply(401,{error:"unauthorized"});
 let job:any=null;
 try{
  job=await rpc("site_catalog_claim",{p_token:token});
  if(job===null)return reply(200,{status:"idle"});
  if(job.denied)return reply(403,{error:"unauthorized"});
  if(!groups.has(job.group)||!job.lease||typeof job.revision!=="number")throw Error("invalid job");
  const data=await rpc("site_catalog_export",{p_group:job.group,p_lease:job.lease});
  const bytes=new TextEncoder().encode(JSON.stringify(data));
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))).map(x=>x.toString(16).padStart(2,"0")).join("");
  const body=JSON.stringify({schemaVersion:1,group:job.group,version:hash,data});
  if(body.length>2000000)throw Error("public index too large");
  await writer()(job.group,body);
  await rpc("site_catalog_finish",{p_group:job.group,p_lease:job.lease,p_revision:job.revision,p_version:hash,p_error:null});
  return reply(200,{status:"published",group:job.group,version:hash});
 }catch(e){
  const message=e instanceof Error?e.message:"publication failed";
  if(job?.lease&&groups.has(job.group))try{await rpc("site_catalog_finish",{p_group:job.group,p_lease:job.lease,p_revision:job.revision,p_version:null,p_error:message.slice(0,240)})}catch{}
  return reply(503,{error:"catalog publication failed"});
 }
});
