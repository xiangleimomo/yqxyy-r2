import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

export function language(value){
  const v=String(value||'').toLowerCase().replaceAll('_','-');
  if(/^(en|eng)(-|$)/.test(v))return 'en';
  if(/^(zh|zho|chi|cmn)(-|$)/.test(v))return 'zh';
  throw Error('Unsupported or missing track language');
}
function timestamp(value){
  const m=value.match(/^(?:(\d{2,}):)?(\d{2}):(\d{2})[,.](\d{3})$/);
  if(!m||+m[2]>59||+m[3]>59)throw Error('Invalid timestamp');
  return ((+(m[1]||0)*60 + +m[2])*60 + +m[3])*1000 + +m[4];
}
export function parse(text,durationMs){
  if(!Number.isSafeInteger(durationMs)||durationMs<=0)throw Error('Verified media duration required');
  const input=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
  const vtt=input.startsWith('WEBVTT');
  if(vtt&&/X-TIMESTAMP-MAP/.test(input))throw Error('Segmented VTT requires explicit HLS timeline mapping');
  const blocks=input.split(/\n[ \t]*\n/), cues=[];
  for(let block of blocks){
    if(vtt&&/^(WEBVTT|NOTE(?:\s|$)|STYLE(?:\s|$)|REGION(?:\s|$))/.test(block))continue;
    let lines=block.split('\n');
    if(!lines[0].includes('-->'))lines.shift();
    const timing=(lines.shift()||'').match(/^(\S+)\s+-->\s+(\S+)(?:[ \t]+.*)?$/);
    if(!timing||!lines.length)throw Error('Malformed subtitle cue');
    const start=timestamp(timing[1]),end=timestamp(timing[2]),text=lines.join('\n').trim();
    if(start>=end||end>durationMs||!text)throw Error('Cue outside verified media timeline or empty');
    if(cues.length&&start<cues.at(-1).start)throw Error('Unsorted subtitle timeline');
    // Plain text exports: reject markup rather than silently changing meaning.
    if(/[<>]/.test(text))throw Error('Markup requires manual review');
    cues.push({start,end,text});
  }
  if(!cues.length)throw Error('No subtitle cues');
  return cues;
}
function clock(ms,separator){
  const h=Math.floor(ms/3600000),m=Math.floor(ms/60000)%60,s=Math.floor(ms/1000)%60;
  return [h,m,s].map(n=>String(n).padStart(2,'0')).join(':')+separator+String(ms%1000).padStart(3,'0');
}
export function convert(cues){
  return {
    srt:cues.map((c,i)=>(i+1)+'\n'+clock(c.start,',')+' --> '+clock(c.end,',')+'\n'+c.text+'\n').join('\n'),
    vtt:'WEBVTT\n\n'+cues.map(c=>clock(c.start,'.')+' --> '+clock(c.end,'.')+'\n'+c.text+'\n').join('\n'),
    json:JSON.stringify({schemaVersion:1,timeUnit:'milliseconds',cues},null,2)
  };
}
const digest=value=>createHash('sha256').update(value).digest('hex');
export function validateJob(job){
  if(job.schemaVersion!==1||!Number.isSafeInteger(job.tmdbId)||job.tmdbId<1)throw Error('Invalid job identity');
  if(!/^data\/movies\/[a-z0-9-]+\/movies\.json$/.test(job.catalogKey||''))throw Error('Exact existing movie catalogue key required');
  if(!/^[a-z0-9-]+$/.test(job.movieId||''))throw Error('Existing movie ID required');
  if(!Number.isSafeInteger(job.durationMs)||job.durationMs<1||!job.mediaVersion)throw Error('Verified media version/duration required');
  const r=job.rights;
  if(!r?.holder||!r.evidenceRef||r.reviewed!==true||r.allowConversion!==true||r.allowR2Redistribution!==true)throw Error('Reviewed conversion and R2 redistribution authorization required');
  if(!Array.isArray(job.tracks)||job.tracks.length!==2)throw Error('Exactly two authorized tracks required');
  const langs=job.tracks.map(t=>language(t.language)).sort();
  if(langs.join(',')!=='en,zh')throw Error('Both Chinese and English tracks required');
  for(const t of job.tracks){
    const url=new URL(t.url);
    if(url.protocol!=='https:'||url.username||url.password||url.hash)throw Error('HTTPS source required');
    if(!/^[a-f0-9]{64}$/.test(t.sha256||''))throw Error('Source SHA256 required');
    if(!['srt','vtt'].includes(t.format))throw Error('Only standalone SRT/VTT accepted; HLS segments require review');
  }
  return job;
}
export function verifyCatalog(job,catalog){
  const rows=Array.isArray(catalog)?catalog:catalog?.movies;
  if(!Array.isArray(rows))throw Error('Unrecognized live movie catalogue shape; inspect before proceeding');
  const hits=rows.filter(r=>r.id===job.movieId);
  if(hits.length!==1||Number(hits[0].tmdbId??hits[0].tmdb_id)!==job.tmdbId)throw Error('Live catalogue does not confirm movie ID and TMDB mapping');
  return job.catalogKey.replace(/movies\.json$/,'')+'subtitles/'+job.movieId+'/prepared/';
}
async function bounded(response,max=5000000){
  if(!response.ok)throw Error('Resource HTTP '+response.status);
  const chunks=[];let size=0;
  for await(const chunk of response.body){size+=chunk.length;if(size>max)throw Error('Resource exceeds limit');chunks.push(chunk);}
  return Buffer.concat(chunks);
}
async function source(track){
  // Never follow a redirect to an unreviewed origin or log signed source URLs.
  const response=await fetch(track.url,{redirect:'error',signal:AbortSignal.timeout(30000)});
  const bytes=await bounded(response);
  if(digest(bytes)!==track.sha256)throw Error('Authorized source checksum mismatch');
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
export async function processJob(job,{r2,publish=false,out='subtitle-report'}={}){
  validateJob(job);
  const catalogResponse=await r2(job.catalogKey,{method:'GET'});
  const catalog=JSON.parse((await bounded(catalogResponse)).toString('utf8'));
  const prefix=verifyCatalog(job,catalog);
  const files={};const trackReports=[];
  for(const track of job.tracks){
    const content=await source(track);
    if(content.replace(/^\uFEFF/,'').startsWith('WEBVTT')!==(track.format==='vtt'))throw Error('Source format mismatch');
    const lang=language(track.language),cues=parse(content,job.durationMs);
    for(const [ext,body] of Object.entries(convert(cues)))files[lang+'.'+ext]=body;
    const overlaps=cues.slice(1).filter((cue,i)=>cue.start<cues[i].end).length;
    trackReports.push({language:lang,cues:cues.length,firstMs:cues[0].start,lastMs:cues.at(-1).end,overlaps});
  }
  // Version changes when source bytes, duration, movie mapping or rights reference changes.
  const version=digest(JSON.stringify({tmdbId:job.tmdbId,movieId:job.movieId,catalogKey:job.catalogKey,durationMs:job.durationMs,mediaVersion:job.mediaVersion,rights:job.rights,tracks:job.tracks.map(t=>({language:language(t.language),sha256:t.sha256})).sort((a,b)=>a.language.localeCompare(b.language))}));
  const root=prefix+version+'/';
  const report={schemaVersion:1,tmdbId:job.tmdbId,movieId:job.movieId,version,tracks:trackReports,files:Object.fromEntries(Object.entries(files).map(([k,v])=>[k,digest(v)]))};
  // No source URLs or rights document contents in artifacts/public R2.
  const marker=root+'complete.json';
  const existing=await r2(marker,{method:'GET'});
  if(existing.ok){
    const old=JSON.parse((await bounded(existing)).toString('utf8'));
    if(JSON.stringify(old)!==JSON.stringify(report))throw Error('Existing completion marker mismatch');
    for(const [name,hash] of Object.entries(report.files)){
      if(digest(await bounded(await r2(root+name,{method:'GET'})))!==hash)throw Error('Completed object readback mismatch');
    }
    return {...report,status:'skipped_verified'};
  }
  if(existing.status!==404)throw Error('R2 completion preflight HTTP '+existing.status);
  await mkdir(out,{recursive:true});
  for(const [name,body] of Object.entries(files))await writeFile(out+'/'+name,body);
  if(!publish)return {...report,status:'validated_dry_run',target:root};
  // Never overwrite an existing differing object; resume a partial upload by checking hashes.
  for(const [name,body] of Object.entries(files)){
    const key=root+name,old=await r2(key,{method:'GET'});
    if(old.ok){if(digest(await bounded(old))!==report.files[name])throw Error('Existing object differs');}
    else{
      if(old.status!==404)throw Error('R2 object preflight HTTP '+old.status);
      const type=name.endsWith('.vtt')?'text/vtt':name.endsWith('.json')?'application/json':'application/x-subrip';
      const put=await r2(key,{method:'PUT',headers:{'If-None-Match':'*','Content-Type':type+'; charset=utf-8'},body});
      if(!put.ok)throw Error('R2 create-only upload HTTP '+put.status);
    }
    if(digest(await bounded(await r2(key,{method:'GET'})))!==report.files[name])throw Error('R2 readback mismatch');
  }
  const done=await r2(marker,{method:'PUT',headers:{'If-None-Match':'*','Content-Type':'application/json'},body:JSON.stringify(report)});
  if(!done.ok)throw Error('Completion marker HTTP '+done.status);
  if((await bounded(await r2(marker,{method:'GET'}))).toString('utf8')!==JSON.stringify(report))throw Error('Completion readback mismatch');
  return {...report,status:'uploaded_verified',target:root};
}
async function main(){
  const out='subtitle-report';await mkdir(out,{recursive:true});
  let result;
  try{
    const job=JSON.parse(process.env.FILM_SUBTITLE_JOB_JSON||'null');
    validateJob(job);
    const {AwsClient}=await import('aws4fetch');
    const endpoint=new URL(process.env.R2_ENDPOINT||'');
    const bucket=process.env.R2_BUCKET||'';
    if(!/^https:\/\/[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com\/$/.test(endpoint.href)||! /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket))throw Error('Invalid R2 configuration');
    if(!process.env.R2_ACCESS_KEY_ID||!process.env.R2_SECRET_ACCESS_KEY)throw Error('Missing R2 credentials');
    const client=new AwsClient({accessKeyId:process.env.R2_ACCESS_KEY_ID,secretAccessKey:process.env.R2_SECRET_ACCESS_KEY,service:'s3',region:'auto'});
    const r2=(key,options)=>client.fetch(endpoint.origin+'/'+[bucket,...key.split('/')].map(encodeURIComponent).join('/'),{...options,redirect:'error',signal:AbortSignal.timeout(30000)});
    result=await processJob(job,{r2,publish:process.env.FILM_SUBTITLE_PUBLISH==='true',out});
  }catch(error){
    // Network errors may include a signed URL; keep public failures stage-neutral.
    const safe=/^[A-Za-z0-9 /;_-]+$/.test(error.message)?error.message:'Processing failed; inspect private job configuration';
    result={status:'failed',reason:safe};process.exitCode=1;
  }
  await writeFile(out+'/report.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
