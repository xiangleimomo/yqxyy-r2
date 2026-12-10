// The AWS client is injected: Node GitHub Actions and Deno gateway share this adapter.
import {PREFIX} from './protocol.mjs';
export function makeStore({client,endpoint,bucket}){
 const origin=new URL(endpoint);
 if(origin.protocol!=='https:'||origin.pathname!=='/'||origin.username||origin.password||origin.port||origin.search||origin.hash||!/^[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com$/.test(origin.hostname)||!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket))throw Error('Invalid R2 configuration');
 const base=origin.origin+'/'+encodeURIComponent(bucket);
 const safe=k=>{if(!k.startsWith(PREFIX)||!/^[a-z0-9_\/.-]+$/.test(k)||k.includes('..'))throw Error('Invalid intake key');return base+'/'+k.split('/').map(encodeURIComponent).join('/')};
 async function call(u,init={}){return client.fetch(u,{...init,signal:AbortSignal.timeout(20000),redirect:'error'})}
 return {
  async get(key){const r=await call(safe(key));if(r.status===404)return null;if(!r.ok)throw Error('R2 intake GET '+r.status);return r.text()},
  async create(key,body){const r=await call(safe(key),{method:'PUT',headers:{'Content-Type':'application/json','If-None-Match':'*'},body});if(!r.ok&&r.status!==412)throw Error('R2 intake PUT '+r.status);await r.body?.cancel()},
  async remove(key){const r=await call(safe(key),{method:'DELETE'});if(!r.ok&&r.status!==404)throw Error('R2 intake DELETE '+r.status);await r.body?.cancel()},
  async list(kind){
   if(!['movie','source','reading','announcement'].includes(kind))throw Error('Unknown inbox');
   const prefix=PREFIX+kind+'/',keys=[];let token='';
   for(let page=0;page<100;page++){
    const u=new URL(base);u.searchParams.set('list-type','2');u.searchParams.set('prefix',prefix);u.searchParams.set('max-keys','100');if(token)u.searchParams.set('continuation-token',token);
    const r=await call(u.toString());if(!r.ok)throw Error('R2 inbox list '+r.status);
    const xml=await r.text();
    for(const m of xml.matchAll(/<Key>([^<]+)<\/Key>/g)){const k=m[1];if(k.startsWith(prefix)&&/^[a-f0-9]{64}\.json$/.test(k.slice(prefix.length)))keys.push(k)}
    if(!/<IsTruncated>true<\/IsTruncated>/.test(xml))return keys.sort();
    token=(xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/)||[])[1]?.replace(/&amp;/g,'&')||'';
    if(!token)throw Error('Missing continuation token');
   }
   throw Error('Inbox pagination exceeds safety limit');
  }
 }
}
