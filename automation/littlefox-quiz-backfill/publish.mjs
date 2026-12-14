import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const allowed=new Set(['generated-from-reading','generated-from-public-read','editorial-official-read','editorial-public-read','editorial-source-bound-reading','original-learning-material-from-user-text','custom-learning-material','user-provided-transcript']);
const readSources=new Set([...allowed].filter(x=>!['custom-learning-material','user-provided-transcript'].includes(x)));
const cidRE=/^C\d{7}$/,slugRE=/^[a-z0-9][a-z0-9-]+$/;
const norm=s=>String(s).normalize('NFKC').replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim().toLowerCase();
const plain=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n&&!/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s);
// Keep the visible original question/choice text; discard only complete
// official italics runs. Every other tag still fails the plain-text check.
const visible=s=>typeof s==='string'?s.replace(/<i>([^<>]+)<\/i>/gi,'$1'):s;
const canonical=o=>Array.isArray(o)?o.map(canonical):o&&typeof o==='object'?Object.fromEntries(Object.keys(o).sort().map(k=>[k,canonical(o[k])])):o;
const hash=s=>createHash('sha256').update(s).digest('hex');
export const digest=o=>hash(JSON.stringify(canonical(o)));
export function official(raw,cid){
 assert(cidRE.test(cid)&&raw?.fc_id===cid&&raw.type==='T','Wrong official course or unsupported quiz type');
 assert(plain(raw.fc_title,250)&&plain(raw.fc_name,250)&&/^\d+$/.test(String(raw.quiz_id)),'Missing official identity');
 const a=raw.question;
 assert(Array.isArray(a)&&a.length>=1&&a.length<=20&&Number(raw.num_question)===a.length&&Number(raw.quiz_cnt)===a.length,'Wrong question count');
 const questions=a.map((q,i)=>{
  const ex=q.example, question=visible(q.text);
  assert(Number(q.no)===i+1&&plain(question,1200)&&Array.isArray(ex)&&ex.length>=2&&ex.length<=6&&Number(q.num_example)===ex.length&&Number(raw.exam_cnt)===ex.length,'Invalid question/options');
  assert(new Set(ex.map(o=>norm(visible(o.text)))).size===ex.length,'Duplicate choice');
  const options=ex.map((o,j)=>{const text=visible(o.text);assert(Number(o.no)===j+1&&plain(text,1200),'Invalid options order/text');return {key:'ABCDEF'[j],text}});
  const n=Number(q.correct_no);assert(Number.isInteger(n)&&n>0&&n<=ex.length,'Invalid answer');
  return {question,options,answer:'ABCDEF'[n-1]};
 });
 assert(new Set(questions.map(q=>norm(q.question))).size===questions.length,'Duplicate question');
 return {cid,quizId:String(raw.quiz_id),seriesTitle:raw.fc_name,title:raw.fc_title,episode:String(raw.fc_srv_sub_seq??''),...(plain(raw.fc_sub_name,250)?{subseries:raw.fc_sub_name}:{}),questions};
}
function checkManifest(m){
 assert(m?.schemaVersion===1&&m.authorization==='Sentinel_1dfa4226b5348191991fd96bed5c8f27'&&m.reviewStatus==='approved','Unreviewed batch');
 assert(slugRE.test(m.seriesId)&&/^[a-z0-9][a-z0-9-]{4,80}$/.test(m.batchId)&&Array.isArray(m.rows)&&m.rows.length>0&&m.rows.length<=20&&new Set(m.rows.map(x=>x.episodeId)).size===m.rows.length,'Invalid batch');
}
export function rewrite(catalog,episodes,readings,m,raw){
 checkManifest(m);const next=structuredClone(catalog),items=[];
 assert(catalog&&!Array.isArray(catalog)&&Array.isArray(episodes)&&readings&&!Array.isArray(readings),'Wrong R2 structure');
 for(const row of m.rows){
  const {episodeId:id,cid}=row;
  const ep=episodes.filter(e=>e.episodeId===id&&e.sourceContentId===cid&&e.status==='published'&&e.modules?.quiz===true);
  assert(Number.isSafeInteger(id)&&id>0&&cidRE.test(cid)&&ep.length===1&&episodes.filter(e=>e.sourceContentId===cid).length===1,'Ambiguous live identity');
  const old=catalog[id],read=readings[id],s=official(raw[cid],cid);
  assert(norm(s.seriesTitle)===norm(row.officialSeries)&&norm(s.title)===norm(row.officialTitle),'Official series or title changed');
  if(s.subseries){
   assert(plain(row.officialSubseries,250)&&norm(row.officialSubseries)===norm(s.subseries)&&
    /^\d+$/.test(s.episode)&&Number(s.episode)>0&&String(row.officialPartNumber)===s.episode,
    'Official subseries and part number mismatch');
  }else assert(s.episode===String(ep[0].officialEpisodeNumber??id),'Official ordinal mismatch');
  assert(norm(ep[0].title)===norm(s.title)||norm(ep[0].title)==='episode '+s.episode,'Published title differs');
  const legacyRead=read?.sourceId==null&&read?.source==='user-provided-transcript'&&
   read.episodeId===id&&norm(String(read.title).replace(/\s*[—–-]\s*Listen and Read\s*$/i,''))===norm(s.title)&&
   typeof row.legacyReadSha256==='string'&&digest(read)===row.legacyReadSha256;
  assert(digest(s)===row.officialSha256&&(read?.sourceId===cid||legacyRead)&&Array.isArray(read.paragraphs)&&row.review?.length===s.questions.length,'Source hash or review mismatch');
  const qs=s.questions.map((q,i)=>{
   const rev=row.review[i];
   assert(plain(rev.explanation_zh,500)&&/[\u3400-\u9fff]/.test(rev.explanation_zh),'Missing Chinese explanation');
   assert(Array.isArray(rev.paragraphIds)&&rev.paragraphIds.length>=1&&rev.paragraphIds.length<=4&&new Set(rev.paragraphIds).size===rev.paragraphIds.length,'Invalid Read anchors');
   const lines=rev.paragraphIds.map(id=>{const t=read.paragraphs.filter(p=>p.id===id);assert(t.length===1&&plain(t[0].text,2500),'Missing Read anchor');return t[0].text});
   const quotes=rev.quoteFragments??lines;
   assert(Array.isArray(quotes)&&quotes.length===lines.length&&quotes.every((q,k)=>plain(q,2500)&&lines[k].includes(q)),'Evidence excerpt is not verbatim in its paragraph');
   return {id:'q'+(i+1),type:'single-choice',category:'reading',...q,explanation:rev.explanation_zh,source:'littlefox-official',evidence:{paragraphIds:rev.paragraphIds,quote:quotes.join('\n'),sourceContentId:cid}};
  });
  assert(old?.episodeId===id&&Array.isArray(old.questions)&&old.questions.length>0,'No existing quiz');
  if(old.officialQuiz?.sourceHash===row.officialSha256&&digest(old.questions)===digest(qs)){items.push({episodeId:id,cid,state:'already_verified',questions:qs.length,sha256:digest(old)});continue}
  const tags=old.questions.map(q=>q.source);
  assert(tags.every(x=>allowed.has(x))&&tags.some(x=>readSources.has(x)),'Original/PDF/unknown quiz protected');
  assert(digest(old)===row.previousSha256,'Existing episode quiz changed');
  next[id]={...old,questions:qs,styleReference:'littlefox-official-quiz',officialQuiz:{id:s.quizId,contentId:cid,sourceHash:row.officialSha256,batchId:m.batchId}};
  items.push({episodeId:id,cid,state:'ready',questions:qs.length,sha256:digest(next[id])});
 }
 assert.deepEqual(Object.keys(next),Object.keys(catalog));
 for(const k of Object.keys(catalog))if(!m.rows.some(r=>String(r.episodeId)===k))assert.deepEqual(next[k],catalog[k]);
 return {next,items};
}
async function fetchQuiz(cid){
 assert(cidRE.test(cid),'Invalid C-ID');
 const r=await fetch('https://www.littlefox.com/en/quiz/view/'+cid,{redirect:'error',signal:AbortSignal.timeout(24000)});
 assert(r.ok,'Official quiz HTTP '+r.status);
 const s=await r.text();assert(s.length<512000,'Oversize official response');return JSON.parse(s);
}
async function main(){
 const {AwsClient}=await import('aws4fetch');
 const env=process.env;
 for(const k of ['R2_ENDPOINT','R2_BUCKET','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY'])assert(env[k],'Missing '+k);
 const m=JSON.parse(await readFile('automation/littlefox-quiz-backfill/reviewed.json','utf8'));checkManifest(m);
 const endpoint=new URL(env.R2_ENDPOINT);assert(endpoint.protocol==='https:','HTTPS required');
 const aws=new AwsClient({accessKeyId:env.R2_ACCESS_KEY_ID,secretAccessKey:env.R2_SECRET_ACCESS_KEY,service:'s3',region:'auto'});
 const url=k=>endpoint.href.replace(/\/+$/,'')+'/'+encodeURIComponent(env.R2_BUCKET)+'/'+k.split('/').map(encodeURIComponent).join('/');
 const base='data/'+m.seriesId+'/',key=base+'quiz.json';
 const req=(k,o)=>aws.fetch(url(k),{...o,redirect:'error',signal:AbortSignal.timeout(25000)});
 const get=async k=>{const r=await req(k);assert(r.ok,'R2 read failed '+k+' HTTP '+r.status);return {text:await r.text(),etag:r.headers.get('etag'),modified:r.headers.get('last-modified')}};
 const put=async(k,body,h)=>{const r=await req(k,{method:'PUT',body,headers:{'content-type':'application/json; charset=utf-8',...h},aws:{allHeaders:true}});assert(r.ok,'R2 conditional write failed '+k+' HTTP '+r.status)};
 const [old,ep,reads]=await Promise.all([get(key),get(base+'episodes.json'),get(base+'reading-lessons.json')]);
 const raw={};for(const row of m.rows){assert(!raw[row.cid],'Duplicate C-ID');raw[row.cid]=await fetchQuiz(row.cid);if(m.rows.length>1)await new Promise(r=>setTimeout(r,700))}
 const {next,items}=rewrite(JSON.parse(old.text),JSON.parse(ep.text),JSON.parse(reads.text),m,raw);
 const report={batchId:m.batchId,seriesId:m.seriesId,items};
 const finish=async()=>{console.log('LF_OFFICIAL_QUIZ_BACKFILL '+JSON.stringify(report));await writeFile('/tmp/littlefox-official-quiz-backfill.json',JSON.stringify(report,null,2))};
 if(items.every(x=>x.state==='already_verified')){report.status='already_verified';await finish();return}
 if(env.LF_QUIZ_BACKFILL_WRITE!=='1'){report.status='dry_run';await finish();return}
 assert(old.etag&&old.etag!=='*','Missing conditional ETag');
 assert.equal(hash((await get(key)).text),hash(old.text),'Concurrent quiz edit detected');
 const backup='data/__littlefox-sync/quiz-official-backups/'+m.seriesId+'/'+m.batchId+'-'+hash(old.text).slice(0,18)+'.json';
 const h=await req(backup,{method:'HEAD'});
 if(h.status===404)await put(backup,old.text,{'if-none-match':'*'});else assert(h.ok,'Backup check HTTP '+h.status);
 assert.equal(hash((await get(backup)).text),hash(old.text),'Backup readback failed');
 const body=JSON.stringify(next,null,2)+'\n';
 const fresh=await get(key);
 assert.equal(hash(fresh.text),hash(old.text),'Quiz modified before conditional write');
 const head=await req(key,{method:'HEAD'});
 assert(head.ok,'Final object head failed');
 const rawHeadTag=head.headers.get('etag');
 const strong=s=>{
  const tag=String(s??'').trim();
  if (/^W\//i.test(tag)) return null;
  if (/^"[!#-~]{1,192}"$/.test(tag)&&!tag.includes(','))return tag;
  if (/^[A-Za-z0-9._:-]{1,192}$/.test(tag))return '"'+tag+'"';
  return null;
 };
 const etag=strong(fresh.etag),headTag=strong(rawHeadTag);
 const last=head.headers.get('last-modified'), stamp=Date.parse(last??'');
 const dateConsistent=Boolean(last&&last===fresh.modified&&last===old.modified&&Number.isFinite(stamp)&&Date.now()-stamp>=5000);
 let condition;
 if(etag&&(!rawHeadTag||headTag===etag)) condition={'If-Match':etag};
 else if(dateConsistent) {
  // Standard atomic R2 date condition. Requiring a generation at least 5s old
  // prevents an intervening write after these reads from sharing its second.
  condition={'If-Unmodified-Since':last};
 }
 console.log('LF_QUIZ_PRECONDITION '+JSON.stringify({sameBody:true,getTag:etag?'strong':/^W\//i.test(fresh.etag??'')?'weak':fresh.etag?'unsupported':'absent',headMatchesGet:headTag===etag,dateConsistent,condition:condition?Object.keys(condition)[0]:'none'}));
 assert(condition,'No safe R2 precondition: neither a matching strong ETag nor matching older Last-Modified');
 await put(key,body,condition);
 const post=await get(key);assert.equal(hash(post.text),hash(body),'Post-write readback differs');
 report.status='published_verified';report.quizSha256=hash(post.text);report.backup=backup;await finish();
}
if(process.argv[1]===fileURLToPath(import.meta.url))await main();
