// The only writer for approved public movie metadata; source materials are
// verified into GitHub inbox, not automatically converted into a course.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {AwsClient} from 'aws4fetch';
import {makeStore} from '../supabase/functions/content-admin-inbox/r2.mjs';
import {PREFIX,digest,isHash,movieRequest,sourceRecord} from '../supabase/functions/content-admin-inbox/protocol.mjs';
import {makeR2} from '../automation/littlefox-daily/core.mjs';
import {loadReleased,applyEdit} from './r2-native-movie-admin.mjs';
import {buildCatalogue,publishCatalogue,INDEX} from './publish-unified-movies.mjs';
import {fetchSource} from '../automation/video-study/publish.mjs';
import {processPublic} from './process-public-content.mjs';
const origin='https://pub-bf9dac62ea094bcdae4eca9e743f9b61.r2.dev';
const keyFor=id=>PREFIX+'receipts/'+id+'.json';
export async function processMovie({store,inbox,id,apply=false,publicRead}){
 if(!isHash(id))throw Error('Invalid request ID');
 const key=PREFIX+'movie/'+id+'.json',raw=await inbox.get(key);
 if(raw===null||await digest(raw)!==id)throw Error('Movie request not found or hash mismatch');
 const request=movieRequest(JSON.parse(raw));
 if(JSON.stringify(request)!==raw)throw Error('Noncanonical request');
 const existing=await inbox.get(keyFor(id));
 if(existing!==null){const r=JSON.parse(existing);if(r.request_id!==id||r.status!=='published_verified')throw Error('Invalid receipt');return r}
 const state=await loadReleased(store);
 const next=applyEdit(state,request),preview=buildCatalogue(next.rows,next.config);
 if(!apply)return {status:'preview_verified',request_id:id,total:preview.total,edited:next.edited,next_version:JSON.parse(preview.body).version};
 if(await store.get(INDEX)!==state.raw)throw Error('Catalogue changed during edit');
 const result=await publishCatalogue({store,rows:next.rows,config:next.config,publicRead});
 const receipt={status:'published_verified',request_id:id,version:result.version,total:result.total,edited:next.edited};
 await inbox.create(keyFor(id),JSON.stringify(receipt));
 if(await inbox.get(keyFor(id))!==JSON.stringify(receipt))throw Error('Movie receipt readback failed');
 return receipt;
}
export async function verifiedSource(inbox,id,readSource=fetchSource){
 if(!isHash(id))throw Error('Invalid source task ID');
 const raw=await inbox.get(PREFIX+'source/'+id+'.json');if(raw===null)throw Error('Missing source task');
 const record=sourceRecord(JSON.parse(raw));
 if(record.task_id!==id||JSON.stringify(record)!==raw)throw Error('Noncanonical source task');
 const {manifest,en,zh}=await readSource(record.source_url,record.source_sha256);
 if(manifest.task_id!==id||manifest.meta.course_id!==record.course_id||manifest.meta.title_zh!==record.title_zh||en.length!==record.en_count||zh.length!==record.zh_count)throw Error('Original Pone task metadata mismatch');
 return record;
}
export async function collectSources({inbox,readSource=fetchSource,readExisting,save,apply=false}){
 const keys=await inbox.list('source'),results=[];
 for(const key of keys){
  const id=key.slice((PREFIX+'source/').length,-5);if(!isHash(id))throw Error('Invalid source key');
  const record=await verifiedSource(inbox,id,readSource),prior=await readExisting(id);
  if(prior!==null){
   const p=sourceRecord(prior);
   if(p.task_id!==id||p.course_id!==record.course_id)throw Error('GitHub inbox identity conflict');
   // Never replace an existing canonical task with alternate Pone addresses.
   const verified=await readSource(p.source_url,p.source_sha256);
   if(verified.manifest.task_id!==id||verified.manifest.meta.course_id!==p.course_id||verified.en.length!==p.en_count||verified.zh.length!==p.zh_count)throw Error('Existing GitHub source task cannot be verified');
   results.push({id,status:'already_registered_verified'});continue;
  }
  if(apply)await save(id,record);
  results.push({id,status:apply?'ready_for_commit':'preview_verified'});
 }
 return results;
}
async function main(){
 const {R2_ENDPOINT:endpoint,R2_BUCKET:bucket,R2_ACCESS_KEY_ID:accessKeyId,R2_SECRET_ACCESS_KEY:secretAccessKey}=process.env;
 const client=new AwsClient({accessKeyId,secretAccessKey,service:'s3',region:'auto'});
 const inbox=makeStore({client,endpoint,bucket}),store=await makeR2(process.env,fetch);
 const apply=process.env.APPLY_CONTENT==='true',id=process.env.CONTENT_REQUEST_ID||process.env.MOVIE_REQUEST_ID||'',kind=process.env.CONTENT_KIND||'movie';
 // Maintenance intentionally does not schedule publication. Each apply run is
 // explicitly initiated; the old DB exporter remains frozen.
 const publicRead=async(key,body)=>{
  for(let i=0;i<3;i++){try{const r=await fetch(origin+'/'+key+'?verify='+await digest(body),{cache:'no-store',signal:AbortSignal.timeout(25000),redirect:'error'});if(r.ok&&await r.text()===body)return}catch{}}
  throw Error('Public readback mismatch: '+key);
 };
 if(!['movie','reading','announcement'].includes(kind))throw Error('Unknown public content kind');
 if(id)console.log('CONTENT_REQUEST '+JSON.stringify(await (kind==='movie'?processMovie({store,inbox,id,apply,publicRead}):processPublic({store,inbox,id,kind,apply,publicRead}))));
 else for(const k of ['movie','reading','announcement'])console.log('CONTENT_QUEUE '+JSON.stringify({kind:k,ids:(await inbox.list(k)).map(key=>key.slice((PREFIX+k+'/').length,-5))}));
 const dir='automation/video-study/inbox',name=id=>dir+'/'+id+'.json';
 const results=await collectSources({inbox,apply,readExisting:async id=>{try{return JSON.parse(await readFile(name(id),'utf8'))}catch(e){if(e.code==='ENOENT')return null;throw e}},save:async(id,record)=>{await mkdir(dir,{recursive:true});await writeFile(name(id),JSON.stringify(record,null,2)+'\n',{flag:'wx'})}});
 if(apply&&results.some(r=>r.status==='ready_for_commit')){
  execFileSync('git',['config','user.name','github-actions[bot]']);execFileSync('git',['config','user.email','41898282+github-actions[bot]@users.noreply.github.com']);
  execFileSync('git',['add','--',dir]);execFileSync('git',['commit','-m','Register verified original source tasks [skip netlify]'],{stdio:'inherit'});
  execFileSync('git',['push','origin','HEAD:main'],{stdio:'inherit'});
 }
 console.log('SOURCE_INBOX '+JSON.stringify(results.map(r=>({...r,status:r.status==='ready_for_commit'?'registered_verified':r.status}))));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
