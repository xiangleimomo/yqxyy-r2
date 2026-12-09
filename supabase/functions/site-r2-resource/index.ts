import { AwsClient } from "npm:aws4fetch@1.0.20";
import {makeHandler} from "./handler.mjs";
const url=Deno.env.get("SUPABASE_URL")||"",service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
async function authorize(token:string){
 const r=await fetch(url+"/rest/v1/rpc/site_r2_resource_authorize",{method:"POST",headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"},body:JSON.stringify({p_token:token}),signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error("authorization unavailable");return await r.json()===true;
}
function configuration(){
 const endpoint=Deno.env.get("R2_ENDPOINT")||"",bucket=Deno.env.get("R2_BUCKET")||"";
 const accessKeyId=Deno.env.get("R2_WRITE_ACCESS_KEY_ID")||Deno.env.get("R2_ACCESS_KEY_ID")||"",secretAccessKey=Deno.env.get("R2_WRITE_SECRET_ACCESS_KEY")||Deno.env.get("R2_SECRET_ACCESS_KEY")||"";
 if(!endpoint||!bucket||!accessKeyId||!secretAccessKey)return null;
 try{const base=new URL(endpoint);if(base.protocol!=="https:"||base.username||base.password||base.port||base.pathname!=="/"||base.search||base.hash||!/^[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com$/.test(base.hostname)||!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket))return null;return {base,bucket,accessKeyId,secretAccessKey}}catch{return null}
}
async function signed(key:string,options:RequestInit,params?:URLSearchParams){
 const c=configuration();if(!c)return new Response(null,{status:503});
 const client=new AwsClient({accessKeyId:c.accessKeyId,secretAccessKey:c.secretAccessKey,service:"s3",region:"auto"});
 const target=new URL("/"+[c.bucket,...(key?key.split("/"):[])].map(encodeURIComponent).join("/"),c.base);
 if(params)target.search=params.toString();
 return client.fetch(target,{...options,signal:AbortSignal.timeout(20000),redirect:"error"});
}
const storage={configured:()=>!!configuration(),list:(prefix:string,max:number,cursor?:string)=>signed("",{method:"GET"},new URLSearchParams({"list-type":"2",prefix,delimiter:"/","max-keys":String(max),...(cursor?{"continuation-token":cursor}:{})})),put:(key:string,bytes:Uint8Array,headers:Record<string,string>)=>signed(key,{method:"PUT",headers,body:bytes}),get:(key:string)=>signed(key,{method:"GET"})};
Deno.serve(makeHandler({authorize,storage}));
