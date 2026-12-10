// Only the account-to-book relation and private review state use Supabase.
// Public content always lives in an authorized R2 request.
import {intake,digest,publicRequest,PREFIX,isHash} from './protocol.mjs';
import {boundedText} from './source-protocol.mjs';
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s);
const publicOrigin='https://pub-bf9dac62ea094bcdae4eca9e743f9b61.r2.dev';
async function current(fetcher){
 const r=await fetcher(publicOrigin+'/data/reading/v2/index.json',{cache:'no-store',signal:AbortSignal.timeout(15000),redirect:'error'});
 const v=JSON.parse(await boundedText(r,8*1024*1024));
 if(v.schemaVersion!==2||!Array.isArray(v.data?.rows)||!Array.isArray(v.data?.shelf)||await digest(JSON.stringify(v.data))!==v.version)throw Error('R2阅读目录无效');
 return v;
}
function privateDB(env,fetcher){
 const secret=env('SUPABASE_SERVICE_ROLE_KEY'),project=env('SUPABASE_URL');
 if(!secret)throw Error('Private ownership service unavailable');
 return async(table,params,method='GET',body,prefer='return=representation')=>{
  if(!['book_ownership','book_change_requests'].includes(table))throw Error('Unexpected private data table');
  const url=new URL(project+'/rest/v1/'+table);
  for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
  const r=await fetcher(url.toString(),{method,headers:{apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json',Prefer:prefer},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('Private relationship operation failed HTTP '+r.status);
  if(r.status===204)return [];
  return r.json();
 };
}
export async function submitOwnedBook({env,fetcher,store,user,authorization,request}){
 if(!uuid(user?.id)||request?.authorized!==true||!/^book-[0-9a-f-]{36}$/.test(request.row?.id||'')||!uuid(request.row.id.slice(5)))throw Error('Invalid authorized parent upload');
 const access=await fetcher(env('SUPABASE_URL')+'/rest/v1/rpc/book_portal',{method:'POST',headers:{authorization,apikey:env('SUPABASE_ANON_KEY'),'Content-Type':'application/json'},body:JSON.stringify({p_action:'access',p_payload:{}}),signal:AbortSignal.timeout(10000)});
 const rights=access.ok?await access.json():null;
 if(!rights?.can_upload||typeof rights.nickname!=='string'||!rights.nickname.trim())throw Error('仅有上传权限的家长或管理员可提交图书');
 const v=await current(fetcher),id=request.row.id;
 if(request.expected_version!==v.version)throw Error('阅读目录已更新，请刷新再提交');
 if(v.data.rows.some(x=>x.id===id)||v.data.shelf.some(x=>x.id===id&&x.deleted))throw Error('该图书编号已存在，不得覆盖');
 const edit=publicRequest('reading',{schemaVersion:1,authorized:true,operation:'create',expected_version:v.version,row:{...request.row,uploader_nickname:rights.nickname}});
 const db=privateDB(env,fetcher),params={book_id:'eq.'+id,select:'user_id'};
 let rows=await db('book_ownership',params);
 if(!rows.length){
  await db('book_ownership',{},'POST',{book_id:id,user_id:user.id},'resolution=ignore-duplicates,return=minimal');
  rows=await db('book_ownership',params);
 }
 if(rows.length!==1||rows[0].user_id!==user.id)throw Error('图书归属冲突');
 // If queue creation fails, the private ID reservation is harmless and
 // retryable by the same account. No public book is created until Actions.
 const result=await intake(store,'reading',edit);
 return {request_id:result.id,status:'queued',book_id:id};
}
export async function reviewBook({env,fetcher,store,user,request}){
 if(user?.app_metadata?.site_admin!==true||!uuid(request?.request_id))throw Error('Invalid admin review');
 const db=privateDB(env,fetcher),id=request.request_id,note=String(request.note||'').slice(0,1000);
 const [r]=await db('book_change_requests',{id:'eq.'+id,select:'id,book_id,kind,changes,status,publication_request_id,review_note'});
 if(!r||r.status!=='pending')throw Error('申请不存在或已处理');
 if(r.publication_request_id){
  if(!isHash(r.publication_request_id))throw Error('Invalid private review reference');
  const raw=await store.get(PREFIX+'receipts/'+r.publication_request_id+'.json');
  if(raw===null)return {status:'queued',request_id:r.publication_request_id};
  const receipt=JSON.parse(raw);
  if(receipt.status!=='published_verified'||receipt.kind!=='reading'||receipt.request_id!==r.publication_request_id)throw Error('Invalid reading publication receipt');
  const updated=await db('book_change_requests',{id:'eq.'+id,status:'eq.pending',publication_request_id:'eq.'+r.publication_request_id},'PATCH',{status:'approved',reviewed_at:new Date().toISOString()});
  if(updated.length!==1)throw Error('审核结果状态已变化');
  return {status:'approved',request_id:r.publication_request_id};
 }
 if(request.finalize===true)return {status:'pending'};
 if(typeof request.approve!=='boolean')throw Error('请明确审核结果');
 if(!request.approve){
  const updated=await db('book_change_requests',{id:'eq.'+id,status:'eq.pending',publication_request_id:'is.null'},'PATCH',{status:'rejected',review_note:note,reviewed_at:new Date().toISOString()});
  if(updated.length!==1)throw Error('审核状态已变化');return {status:'rejected'};
 }
 const v=await current(fetcher),book=v.data.rows.find(x=>x.id===r.book_id);
 if(!book)throw Error('正式 R2 书目不存在，请核对后处理');
 const common={schemaVersion:1,authorized:true,expected_version:v.version};
 let edit;
 if(r.kind==='delete')edit={...common,operation:'shelf',rows:[{id:r.book_id,deleted:true}]};
 else if(r.kind==='edit'){
  const patch=Object.fromEntries(Object.entries(r.changes||{}).filter(([k])=>['title','title_zh','level','description','source_url','cover_url','audio_url','video_url'].includes(k)));
  edit={...common,operation:'upsert',row:{...book,...patch,updated_at:new Date().toISOString()}};
 }else throw Error('Invalid private review kind');
 const result=await intake(store,'reading',edit);
 const updated=await db('book_change_requests',{id:'eq.'+id,status:'eq.pending',publication_request_id:'is.null'},'PATCH',{publication_request_id:result.id,review_note:note});
 if(updated.length!==1)throw Error('审核状态已变化，请核对 R2 待处理请求');
 return {status:'queued',request_id:result.id};
}
