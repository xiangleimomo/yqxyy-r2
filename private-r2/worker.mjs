const origin='https://aswyecjfjayvrlijmwzl.supabase.co';
const apikey='sb_publishable_cvYDFPLXXh8GsjghlxT34w_g8js-pZ6';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const deny=status=>new Response(null,{status,headers});
const ordinary=/^data\/(?:movie-[\w-]+(?:\.json|\/)|movies\/|books\.json$|public-catalog\/v1\/[\w-]+\.json$|reading\/v2\/(?:index\.json|objects\/[a-f0-9]{64}\.json)$|announcements\/v1\/index\.json$|video-study\/(?:catalog-v2\.json$|published\/|movie-tracks\/))/;
const restricted=/little[-_ ]?fox|three-kingdoms|journey-to-the-west|rocket-girl/i;
function clean(value){
 if(Array.isArray(value))return value.filter(x=>!restricted.test(JSON.stringify(x))).map(clean);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([k,v])=>!restricted.test(k)&&!(typeof v==='string'&&restricted.test(v))).map(([k,v])=>[k,clean(v)]));
 return value;
}
export default {async fetch(req,env){
 try{
  if(!['GET','HEAD'].includes(req.method))return deny(405);
  const auth=req.headers.get('authorization');
  if(!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth||''))return deny(401);
  let key;
  try{key=decodeURIComponent(new URL(req.url).pathname.slice(1))}catch{return deny(400)}
  if(!key.startsWith('data/')||key.split('/').some(p=>!p||p==='.'||p==='..'||/[\\%\x00-\x1f]/.test(p)))return deny(400);
  if(/(?:^|\/)(?:private|inbox|drafts?|outbox|staging|backups?)(?:\/|$)/i.test(key))return deny(403);
  const r=await fetch(origin+'/rest/v1/rpc/sf_my_admission',{method:'POST',headers:{apikey,Authorization:auth,'Content-Type':'application/json'},body:'{}',redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!r.ok)return deny(r.status>=500?503:401);
  const rights=await r.json();
  if(rights?.enabled!==true)return deny(403);
  const normal=rights.little_fox!==true;
  if(normal&&(!ordinary.test(key)||restricted.test(key)))return deny(403);
  const filter=normal&&/^(books\.json|reading\/|public-catalog\/v1\/books\.json)/.test(key.slice(5));
  const range=req.headers.get('Range');
  if(range&&!/^bytes=(?:\d+-\d*|-\d+)$/.test(range))return deny(416);
  const head=req.method==='HEAD';
  const obj=head?await env.RESOURCES.head(key):await env.RESOURCES.get(key,range&&!filter?{range:req.headers}:{});
  if(!obj)return deny(404);
  if(filter)return head?deny(200):Response.json(clean(await obj.json()),{headers});
  const h=new Headers();obj.writeHttpMetadata(h);
  for(const [k,v] of Object.entries(headers))h.set(k,v);
  h.set('ETag',obj.httpEtag);h.set('Accept-Ranges','bytes');
  if(key.endsWith('.json'))h.set('Content-Type','application/json');
  if(key.endsWith('.m3u8'))h.set('Content-Type','application/vnd.apple.mpegurl');
  if(key.endsWith('.vtt'))h.set('Content-Type','text/vtt; charset=utf-8');
  const part=!head&&range&&obj.range;
  if(part)h.set('Content-Range','bytes '+part.offset+'-'+(part.offset+part.length-1)+'/'+obj.size);
  h.set('Content-Length',String(part?part.length:obj.size));
  return new Response(head?null:obj.body,{headers:h,status:part?206:200});
 }catch{return deny(503)}
}};
