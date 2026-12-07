import { AwsClient } from 'aws4fetch';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
const dir=process.argv[2];if(!dir)throw Error('Specify dictionary output directory');
for(const k of ['R2_ENDPOINT','R2_BUCKET','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY'])if(!process.env[k])throw Error('Missing '+k);
const c=new AwsClient({accessKeyId:process.env.R2_ACCESS_KEY_ID,secretAccessKey:process.env.R2_SECRET_ACCESS_KEY,service:'s3',region:'auto'});
const root=process.env.R2_ENDPOINT.replace(/\/$/,'')+'/'+encodeURIComponent(process.env.R2_BUCKET)+'/data/video-study/dictionary/ecdict-v1/';
const hash=b=>createHash('sha256').update(b).digest('hex');
async function upload(name){const bytes=await fs.readFile(path.join(dir,name));const url=root+encodeURIComponent(name);let error;for(let i=0;i<3;i++){try{const res=await c.fetch(url,{method:'PUT',headers:{'content-type':name.endsWith('.json')?'application/json; charset=utf-8':'text/plain; charset=utf-8'},body:bytes});if(!res.ok)throw Error('PUT '+res.status);const check=await c.fetch(url,{method:'GET'});if(!check.ok||hash(Buffer.from(await check.arrayBuffer()))!==hash(bytes))throw Error('GET integrity mismatch');return}catch(e){error=e;await new Promise(r=>setTimeout(r,500*(i+1)))}}throw Error(name+': '+error.message)}
let names=Array.from({length:512},(_,i)=>String(i).padStart(3,'0')+'.json');let i=0;await Promise.all(Array.from({length:8},async()=>{while(i<names.length)await upload(names[i++])}));await upload('LICENSE.txt');await upload('manifest.json');console.log('PASS: all dictionary shards and manifest verified on R2');
