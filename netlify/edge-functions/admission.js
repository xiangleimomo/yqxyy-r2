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
 const exchange=path==='/_admission';
 if(exchange&&(req.method!=='POST'||req.headers.get('origin')!==url.origin))return reply(403);
 if(exchange&&!bearer)return reply(204,session('',0));
 let rights;
 try{rights=await verify(exchange?bearer:saved||bearer||'')}catch{return reply(503)}
 if(exchange)return rights?.admin===true?reply(204,session(bearer,3600)):reply(403,session('',0));
 if(rights?.admin!==true){
  if(req.method==='GET'&&(path==='/'||path==='/index.html')){
   return new Response(login,{headers:{...privateHeaders,'Content-Type':'text/html; charset=utf-8','X-Frame-Options':'DENY','X-Robots-Tag':'noindex'}});
  }
  return reply(rights?.enabled?403:401);
 }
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
const client=supabase.createClient('${origin}','${apikey}',{auth:{detectSessionInUrl:false}});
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
client.auth.getSession().then(({data})=>enter(data.session)).catch(()=>{msg.textContent='无法验证会话，请重试。';button.disabled=false});
</script></html>`;
