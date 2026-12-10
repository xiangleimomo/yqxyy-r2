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
  const raw=await r.text();return raw?JSON.parse(raw):[];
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
function reviewEdit(v,r){
 const book=v.data.rows.find(x=>x.id===r.book_id);
 if(!book||v.data.shelf.some(x=>x.id===r.book_id&&x.deleted))throw Error('正式 R2 书目不存在，请核对后处理');
 const common={schemaVersion:1,authorized:true,expected_version:v.version};
 if(r.kind==='delete')return publicRequest('reading',{...common,operation:'shelf',rows:[{id:r.book_id,deleted:true}]});
 if(r.kind!=='edit')throw Error('Invalid private review kind');
 const patch=Object.fromEntries(Object.entries(r.changes||{}).filter(([k])=>['title','title_zh','level','description','source_url','cover_url','audio_url','video_url'].includes(k)));
 // Timestamp is from the stored request, not client or retry clock.
 return publicRequest('reading',{...common,operation:'upsert',row:{...book,...patch,updated_at:r.created_at}});
}
export async function reviewBook({env,fetcher,store,user,request}){
 if(user?.app_metadata?.site_admin!==true||!uuid(request?.request_id))throw Error('Invalid admin review');
 const db=privateDB(env,fetcher),id=request.request_id,note=String(request.note||'').slice(0,1000);
 const [r]=await db('book_change_requests',{id:'eq.'+id,select:'id,book_id,kind,changes,status,publication_request_id,review_note,created_at'});
 if(!r)throw Error('申请不存在');
 if(r.status!=='pending')return {status:r.status,request_id:r.publication_request_id||null};
 if(r.publication_request_id){
  const ref=r.publication_request_id;
  if(!isHash(ref))throw Error('Invalid private review reference');
  const raw=await store.get(PREFIX+'receipts/'+ref+'.json');
  if(raw===null){
   const queued=await store.get(PREFIX+'reading/'+ref+'.json');
   if(queued!==null){if(await digest(queued)!==ref)throw Error('审核请求哈希不一致');return {status:'queued',request_id:ref};}
   const edit=reviewEdit(await current(fetcher),r);
   if(await digest(JSON.stringify(edit))!==ref)throw Error('审核预留版本已变化，需要管理员检查未发布请求');
   const staged=await intake(store,'reading',edit);
   if(staged.id!==ref)throw Error('审核请求身份不一致');
   return {status:'queued',request_id:ref};
  }
  const receipt=JSON.parse(raw);
  if(receipt.status!=='published_verified'||receipt.kind!=='reading'||receipt.request_id!==ref)throw Error('Invalid reading publication receipt');
  const updated=await db('book_change_requests',{id:'eq.'+id,status:'eq.pending',publication_request_id:'eq.'+ref},'PATCH',{status:'approved',reviewed_at:new Date().toISOString()});
  if(updated.length!==1)throw Error('审核结果状态已变化');
  return {status:'approved',request_id:ref};
 }
 if(request.finalize===true)return {status:'pending'};
 if(typeof request.approve!=='boolean')throw Error('请明确审核结果');
 if(!request.approve){
  const updated=await db('book_change_requests',{id:'eq.'+id,status:'eq.pending',publication_request_id:'is.null'},'PATCH',{status:'rejected',review_note:note,reviewed_at:new Date().toISOString()});
  if(updated.length!==1)throw Error('审核状态已变化');return {status:'rejected'};
 }
 const edit=reviewEdit(await current(fetcher),r),ref=await digest(JSON.stringify(edit));
 const updated=await db('book_change_requests',{id:'eq.'+id,status:'eq.pending',publication_request_id:'is.null'},'PATCH',{publication_request_id:ref,review_note:note});
 if(updated.length!==1)throw Error('审核状态已变化，请刷新；未登记发布请求');
 const result=await intake(store,'reading',edit);
 if(result.id!==ref)throw Error('审核请求身份不一致');
 return {status:'queued',request_id:ref};
}
