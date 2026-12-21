const origin='https://aswyecjfjayvrlijmwzl.supabase.co';
const apikey='sb_publishable_cvYDFPLXXh8GsjghlxT34w_g8js-pZ6';
const cookie='__Host-yqx';
const privateHeaders={'Cache-Control':'private, no-store','Netlify-CDN-Cache-Control':'no-store','Referrer-Policy':'no-referrer'};
const reply=(status,headers={})=>new Response(null,{status,headers:{...privateHeaders,...headers}});
const session=(token,age)=>({'Set-Cookie':cookie+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age});
async function verify(token){
 if(!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)||token.length>3800)return null;
 const r=await fetch(origin+'/rest/v1/rpc/sf_my_admission',{method:'POST',headers:{apikey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}',redirect:'error',signal:AbortSignal.timeout(8000)});
 return r.ok?await r.json():null;
}
export default async function guard(req,ctx){
 const url=new URL(req.url), path=url.pathname;
 const bearer=req.headers.get('authorization')?.match(/^Bearer ([^ ]+)$/i)?.[1];
 const saved=req.headers.get('cookie')?.split(/; */).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
 const app=path==='/_app-session';
 const exchange=app||path==='/_admission';
 if(exchange&&(req.method!=='POST'||req.headers.get('origin')!==url.origin))return reply(403);
 if(exchange&&!bearer)return reply(204,session('',0));
 const token=exchange?bearer:saved||bearer||'';
 if(path.startsWith('/data/')){
  if(!token)return reply(401);
  const upstream=globalThis.Netlify?.env?.get('PRIVATE_R2_WORKER');
  if(upstream){
   if(!/^https:\/\/yqxyy-private-resources\.[a-z0-9-]+\.workers\.dev$/.test(upstream))return reply(503);
   if(!['GET','HEAD'].includes(req.method))return reply(405);
   const headers=new Headers({Authorization:'Bearer '+token});
   if(req.headers.has('range'))headers.set('range',req.headers.get('range'));
   try{return await fetch(upstream+path,{method:req.method,headers,redirect:'error',signal:req.signal})}catch{return reply(503)}
  }
 }
 let rights;
 try{rights=await verify(token)}catch{return reply(503)}
 if(exchange){
  if(app&&rights?.enabled===true)return Response.json(rights,{headers:{...privateHeaders,...session(bearer,3600)}});
  return rights?.admin===true?reply(204,session(bearer,3600)):reply(403,session('',0));
 }
 if(path.startsWith('/data/')&&rights?.admin!==true)return reply(rights?.enabled?403:401);
 if(rights?.enabled===true&&/^\/book-download\/[a-z0-9-]+\.pdf$/.test(path)){
  if(rights.little_fox!==true&&/little-?fox|three-kingdoms|journey-to-the-west|rocket-girl/i.test(path))return reply(403);
  req.headers.delete("cookie");req.headers.delete("authorization");
  const pdf=await ctx.next();
  const headers=new Headers(pdf.headers);
  for(const [k,v] of Object.entries(privateHeaders))headers.set(k,v);
  return new Response(pdf.body,{status:pdf.status,headers});
 }
 if(rights?.admin!==true){
  if(req.method==='GET'&&(path==='/'||path==='/index.html')){
   return new Response(login,{headers:{...privateHeaders,'Content-Type':'text/html; charset=utf-8','X-Frame-Options':'DENY','X-Robots-Tag':'noindex'}});
  }
  return reply(rights?.enabled?403:401);
 }
 // Do not forward the site session to third-party rewrites.
 if(req.headers.has('cookie'))req.headers.set('cookie',req.headers.get('cookie').split(/; */).filter(c=>!c.startsWith(cookie+'=')).join('; '));
 const result=await ctx.next();
 const h=new Headers(result.headers);
 for(const [k,v] of Object.entries(privateHeaders))h.set(k,v);
 return new Response(result.body,{status:result.status,headers:h});
}
const login=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>一起学英语 · 管理员登录</title>
<style>body{margin:0;background:#f0f6f3;color:#18352f;font:16px system-ui;display:grid;min-height:100dvh;place-items:center}form{width:min(80vw,340px);padding:32px;background:white;border-radius:20px}input,button{display:block;width:100%;box-sizing:border-box;font:inherit;padding:12px;margin:8px 0 18px;border:1px solid #ccd8d6;border-radius:9px}button{background:#16634e;color:white}p{font-size:14px}</style>
<form><h2>一起学英语</h2><p>仅限管理员登录 · 学员请使用 APP</p><label>邮箱<input required type=email autocomplete=username></label><label>密码<input required type=password autocomplete=current-password></label><button disabled>登录</button><p role=status>正在连接…</p></form>
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
<script>
const form=document.querySelector('form'),button=form.querySelector('button'),msg=document.querySelector('[role=status]');
const params=new URLSearchParams(location.hash.slice(1));
const setup=['invite','recovery'].includes(params.get('type'));
if(setup)history.replaceState(null,'',location.pathname);
const client=supabase.createClient('${origin}','${apikey}',{auth:{detectSessionInUrl:false,persistSession:!setup}});
async function enter(s){
 if(s){
 const r=await fetch('/_admission',{method:'POST',headers:{Authorization:'Bearer '+s.access_token}});
 if(r.status===204){location.reload();return}
 msg.textContent='此账号没有网站管理权限。';
 }else msg.textContent='';
 button.disabled=false;
}
form.onsubmit=async e=>{
 e.preventDefault();button.disabled=true;
 try{const {data,error}=await client.auth.signInWithPassword({email:form.elements[0].value.trim(),password:form.elements[1].value});
 if(error)throw error;await enter(data.session)}catch{msg.textContent='登录失败，请检查账号和网络。';button.disabled=false}
};
if(setup){
 form.querySelector('p').textContent='请为受邀账号设置登录密码';
 const email=form.elements[0],password=form.elements[1];
 email.readOnly=true;password.autocomplete='new-password';password.minLength=8;
 button.textContent='保存新密码';
 form.onsubmit=async e=>{
  e.preventDefault();button.disabled=true;
  try{
   const {error}=await client.auth.updateUser({password:password.value});
   if(error)throw error;
   form.textContent='密码已设置，请在管理员授权后使用 APP 登录。';
   await client.auth.signOut({scope:'local'});
  }catch{msg.textContent='设置失败，请检查密码要求或重新申请邀请。';button.disabled=false}
 };
 client.auth.setSession({access_token:params.get('access_token'),refresh_token:params.get('refresh_token')}).then(({data,error})=>{
  if(error||!data.user?.email)throw Error();
  email.value=data.user.email;msg.textContent='密码至少 8 位';button.disabled=false;
 }).catch(()=>{msg.textContent='链接无效或已过期，请联系管理员。'});
}else client.auth.getSession().then(({data})=>enter(data.session)).catch(()=>{msg.textContent='无法验证会话，请重试。';button.disabled=false});
</script></html>`;

