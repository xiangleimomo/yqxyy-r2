const ROOT="https://pub-bf9dac62ea094bcdae4eca9e743f9b61.r2.dev";
const LIMIT=900000;
const reply=(status,data)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
const validKey=key=>typeof key==="string"&&key.length<=240&&/^data\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(key)&&key.split("/").every(p=>p!=="."&&p!=="..");
const writable=key=>validKey(key)&&/^data\/gpt-resources\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(json|png|jpg|jpeg|webp)$/.test(key);
const hex=buf=>Array.from(new Uint8Array(buf)).map(x=>x.toString(16).padStart(2,"0")).join("");
const hash=async bytes=>hex(await crypto.subtle.digest("SHA-256",bytes));
const encoder=new TextEncoder();
async function bounded(r,limit=LIMIT){
 if(Number(r.headers.get("content-length")||0)>limit)throw Error("resource too large");
 if(!r.body)return new Uint8Array();
 const rd=r.body.getReader(),parts=[];let n=0;
 try{while(true){const {value,done}=await rd.read();if(done)break;n+=value.byteLength;if(n>limit){await rd.cancel();throw Error("resource too large")}parts.push(value)}}finally{rd.releaseLock()}
 const out=new Uint8Array(n);let i=0;for(const part of parts){out.set(part,i);i+=part.length}return out;
}
const mime=key=>key.endsWith(".json")?"application/json":key.endsWith(".png")?"image/png":key.endsWith(".webp")?"image/webp":"image/jpeg";
function validateImage(bytes,type){
 if(type==="image/png")return bytes.length>=24&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
 if(type==="image/jpeg")return bytes.length>=4&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.at(-2)===255&&bytes.at(-1)===217;
 return bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP";
}
function encodeData(key,body){
 const type=mime(key);let bytes;
 if(type==="application/json"){if(!Object.hasOwn(body,"json")||body.json===null||typeof body.json!=="object")throw Error("JSON object or array required");bytes=encoder.encode(JSON.stringify(body.json))}
 else{if(typeof body.base64!=="string"||body.base64.length>LIMIT*1.4||!/^[A-Za-z0-9+/]+={0,2}$/.test(body.base64))throw Error("invalid base64");bytes=Uint8Array.from(atob(body.base64),c=>c.charCodeAt(0));if(!validateImage(bytes,type))throw Error("image signature mismatch")}
 if(!bytes.length||bytes.length>LIMIT)throw Error("resource too large");
 return {bytes,type};
}
const publicUrl=key=>ROOT+"/"+key.split("/").map(encodeURIComponent).join("/");
function xmlText(xml,tag){const m=xml.match(new RegExp("<"+tag+">([^<]*)</"+tag+">"));return m?.[1]?.replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'")||""}
export function makeHandler({authorize,storage,fetcher=fetch}){
 return async req=>{
  if(req.method!=="POST")return reply(405,{error:"POST required"});
  const token=req.headers.get("x-r2-resource-worker")||"";
  if(!/^[a-f0-9]{64}$/.test(token))return reply(401,{error:"unauthorized"});
  try{if(!await authorize(token))return reply(403,{error:"unauthorized"})}catch{return reply(503,{error:"authorization unavailable"})}
  let body;try{const raw=await bounded(req,1400000);body=JSON.parse(new TextDecoder().decode(raw));if(!body||typeof body!=="object")throw Error("bad request")}catch{return reply(400,{error:"invalid request"})}
  const action=body.action,key=body.key;
  try{
   if(action==="health"){return reply(200,{publicRead:true,writeConfigured:storage.configured(),writePrefix:"data/gpt-resources/",maxBytes:LIMIT})}
   if(action==="list"){
    if(typeof key!=="string"||!(key==="data/"||key.endsWith("/")&&validKey(key.slice(0,-1))))return reply(400,{error:"invalid prefix"});
    const max=Number(body.limit||50);if(!Number.isInteger(max)||max<1||max>100)return reply(400,{error:"invalid limit"});
    if(body.cursor!==undefined&&(typeof body.cursor!=="string"||body.cursor.length>2048))return reply(400,{error:"invalid cursor"});
    const response=await storage.list(key,max,body.cursor);if(!response.ok)return reply(502,{error:"R2 list failed",upstreamStatus:response.status});
    const xml=new TextDecoder().decode(await bounded(response));const objects=[];
    for(const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)){const k=xmlText(m[1],"Key");if(validKey(k)&&k.startsWith(key))objects.push({key:k,size:Number(xmlText(m[1],"Size")),etag:xmlText(m[1],"ETag"),lastModified:xmlText(m[1],"LastModified")})}
    const prefixes=[...xml.matchAll(/<CommonPrefixes>([\s\S]*?)<\/CommonPrefixes>/g)].map(m=>xmlText(m[1],"Prefix")).filter(k=>k.startsWith(key)&&validKey(k.slice(0,-1)));
    return reply(200,{prefix:key,objects,prefixes,cursor:xmlText(xml,"NextContinuationToken")||null});
   }
   if(!validKey(key))return reply(400,{error:"invalid resource key"});
   if(action==="get"||action==="head"){
    const r=await fetcher(publicUrl(key),{method:action==="head"?"HEAD":"GET",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
    if(!r.ok)return reply(r.status===404?404:502,{error:"public resource unavailable",upstreamStatus:r.status});
    const metadata={key,url:publicUrl(key),etag:r.headers.get("etag"),size:Number(r.headers.get("content-length")||0),contentType:r.headers.get("content-type")};
    if(action==="head")return reply(200,metadata);
    if(!key.endsWith(".json"))return reply(200,{...metadata,note:"non-JSON: use public URL"});
    const bytes=await bounded(r);return reply(200,{...metadata,sha256:await hash(bytes),json:JSON.parse(new TextDecoder().decode(bytes))});
   }
   if(action!=="put")return reply(400,{error:"unknown action"});
   if(!writable(key))return reply(403,{error:"write outside GPT resource namespace prohibited"});
   const mode=body.mode||"create";if(!["create","replace"].includes(mode))return reply(400,{error:"invalid write mode"});
   if(mode==="replace"&&(typeof body.expectedEtag!=="string"||!/^"[a-fA-F0-9]{32}(?:-\d+)?"$/.test(body.expectedEtag)))return reply(400,{error:"exact prior ETag required"});
   let payload;try{payload=encodeData(key,body)}catch(e){return reply(400,{error:e.message})}
   const {bytes,type}=payload,sha256=await hash(bytes);
   if(!storage.configured())return reply(503,{error:"R2 write configuration missing"});
   const headers={"Content-Type":type,"Cache-Control":"no-cache",...(mode==="create"?{"If-None-Match":"*"}:{"If-Match":body.expectedEtag})};
   const put=await storage.put(key,bytes,headers);
   if(put.status===409||put.status===412)return reply(409,{error:"version conflict; read current ETag"});
   if(!put.ok)return reply(502,{error:"R2 write failed",upstreamStatus:put.status});
   const read=await storage.get(key);
   if(!read.ok||await hash(await bounded(read))!==sha256)return reply(502,{error:"write accepted; signed readback not verified",key});
   const visible=await fetcher(publicUrl(key)+"?verify="+sha256,{cache:"no-store",signal:AbortSignal.timeout(15000),redirect:"error"});
   if(!visible.ok||await hash(await bounded(visible))!==sha256)return reply(502,{error:"write accepted; public readback not verified",key});
   return reply(200,{key,url:publicUrl(key),sha256,etag:read.headers.get("etag"),bytes:bytes.length,verified:true});
  }catch(e){return reply(502,{error:e?.message==="resource too large"?"resource too large":"R2 operation failed"})}
 };
}
