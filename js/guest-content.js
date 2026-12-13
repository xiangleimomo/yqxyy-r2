/* Shared homepage selection and guest viewing policy. Public R2 data is not an ACL. */
window.GuestContent=(()=>{
 let stories=[["three-kingdoms","三国演义"],["journey-to-the-west","西游记"],["little-fox-rocket-girl-fs0065","火箭女孩"],["little-fox-rocket-girl-s-journey-to-the-west-fs0110","火箭女孩西游记"]];
 let animated=[["dragon-1"],["kung-fu-panda-1"],["zootopia-1"],["despicable-me-1"]];
 let documentaries=[["tmdb-tv-13579","蓝色星球"],["tmdb-tv-74313","蓝色星球2"],["tmdb-tv-208929","蓝色星球3"],["tmdb-tv-1044","地球"]];
 let kidsNames=["海绵宝宝","SpongeBob","布鲁伊","Bluey","小猪佩奇","Peppa Pig","汪汪队","PAW Patrol"];
 let kidsLimit=4,booksLimit=4,magazinesLimit=4,studyLimit=3;
 const fields=["story_series","animated_movies","documentaries","kids_names","kids_limit","books_limit","magazines_limit","study_limit"];
 let pending=null,lastAttempt=0,lastSuccess=0;
 const snapshot=()=>JSON.parse(JSON.stringify({story_series:stories,animated_movies:animated,documentaries,kids_names:kidsNames,kids_limit:kidsLimit,books_limit:booksLimit,magazines_limit:magazinesLimit,study_limit:studyLimit}));
 const validPairs=(rows,min)=>Array.isArray(rows)&&rows.length<=100&&rows.every(r=>Array.isArray(r)&&r.length>=min&&r.length<=2&&r.every(v=>typeof v==="string"&&v.trim()&&v.length<=200))&&new Set(rows.map(r=>r[0])).size===rows.length;
 function validate(v){
  if(!v||!validPairs(v.story_series,2)||!validPairs(v.animated_movies,1)||!validPairs(v.documentaries,1)||!v.documentaries.every(([id])=>/^tmdb-tv-\d+$/.test(id))||!Array.isArray(v.kids_names)||v.kids_names.length>100||!v.kids_names.every(n=>typeof n==="string"&&n.trim()&&n.length<=200)||!["kids_limit","books_limit","magazines_limit","study_limit"].every(k=>Number.isInteger(v[k])&&v[k]>=0&&v[k]<=100))throw Error("云端权限配置格式无效");
  return JSON.parse(JSON.stringify(Object.fromEntries(fields.map(k=>[k,v[k]]))));
 }
 function apply(row){const v=validate(row);stories=v.story_series;animated=v.animated_movies;documentaries=v.documentaries;kidsNames=v.kids_names;kidsLimit=v.kids_limit;booksLimit=v.books_limit;magazinesLimit=v.magazines_limit;studyLimit=v.study_limit;lastSuccess=Date.now();}
 async function refresh(force=false){
  const c=window.STORYFOX_SUPABASE;if(!c?.url||!c?.publishableKey)return false;
  if(pending){if(!force)return pending;await pending;}
  if(!force&&((lastSuccess&&Date.now()-lastSuccess<60000)||(lastAttempt&&Date.now()-lastAttempt<15000)))return !!lastSuccess;
  lastAttempt=Date.now();const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),3500);
  pending=(async()=>{try{const r=await fetch(c.url.replace(/\/$/,"")+"/rest/v1/site_content_access?id=eq.1&select="+fields.join(","),{headers:{apikey:c.publishableKey,Accept:"application/json"},cache:"no-store",signal:controller.signal});if(!r.ok)throw Error("读取失败");const rows=await r.json();if(!Array.isArray(rows)||rows.length!==1)throw Error("配置缺失");apply(rows[0]);return true;}catch{return false;}finally{clearTimeout(timer);pending=null;}})();
  return pending;
 }
 function mountAdmin(){
  const host=document.getElementById("membershipAccountSettings"),cloud=window.SFCloud,uid=cloud?.user?.id;
  if(!host)return;let panel=document.getElementById("siteContentAccessAdmin");
  if(!uid||!cloud.isAdmin?.()||cloud.authMode!=="account"){panel?.remove();return;}
  if(panel?.dataset.uid===uid)return;panel?.remove();
  panel=document.createElement("details");panel.id="siteContentAccessAdmin";panel.dataset.uid=uid;panel.className="membership-panel";
  const summary=document.createElement("summary");summary.textContent="内容访问权限";panel.append(summary);host.after(panel);
  const notice=document.createElement("p");notice.setAttribute("role","status");panel.append(notice);
  const form=document.createElement("form");form.hidden=true;panel.append(form);
  const labels=["Little Fox 开放系列（每行 ID|中文名称）","动画大电影推荐（每行 ID，可加 |名称）","纪录片推荐（每行 tmdb-tv-ID，可加 |名称）","儿童动画优先名称（每行一个）","儿童动画推荐数量","绘本推荐数量","期刊推荐数量","视频精学每系列游客开放集数"];
  for(const [i,k] of fields.entries()){const wrap=document.createElement("label");wrap.textContent=labels[i];const n=k.endsWith("_limit"),input=document.createElement(n?"input":"textarea");input.name=k;if(n){input.type="number";input.min="0";input.max="100";input.step="1";input.required=true;}else input.rows=4;wrap.append(input);form.append(wrap);}
  const hint=document.createElement("p");hint.textContent="注册用户保持全部开放。此处配置新版客户端可见范围，不改变公开 R2 访问方式。";form.append(hint);
  const button=document.createElement("button");button.type="submit";button.textContent="保存云端权限";form.append(button);
  const current=()=>panel.isConnected&&window.SFCloud?.user?.id===uid&&window.SFCloud?.isAdmin?.()&&window.SFCloud?.authMode==="account";
  const fill=v=>{for(const k of fields)form.elements[k].value=k.endsWith("_limit")?String(v[k]):k==="kids_names"?v[k].join("\n"):v[k].map(r=>r.join("|")).join("\n");};
  let ready=false,busy=false;
  panel.addEventListener("toggle",async()=>{if(!panel.open||ready||busy)return;busy=true;notice.textContent="正在读取…";try{const ok=await refresh(true);if(!current())return;if(!ok)throw Error("云端读取失败，请关闭后重新打开。");fill(snapshot());form.hidden=false;ready=true;notice.textContent="已读取当前配置。";}catch(e){if(current())notice.textContent=e.message;}finally{busy=false;}});
  form.addEventListener("submit",async e=>{e.preventDefault();if(!current()||!ready||busy)return;busy=true;button.disabled=true;
   try{const values={};for(const k of fields){const v=form.elements[k].value;if(k.endsWith("_limit")){if(!v.trim())throw Error("请填写开放数量");values[k]=Number(v);}else{const lines=v.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);values[k]=k==="kids_names"?lines:lines.map(s=>s.split("|").map(t=>t.trim()));}}
    const payload=validate(values),verified=await cloud.client.auth.getUser();if(!current()||verified.error||verified.data?.user?.id!==uid||verified.data.user.app_metadata?.site_admin!==true)throw Error("管理员身份验证失败");
    const {data,error}=await cloud.client.from("site_content_access").update(payload).eq("id",1).select(fields.join(",")).single();if(!current())return;if(error||!data)throw Error(error?.message||"保存失败");apply(data);fill(snapshot());notice.textContent="已保存 Supabase 配置，新版客户端下次读取生效。";
   }catch(err){if(current())notice.textContent=err.message||"保存失败";}finally{busy=false;if(current())button.disabled=false;}
  });
 }
 const guest=()=>!window.SFCloud?.user?.id;
 const story=id=>!guest()||stories.some(([x])=>x===id);
 const kids=groups=>{const score=g=>{const label=((g.titleZh||"")+" "+(g.title||"")).toLowerCase();const n=kidsNames.findIndex(x=>label.includes(x.toLowerCase()));return n<0?99:n};return groups.filter(g=>g.dynamicTv&&g.libraryCategory==="kids").sort((a,b)=>score(a)-score(b)).slice(0,kidsLimit)};
 const bookPicks=(rows,kind)=>rows.filter(r=>(r.kind||"book")===kind&&(kind==="magazine"||!r.seriesIds?.length)).slice(0,kind==="magazine"?magazinesLimit:booksLimit);
 function movieAllowed(id,library,group=null){
  if(!guest())return true;
  const groups=library?.series||[],map=library?.playableById;
  const target=group||groups.find(g=>g.id===id||g.films.some(([x])=>x===id||map?.get(x)?.movieResourceId===id));
  if(target?.dynamicTv){
   const docIds=new Set(documentaries.map(([x])=>x.slice(8)));
   return (target.libraryCategory==="documentary"&&docIds.has(/^library-tv-(\d+)-/.exec(target.id)?.[1]))||kids(groups).some(g=>g.id===target.id);
  }
  if(animated.some(([x])=>x===id||map?.get(x)?.movieResourceId===id))return true;
  return false;
 }
 function movieGroupAllowed(group,library){return !guest()||(group.dynamicTv?movieAllowed(group.id,library,group):group.films.some(([id])=>movieAllowed(id,library,group)))}
 function visibleBooks(rows){if(!guest())return rows;const ids=new Set([...bookPicks(rows,"book"),...bookPicks(rows,"magazine")].map(x=>x.id));return rows.filter(x=>ids.has(x.id)||x.seriesIds?.some(story))}
 function gate(app,message="游客仅可观看首页推荐内容。注册并登录后即可解锁全部内容。"){
  const root=app.el();root.innerHTML='<section class="empty guest-episode-gate"><h2>注册 / 登录后解锁</h2><p></p><button class="btn" type="button" data-guest-register>注册 / 登录</button><p><a class="btn secondary" href="#/home">返回首页</a></p></section>';
  root.querySelector("p").textContent=message;root.querySelector("[data-guest-register]").onclick=()=>window.SFCloud?.open();
 }
 return {get stories(){return stories},get animated(){return animated},get documentaries(){return documentaries},get studyLimit(){return studyLimit},refresh,mountAdmin,kids,bookPicks,guest,story,movieAllowed,movieGroupAllowed,visibleBooks,gate};
})();
