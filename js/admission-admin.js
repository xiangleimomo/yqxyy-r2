// Administrator controls operate on the exact account found by email.
(()=>{
 const host=document.getElementById('admissionPanel');
 let generation=0;
 document.addEventListener('sf-access-change',()=>{
  const seq=++generation;
  host.replaceChildren();
  const cloud=window.SFCloud;
  if(!cloud?.isAdmin())return;
  host.innerHTML='<details><summary>访问授权管理</summary><form><label>已邀请或已有账号的邮箱<input type=email required></label><button>查询</button></form><p role=status></p><fieldset hidden><label><input type=checkbox>允许 APP 登录</label><label><input type=checkbox>开放 Little Fox</label><label>到期时间（留空为长期）<input type=datetime-local></label><button type=button>保存授权</button></fieldset></details>';
  const [email,allow,fox,until]=host.querySelectorAll('input'), box=host.querySelector('fieldset'),msg=host.querySelector('p'),save=box.querySelector('button');
  let id,epoch=0;
  email.oninput=()=>{epoch++;box.hidden=true;id=null;msg.textContent=''};
  allow.onchange=()=>{fox.disabled=!allow.checked;if(fox.disabled)fox.checked=false};
  host.querySelector('form').onsubmit=async e=>{
   e.preventDefault();email.oninput();const run=epoch;
   try{
    const found=await cloud.client.rpc('sf_admission_lookup',{target_email:email.value.trim()});
    if(found.error||!found.data)throw Error('未找到账号或权限不足。');
    if(found.data===cloud.user.id)throw Error('管理员始终保留访问权限。');
    const {data,error}=await cloud.client.from('sf_admission').select('*').eq('user_id',found.data).maybeSingle();
    if(error)throw Error('读取失败');
    if(seq!==generation||run!==epoch)return;
    id=found.data;allow.checked=!!data?.enabled;fox.checked=!!data?.little_fox;allow.onchange();
    const d=data?.expires_at?new Date(data.expires_at):null;
    until.value=d?new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16):'';
    box.hidden=false;
   }catch(err){if(run===epoch)msg.textContent=err.message}
  };
  save.onclick=async()=>{
   if(!id||seq!==generation||!cloud.isAdmin())return;
   const run=epoch;save.disabled=true;
   try{
    const {error}=await cloud.client.from('sf_admission').upsert({user_id:id,enabled:allow.checked,little_fox:allow.checked&&fox.checked,expires_at:until.value?new Date(until.value).toISOString():null}).select('user_id').single();
    if(run===epoch)msg.textContent=error?'保存失败':'授权已保存';
   }finally{save.disabled=false}
  };
 });
})();