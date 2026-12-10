// Supabase verifies identity only. Content requests use the authenticated
// R2 intake gateway; formal publication is solely GitHub Actions.
window.ContentAdmin={
 async call(action,payload={},timeout=30000){
  const cloud=window.SFCloud,config=window.STORYFOX_SUPABASE;
  if(!cloud?.client||!cloud.user||(!cloud.isAdmin?.()&&action!=='submit_owned_book')||!config?.url||!config.publishableKey)throw Error('请登录具有相应内容权限的账号');
  const uid=cloud.user?.id,session=await cloud.client.auth.getSession();
  if(session.error||!session.data.session?.access_token)throw Error('管理员登录已过期');
  const r=await fetch(config.url+'/functions/v1/content-admin-inbox',{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+session.data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,...payload}),signal:AbortSignal.timeout(timeout)});
  let data;try{data=await r.json()}catch{throw Error('内容提交服务 HTTP '+r.status)}
  if(cloud.user?.id!==uid)throw Error('账号已切换，请重新核对提交状态');
  if(!r.ok)throw Error(data.error||'内容提交失败');
  return data;
 },
 async submitMovie(version,operation,payload){
  if(!/^[a-f0-9]{64}$/.test(version||''))throw Error('请重新加载正式 R2 目录');
  if(!window.confirm('确认本次内容变更具有公开使用授权，并提交 GitHub Actions 审核发布？'))throw Error('已取消提交');
  const result=await this.call('submit_movie',{request:{schemaVersion:1,authorized:true,expected_version:version,operation,...payload}});
  if(result.status!=='queued'||!/^[a-f0-9]{64}$/.test(result.request_id||''))throw Error('提交回执无效');
  return result;
 },
 async publicIndex(kind){
  const path=kind==='reading'?'/data/reading/v2/index.json':kind==='announcement'?'/data/announcements/v1/index.json':null;
  if(!path)throw Error('未知公开目录');
  const r=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('R2公开目录 HTTP '+r.status);
  const data=await r.json();
  if(data.schemaVersion!==(kind==='reading'?2:1)||!/^[a-f0-9]{64}$/.test(data.version||'')||!Array.isArray(data.data?.rows)||kind==='reading'&&!Array.isArray(data.data.shelf))throw Error('R2公开目录格式错误');
  return data;
 },
 async submitPublic(kind,version,operation,payload){
  if(!['reading','announcement'].includes(kind)||!/^[a-f0-9]{64}$/.test(version||''))throw Error('请重新加载正式 R2 目录');
  if(!window.confirm('确认具有公开使用授权，并提交 GitHub Actions 审核发布？'))throw Error('已取消提交');
  const result=await this.call('submit_public',{kind,request:{schemaVersion:1,authorized:true,expected_version:version,operation,...payload}});
  if(result.status!=='queued'||!/^[a-f0-9]{64}$/.test(result.request_id||''))throw Error('提交回执无效');
  return result;
 },
 async status(id){return this.call('status',{id})},
 pendingText(result){return '已提交 R2 待发布请求，尚未上架。请求 ID：'+result.request_id+'。维护期间在 GitHub Actions 手动验收发布。'}
};
