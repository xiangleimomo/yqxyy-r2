window.VideoStudyCatalog=(()=>{
 const categories=["为你推荐","最新视频","英语学习","影视片段","动画","知识科普","日常英语"],levels=["全部难度","A1","A2","B1","B2","C1","C2"];
 const validPath=p=>window.VSStorage.validPath(p);
 const esc=s=>String(s??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));
 const cloud=()=>window.SFCloud;
 // Published catalogue only: deduplicate concurrent loads; refresh frequently.
 const catalogTTL=60000,publicCacheKey="vs-r2-catalog-public-v1";
 let catalogSnapshot=null,catalogFlight=null,catalogIssue="",catalogEpoch=0;
 function cachedPublicR2(){try{const x=JSON.parse(sessionStorage.getItem(publicCacheKey)||"null");return x&&Date.now()-x.at<300000&&Array.isArray(x.items)?x.items.filter(r=>r.status==="published"&&window.VSStorage.isR2(r.course_path)):[]}catch{return []}}
 function savePublicR2(items){try{sessionStorage.setItem(publicCacheKey,JSON.stringify({at:Date.now(),items:items.filter(x=>x.status==="published")}))}catch{}}
 function invalidateCatalogue(){window.PublicCatalog?.preferLive(['video-study-legacy']);catalogEpoch++;catalogSnapshot=null;catalogFlight=null;catalogIssue="";try{sessionStorage.removeItem(publicCacheKey)}catch{}}
 function catalogueScope(){return cloud()?.user?.id||"guest"}
 function cachedRows(){return catalogSnapshot?.scope===catalogueScope()?catalogSnapshot.items:cachedPublicR2()}
 function freshRows(){return catalogSnapshot?.scope===catalogueScope()&&Date.now()-catalogSnapshot.at<catalogSnapshot.ttl?catalogSnapshot.items:null}
 async function legacyRows(admin){const c=cloud()?.client;if(!c)throw Error("旧课程目录暂不可用");let q=c.from("video_study_catalog").select("*");if(!admin)q=q.eq("status","published");q=q.order("sort_order",{ascending:true}).order("updated_at",{ascending:false});if(typeof q.abortSignal==="function")q=q.abortSignal(AbortSignal.timeout(8000));const r=await q;if(r.error)throw r.error;return r.data||[]}
 async function publicLegacyRows(){if(window.PublicCatalog)return window.PublicCatalog.read("video-study-legacy");return legacyRows(false)}
 function mergeRows(legacy,published,admin){const ids=new Set(published.map(x=>x.id));return [...legacy.filter(x=>!ids.has(x.id)),...published.filter(x=>admin||x.status==="published")]}
 async function rows(admin=false){if(admin){const [legacy,published]=await Promise.all([legacyRows(true),window.VSStorage.readCatalog()]);return mergeRows(legacy,published,true)}
  const fresh=freshRows();if(fresh)return fresh;const scope=catalogueScope(),epoch=catalogEpoch;
  if(catalogFlight?.scope===scope&&catalogFlight.epoch===epoch)return catalogFlight.promise;
  const promise=(async()=>{const [legacy,r2]=await Promise.allSettled([publicLegacyRows(),window.VSStorage.readCatalog()]);const errors=[legacy,r2].filter(x=>x.status==="rejected");if(errors.length===2)throw Error("课程目录读取失败，请检查网络后重试");const result=mergeRows(legacy.status==="fulfilled"?legacy.value:[],r2.status==="fulfilled"?r2.value:cachedPublicR2(),false);
   if(epoch===catalogEpoch&&scope===catalogueScope()){catalogIssue=errors.length?"部分课程暂未读取，稍后可刷新重试。":"";if(r2.status==="fulfilled")savePublicR2(r2.value);catalogSnapshot={scope,items:result,at:Date.now(),ttl:errors.length?5000:catalogTTL,registryOK:r2.status==="fulfilled",legacyOK:legacy.status==="fulfilled"}}
   return result
  })();catalogFlight={scope,epoch,promise};try{return await promise}finally{if(catalogFlight?.promise===promise)catalogFlight=null}
 }
 function prefetchLesson(row){if(row?.status==="published"&&window.VSStorage.isRevisionPath(row.course_path))window.VSStorage.readPack(row.course_path).catch(()=>{})}
 function showLesson(app,path){if(!validPath(path))throw Error("课程路径不合法");app.el().classList.add("video-study-shell");app.el().innerHTML='<iframe class="video-study-frame" title="视频精学" allow="autoplay; fullscreen; picture-in-picture; microphone" allowfullscreen></iframe>';app.el().querySelector("iframe").src="/assets/video-study/?embed=1&lesson="+encodeURIComponent(path)}
 const dur=n=>n>0?Math.floor(n/60)+":"+String(n%60).padStart(2,"0"):"";
 const safeCover=s=>{try{const u=new URL(s,location.origin);return u.protocol==="https:"&&s?u.href:""}catch{return ""}};
 // Explicit series metadata takes priority; BV grouping is a fallback only.
 function groups(items){
  const map=new Map();
  for(const x of items){
   if(x.status!=="published")continue;
   const explicit=/^[a-z0-9_-]{1,100}$/.test(x.series_id||"");
   const bv=/^BV[0-9A-Za-z]{10}$/.test(x.bvid||"")?x.bvid:null;
   const key=explicit?"s-"+x.series_id:bv?"bv-"+bv:"c-"+x.id;
   if(!map.has(key))map.set(key,{id:key,episodes:[]});
   map.get(key).episodes.push(x);
  }
  return [...map.values()].map(g=>{
   g.episodes.sort((a,b)=>(Number(a.episode_number)||Number(a.bili_page)||1)-(Number(b.episode_number)||Number(b.bili_page)||1)||(Number(a.segment_start_ms)||0)-(Number(b.segment_start_ms)||0)||(Number(a.sort_order)||0)-(Number(b.sort_order)||0)||a.id.localeCompare(b.id));
   const x=g.episodes[0];
   return {...g,title_zh:x.series_title_zh||x.title_zh||x.title_en,title_en:x.series_title_en||x.title_en||"",cover_url:x.series_cover_url||x.cover_url,category:x.category,featured:g.episodes.some(e=>e.featured)};
  });
 }
 const groupHref=g=>"#/video-study/series/"+encodeURIComponent(g.id);
 const movieId=x=>typeof x?.movie_resource_id==="string"&&/^[A-Za-z0-9_.-]{1,160}$/.test(x.movie_resource_id)&&![".",".."].includes(x.movie_resource_id)?x.movie_resource_id:null;
  const lessonHref=x=>movieId(x)&&/^vs-[a-z0-9_-]{1,97}$/.test(x.id)?"#/movie/"+encodeURIComponent(movieId(x))+"/"+encodeURIComponent(x.id):"#/video-study/lesson/"+encodeURIComponent(x.id);
  async function openMovieLesson(app,id,lessonId){
   const route=location.hash;app.el().textContent="正在读取电影分集课件…";
   try{const items=await rows();if(route!==location.hash)return;const row=items.find(x=>x.id===lessonId&&x.status==="published"&&movieId(x)===id&&x.registry==="r2");if(!row||catalogSnapshot?.registryOK===false)throw Error("课程未发布或影片资源不匹配");
    const pack=window.VSCore.validateMovieLesson(await window.VSStorage.readPack(row.course_path),row);if(route!==location.hash)return;remember(row,items);
    const g=groups(items).find(g=>g.episodes.some(x=>x.id===row.id));window.MovieClassroom.movieLesson={route,id,pack,back:g?groupHref(g):"#/video-study"};
    return await window.MovieClassroom.renderWatch(app,id);
   }catch(e){if(route===location.hash){app.el().textContent="电影分集暂不可用："+(e.message||"读取失败");const a=document.createElement("a");a.href="#/video-study";a.textContent=" 返回视频精学";app.el().append(a)}}
  }
 function completion(x){try{const state=JSON.parse(localStorage.getItem("vs-v1-state:"+catalogueScope()+":"+x.id)||"null");const s=state?.items?.lastSummary?.v;return !!(s?.total>0&&s.passed===s.total)}catch{return false}}
 function visited(g){try{return localStorage.getItem("vs-series-last:"+catalogueScope()+":"+g.id)}catch{return null}}
 function remember(row,items){const g=groups(items).find(g=>g.episodes.some(e=>e.id===row.id));if(g)try{localStorage.setItem("vs-series-last:"+catalogueScope()+":"+g.id,row.id)}catch{}}
 function nextEpisode(id){const g=groups(cachedRows()).find(g=>g.episodes.some(e=>e.id===id));if(!g)return null;return g.episodes[g.episodes.findIndex(e=>e.id===id)+1]||null}
 function cardCover(x){const cover=document.createElement("div");cover.className="vs-cover";const src=safeCover(x.cover_url);if(src){const im=new Image();im.loading="lazy";im.alt="";im.src=src;im.onerror=()=>{im.remove();cover.prepend(document.createTextNode("视频精学"))};cover.append(im)}else cover.textContent="视频精学";return cover}
 async function seriesPage(app,id,route){
  app.el().innerHTML='<section class="vs-catalog"><header><h1>系列选集</h1><a href="#/video-study">返回大厅</a></header><div role="status">正在读取系列…</div></section>';
  let items;try{items=await rows()}catch{if(location.hash===route)app.el().querySelector('[role="status"]').textContent="系列暂不可用，请返回大厅重试";return}
  if(route!==location.hash)return;
  const g=groups(items).find(g=>g.id===id);
  if(!g){app.el().querySelector('[role="status"]').textContent="系列暂无已上架课程";return}
  const root=app.el().querySelector(".vs-catalog");root.querySelector('[role="status"]').remove();
  const hero=document.createElement("div");hero.className="vs-series-hero";const info=document.createElement("div");const n=g.episodes.filter(completion).length;
  info.innerHTML="<h2>"+esc(g.title_zh)+"</h2><p>"+esc(g.title_en)+"</p><p>已完成 "+n+" / "+g.episodes.length+" 集</p>";
  const current=g.episodes.find(x=>x.id===visited(g)&&!completion(x))||g.episodes.find(x=>!completion(x))||g.episodes[0];
  const resume=document.createElement("a");resume.className="vs-series-resume";resume.href=lessonHref(current);resume.textContent=n===g.episodes.length?"重新学习":"继续学习";info.append(resume);hero.append(cardCover(g),info);root.append(hero);
  const h=document.createElement("h2");h.textContent="全部选集";root.append(h);const list=document.createElement("div");list.className="vs-episodes";
  g.episodes.forEach((x,i)=>{const a=document.createElement("a");a.className="vs-episode";a.href=lessonHref(x);const no=x.episode_number||x.bili_page||i+1;a.innerHTML='<span class="vs-episode-no">'+String(no).padStart(2,"0")+'</span><span class="vs-episode-title"><strong>'+esc(x.title_zh||x.title_en)+'</strong><small>'+esc(x.title_en||"")+'</small></span><span>'+esc(completion(x)?"已完成":dur(x.duration_seconds)||"开始学习")+'</span>';a.addEventListener("pointerdown",()=>prefetchLesson(x),{passive:true});list.append(a)});root.append(list);
 }
 async function render(app,mode,id){const route=location.hash;
  if(mode==="admin")return admin(app);
  if(mode==="series")return seriesPage(app,id,route);
  if(mode==="lesson"||mode==="preview"){const isPreview=mode==="preview"&&cloud()?.isAdmin?.();let row;try{const fresh=!isPreview&&freshRows();if(!fresh){app.el().innerHTML='<div class="vs-route-loading" role="status"><span class="vs-loading-spinner"></span></div>'}const r=fresh||await rows(!!isPreview);if(route!==location.hash)return;row=r.find(x=>x.id===id)}catch(e){if(route===location.hash)app.el().innerHTML='<p class="vs-empty">课程暂时无法打开。<a href="#/video-study">返回课程大厅</a></p>';return}if(!row||(!isPreview&&(row.status!=="published"||(row.registry==="r2"&&catalogSnapshot?.registryOK===false)))){app.el().innerHTML='<p class="vs-empty">'+(catalogIssue?"课程目录暂未完整读取，请返回重试。":"课程尚未上架或已下架。")+'<a href="#/video-study">返回课程大厅</a></p>';return}if(!isPreview){prefetchLesson(row);remember(row,cachedRows());if(movieId(row)){location.replace(lessonHref(row));return}}return showLesson(app,row.course_path)}
  app.el().innerHTML='<section class="vs-catalog"><header><h1>视频精学</h1>'+ (cloud()?.isAdmin?.()?'<a href="#/video-study/admin">课程管理</a>':'')+'</header><div class="vs-admin-actions"><input id="vsSearch" type="search" placeholder="搜索中英文课程"><select id="vsLevel">'+levels.map(l=>'<option>'+l+'</option>').join("")+'</select></div><div class="vs-filter" id="vsFilter"></div><div class="vs-list" id="vsList" aria-busy="true"><div class="vs-skeleton"><i></i><span></span></div><div class="vs-skeleton"><i></i><span></span></div></div><div id="vsCatalogStatus" role="status"></div></section>';
  const root=app.el(),list=root.querySelector("#vsList"),filter=root.querySelector("#vsFilter"),search=root.querySelector("#vsSearch"),level=root.querySelector("#vsLevel");let cat=categories[0],items=cachedRows(),ready=!!freshRows()||items.length>0;const catalogStatus=root.querySelector("#vsCatalogStatus");
  function draw(){if(!ready)return;list.setAttribute("aria-busy","false");const term=search.value.trim().toLowerCase();let matched=items.filter(x=>(cat===categories[0]||cat===categories[1]||x.category===cat)&&(level.value===levels[0]||x.cefr===level.value)&&(!term||[x.title_zh,x.title_en,x.series_title_zh,x.series_title_en,x.bvid].join(" ").toLowerCase().includes(term)));if(cat===categories[1])matched.sort((a,b)=>String(b.published_at||"").localeCompare(String(a.published_at||"")));else if(cat===categories[0])matched.sort((a,b)=>Number(b.featured)-Number(a.featured)||a.sort_order-b.sort_order);
    list.replaceChildren();if(!matched.length){list.textContent="暂无符合条件的已上架课程";return}
    list.classList.add("vs-series-grid");
    const matchingIds=new Set(matched.map(x=>x.id)),allGroups=groups(items).filter(g=>g.episodes.some(x=>matchingIds.has(x.id)));
    const order=new Map(matched.map((x,i)=>[x.id,i]));allGroups.sort((a,b)=>Math.min(...a.episodes.map(x=>order.get(x.id)??Infinity))-Math.min(...b.episodes.map(x=>order.get(x.id)??Infinity)));
    for(const g of allGroups){const a=document.createElement("a");a.className="vs-item vs-series-card";a.href=groupHref(g);const detail=document.createElement("div");const done=g.episodes.filter(completion).length;detail.innerHTML='<strong>'+esc(g.title_zh)+'</strong><small>'+esc(g.title_en)+'</small><small>'+g.episodes.length+' 集 · 已完成 '+done+' 集</small>';const progress=document.createElement("progress");progress.max=g.episodes.length;progress.value=done;progress.setAttribute("aria-label","系列学习进度");detail.append(progress);a.append(cardCover(g),detail);list.append(a)}

  }
  for(const c of categories){const b=document.createElement("button");b.textContent=c;b.classList.toggle("active",c===cat);b.onclick=()=>{cat=c;for(const n of filter.children)n.classList.toggle("active",n===b);draw()};filter.append(b)}
  search.oninput=draw;level.onchange=draw;
  if(ready)draw();try{const next=await rows();if(route!==location.hash)return;const changed=JSON.stringify(next)!==JSON.stringify(items);items=next;if(!ready||changed){ready=true;draw()}catalogStatus.textContent=catalogIssue}catch(e){if(route===location.hash){list.setAttribute("aria-busy","false");if(!ready)list.textContent="课程目录暂不可用";catalogStatus.textContent="网络读取失败，请刷新重试。";const retry=document.createElement("button");retry.textContent="重试";retry.onclick=()=>render(app,mode,id);catalogStatus.append(retry)}}
 }
 async function admin(app){
 if(!cloud()?.isAdmin?.()){app.el().textContent="仅站点管理员可管理视频精学";return}
 const c=cloud().client,route=location.hash,A=window.VSAdminCore,M=window.VSMediaCore;
 app.el().innerHTML='<section class="vs-catalog"><header><h1>视频精学管理 <small style="font-size:12px;font-weight:normal">课程管理 1.7.6</small></h1><a href="#/video-study">返回大厅</a></header><form class="vs-admin-form" id="vsAdmin"><label>选择课程<select name="existing"><option value="">新增课程</option></select></label><label>课程类型<select name="source_type"><option value="bilibili">短视频 · B站</option><option value="hls">长视频 · M3U8</option><option value="movie">动画大电影 · 正式影视资源ID</option></select></label><label><span id="vsSourceLabel">B站视频链接 / BV号</span><input name="source_url" placeholder="BV号或B站视频链接"></label><div class="vs-admin-actions"><button type="button" id="vsFetch">获取视频信息及双语字幕</button><button type="button" id="vsBiliLogin" hidden>登录B站账号</button></div><label>课程 ID<input name="id" required pattern="[a-z0-9_-]{1,100}"></label><label>中文标题<input name="title_zh" required maxlength="180"></label><label>英文标题<input name="title_en" maxlength="180"></label><label>分类<select name="category">'+categories.slice(2).map(x=>'<option>'+x+'</option>').join("")+'</select></label><label>难度<select name="cefr">'+levels.slice(1).map(x=>'<option>'+x+'</option>').join("")+'</select></label><label>封面 HTTPS / R2 路径<input name="cover_url"></label><label>时长（秒）<input name="duration_seconds" type="number" min="0" max="86400" value="0"></label><fieldset><legend>双语字幕</legend><label>英文字幕 SRT / VTT / JSON<input name="en_file" type="file" accept=".srt,.vtt,.json"></label><p id="vsEn">未获取英文字幕</p><label>中文字幕 SRT / VTT / JSON<input name="zh_file" type="file" accept=".srt,.vtt,.json"></label><p id="vsZh">未获取中文字幕</p><div id="vsSample"></div><p class="muted">核对视频版本和字幕时间轴，只上传有权公开使用的字幕。英文必需，缺中文可交GPT翻译。APP不会上传最终课程到R2。</p><label class="vs-consent"><input name="authorized" type="checkbox">我已核对字幕与视频版本，并确认有权公开上传字幕及课程资源。</label><button type="button" class="primary" id="vsGenerate">上传原始素材到Pone · 提交GPT制作</button></fieldset><details><summary>已有课程管理（旧版课程）</summary><label>课程包 R2 / Pone 地址<input name="course_path" placeholder="/data/video-study/…/course.json"></label><p>新版课程仅由GitHub Actions发布至R2。</p></details><p id="vsPaths" class="muted"></p><label>推荐<input name="featured" type="checkbox"></label><label>排序（越小越靠前）<input name="sort_order" type="number" value="0" min="0" max="99999"></label><div class="vs-admin-actions"><button type="button" data-state="draft">保存草稿</button><button type="button" id="vsPreview">预览</button><button type="button" class="primary" data-state="published">旧版课程上架</button><button type="button" data-state="offline">下架</button></div><p role="status" id="vsStatus" aria-live="polite"></p></form><section class="vs-admin-form" id="vsTasks"><h2>GPT课程制作任务</h2><button type="button" id="vsRefreshTasks">刷新任务</button><div id="vsTaskList">正在读取…</div></section></section>';
 const form=app.el().querySelector("#vsAdmin"),field=n=>form.elements.namedItem(n),$=id=>form.querySelector("#"+id),status=$("vsStatus");
 let items=[],busy=false,tracks={en:[],zh:[]},existingPack=null,selection=0,trackSource="",nativePending=null;
 const taskList=app.el().querySelector("#vsTaskList"),taskRefresh=app.el().querySelector("#vsRefreshTasks");
 const native=window.YQXStudyNative;
 const version=window.YQXYYAndroidApp;
 if(version){try{const tag=document.createElement("p");tag.className="muted";tag.textContent="APP v"+version.getVersionName()+" · "+String(version.getBuildSha()||"").slice(0,8);form.prepend(tag)}catch{}}
 const say=s=>{status.textContent=s};
 const current=()=>A.source(field("source_type").value,field("source_url").value);
 const sourceKey=s=>s.type+"|"+(s.movie_resource_id||s.url);
 function typeUI(){const type=field("source_type").value,bili=type==="bilibili",movie=type==="movie";$("vsSourceLabel").textContent=bili?"B站视频链接 / BV号":movie?"正式电影资源ID":"M3U8视频直链";field("source_url").placeholder=bili?"BV号或B站视频链接":movie?"tmdb-movie-10193":"https://…/index.m3u8";$("vsFetch").textContent=movie?"核对电影资源并读取已有整片字幕":"获取视频信息及双语字幕";$("vsBiliLogin").hidden=!bili||!native}
 function drawTracks(){
  $("vsEn").textContent=tracks.en.length?"英文字幕："+tracks.en.length+" 条":"未获取英文字幕";
  $("vsZh").textContent=tracks.zh.length?"中文字幕："+tracks.zh.length+" 条":"未获取中文字幕";
  const sample=$("vsSample");sample.replaceChildren();
  if(tracks.en.length&&tracks.zh.length){const paired=A.pair(tracks.en,tracks.zh);const p=document.createElement("p");p.textContent="时间轴匹配："+paired.filter(x=>x.zh).length+" / "+paired.length+" 条英文字幕";sample.append(p);for(const x of paired.slice(0,3)){const line=document.createElement("p");line.textContent=(x.start_ms/1000).toFixed(2)+"s · "+x.en+" / "+(x.zh||"未匹配");sample.append(line)}}
 }
 function resetSource(){tracks={en:[],zh:[]};trackSource="";field("en_file").value="";field("zh_file").value="";field("authorized").checked=false;field("course_path").value="";$("vsPaths").textContent="";drawTracks();typeUI()}
 field("source_type").onchange=resetSource;field("source_url").oninput=resetSource;
 async function reload(selected){items=await rows(true);if(route!==location.hash)return;const s=field("existing");s.replaceChildren(new Option("新增课程",""));for(const x of items)s.add(new Option(x.title_zh+" · "+x.status,x.id));s.value=selected||""}
 async function change(){
  const token=++selection,x=items.find(r=>r.id===field("existing").value);resetSource();existingPack=null;
  for(const n of ["id","title_zh","title_en","category","cefr","cover_url","duration_seconds","course_path","sort_order"])field(n).value=x?.[n]??(n==="category"?categories[2]:n==="cefr"?"A2":n==="sort_order"||n==="duration_seconds"?0:"");
  field("id").readOnly=!!x;field("featured").checked=!!x?.featured;field("source_url").value="";field("source_type").value="bilibili";typeUI();
  if(!x?.course_path)return;
  try{const pack=await readPack(x.course_path);if(token!==selection)return;existingPack=pack;const s=pack.media?.bilibili_url;if(s){field("source_type").value="bilibili";field("source_url").value=s}else if(pack.media?.movie_resource_id){field("source_type").value="movie";field("source_url").value=pack.media.movie_resource_id}else if(pack.media?.video_url){field("source_type").value="hls";field("source_url").value=pack.media.video_url}typeUI();const ref=pack.media?.subtitle_tracks;if(ref)$("vsPaths").textContent="已保存：英文 "+ref.en+"；中文 "+ref.zh;
  }catch(e){if(token===selection)say("已有课程读取失败："+e.message)}
 }
 field("existing").onchange=async()=>{if(busy)return;lock(true);try{await change()}finally{lock(false)}};
 async function auth(){const v=await c.auth.getUser();if(v.error||v.data.user?.app_metadata?.site_admin!==true)throw Error("管理员权限验证失败");const s=await c.auth.getSession();if(!s.data.session?.access_token)throw Error("请重新登录");return s.data.session.access_token}
 async function readPack(path){return window.VSCore.validate(await window.VSStorage.readPack(path))}
 function fillMeta(s,d){if(!field("id").value)field("id").value=s.type==="bilibili"?("vs-bili-"+s.bvid.toLowerCase()+"-p"+s.p):s.type==="movie"?("vs-film-tmdb"+s.movie_resource_id.slice("tmdb-movie-".length)):("vs-hls-"+crypto.randomUUID().slice(0,12));if(!field("title_zh").value&&d.title)field("title_zh").value=d.title;if(!field("cover_url").value&&safeCover(d.cover))field("cover_url").value=d.cover;if(d.duration>0&&d.duration<=86400)field("duration_seconds").value=Math.floor(d.duration)}
 async function requestJSON(url){const r=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(20000)}),d=await r.json();if(!r.ok)throw Error(d.error||"HTTP "+r.status);return d}
 async function publicBili(s){const base="/.netlify/functions/bili-cc-lab?bvid="+encodeURIComponent(s.bvid)+"&p="+s.p,d=await requestJSON(base),out={};for(const lang of ["en","zh"]){const t=A.pickLang(d.tracks||[],lang);if(t){try{const q=await requestJSON(base+"&lan="+encodeURIComponent(t.lan));out[lang]=M.normalizeJSON(q.cues)||[]}catch(e){say(lang+"字幕读取失败："+e.message)}}}return {...d,tracks:out}}
 if(native){native.onmessage=e=>{try{const d=JSON.parse(e.data);if(d.event==="admin_login_result"){say(d.ok?"B站登录已返回，请重新获取字幕以核验账号":"未完成B站登录");return}if(!nativePending||d.request_id!==nativePending.id)return;const p=nativePending;nativePending=null;clearTimeout(p.timer);if(d.event==="admin_cc_error")p.reject(Error(d.message));else if(d.event==="admin_cc_result")p.resolve(d)}catch{}};window.addEventListener("hashchange",()=>{if(nativePending){clearTimeout(nativePending.timer);nativePending.reject(Error("已离开课程管理"));nativePending=null}},{once:true})}
 function nativeBili(s){return new Promise((resolve,reject)=>{const id=crypto.randomUUID();nativePending={id,resolve,reject,timer:setTimeout(()=>{nativePending=null;reject(Error("原生字幕读取超时"))},45000)};native.postMessage(JSON.stringify({action:"admin_cc",request_id:id,bvid:s.bvid,part:s.p}))})}
 $("vsBiliLogin").onclick=()=>{if(native&&!busy)native.postMessage(JSON.stringify({action:"admin_login"}))};
 async function getText(url){const u=new URL(url);if(u.protocol!=="https:"||u.username||u.password)throw Error("字幕地址必须为HTTPS");const r=await fetch(u.href,{credentials:"omit",signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error("字幕读取 HTTP "+r.status);const t=await r.text();if(t.length>2*1024*1024)throw Error("字幕文件太大");return t}
 async function hls(s){const master=await getText(s.url),ts=M.parseHlsSubtitleTracks(master,s.url),out={};if(!ts.length)throw Error("此M3U8没有可识别外挂字幕轨道，请手动导入");
 const failures=[];
 for(const lang of ["en","zh"]){const t=A.pickLang(ts,lang);if(!t)continue;try{const raw=await getText(t.url);let cues=M.parseText(raw);if(!cues.length){if(!/#EXT-X-ENDLIST/.test(raw))throw Error("仅支持完整点播字幕列表");if(/#EXT-X-KEY|#EXT-X-DISCONTINUITY/.test(raw))throw Error("加密或不连续字幕列表需导入已校准字幕");const segments=M.parseHlsSegments(raw,t.url);if(!segments.length||segments.length>1500)throw Error("字幕分段数量异常");cues=[];for(let i=0;i<segments.length;i+=6){const chunk=segments.slice(i,i+6);const results=await Promise.all(chunk.map(async seg=>A.segmentedVtt(await getText(seg.url),seg.offset,seg.duration)));for(const x of results)cues.push(...x);say("读取"+lang+"字幕："+Math.min(i+6,segments.length)+"/"+segments.length+" 段")}}out[lang]=A.track(cues)}catch(e){failures.push(lang+"："+e.message)}}
 return {tracks:out,warning:failures.join("；")};
 }
 function setTrack(lang,rows,s){if(!rows?.length)throw Error("没有有效"+lang+"字幕");if(sourceKey(current())!==sourceKey(s))throw Error("视频地址已改变，请重新获取字幕");tracks[lang]=A.track(rows);trackSource=sourceKey(s);field("authorized").checked=false;field("course_path").value="";$("vsPaths").textContent="";drawTracks()}
 function lock(value){busy=value;for(const n of form.querySelectorAll("input,select,button"))n.disabled=value}
 $("vsFetch").onclick=async()=>{if(busy)return;lock(true);try{await auth();const s=current();fillMeta(s,{});say("正在读取视频与字幕…");let d;if(s.type==="bilibili"){d=native?await nativeBili(s):await publicBili(s);if(Array.isArray(d.tracks))d.tracks=Object.fromEntries(d.tracks.map(x=>[x.language,x.cues]))}else if(s.type==="movie"){
 const row=(await window.MovieLibrary.catalog()).find(r=>r.id===s.movie_resource_id&&r.media_type==="movie"&&r.published===true);
 if(!row)throw Error("R2正式电影目录未找到该资源，请先登记并同步目录");
 d={title:row.title_zh,cover:row.poster_url};
 if(!field("title_en").value)field("title_en").value=row.title||"";
 fillMeta(s,d);
 try{d.tracks=await window.VSStorage.readMovieTracks(s.movie_resource_id)}catch{d.warning="原始整片字幕未发布，请导入已校准的双语字幕。"}
 }else d=await hls(s);fillMeta(s,d);for(const lang of ["en","zh"])if(d.tracks?.[lang]?.length)setTrack(lang,d.tracks[lang],s);say("读取结果：英文 "+tracks.en.length+" 条，中文 "+tracks.zh.length+" 条。"+(d.warning||"")+(tracks.en.length&&tracks.zh.length?" 请核对后保存课程。":" 缺失的语言可登录B站或手动导入。"))}catch(e){say(e.message+"；可手动导入字幕。")}finally{lock(false)}};
 for(const lang of ["en","zh"])field(lang+"_file").onchange=async()=>{try{const f=field(lang+"_file").files[0];if(!f||f.size>2*1024*1024)throw Error("请选择不超过2MB的字幕文件");const s=current(),token=selection;fillMeta(s,{});const parsed=M.parseText(await f.text());if(token!==selection)throw Error("课程已切换，请重新导入");setTrack(lang,parsed,s);say("字幕已导入，待核对及上传")}catch(e){say(e.message)}};
 async function refreshTasks(){
  taskRefresh.disabled=true;
  try{
   await auth();const q=await c.from("video_study_source_tasks").select("*").order("created_at",{ascending:false}).limit(100);
   if(q.error)throw q.error;let published=[],warning="";try{published=await window.VSStorage.readCatalog()}catch(e){warning=e.message}
   const byTask=new Map(published.map(x=>[x.task_id,x]));taskList.replaceChildren();
   if(warning){const w=document.createElement("p");w.textContent=warning;taskList.append(w)}
   if(!q.data?.length){taskList.append(document.createTextNode("暂无待制作任务"));return}
   const stages={pending:"待GPT制作",authoring:"GPT制作中",queued:"待R2发布",failed:"处理失败",published:"已上架（待目录核验）"};
   for(const t of q.data){const d=document.createElement("div");d.className="vs-task";const p=document.createElement("strong"),pub=byTask.get(t.task_id);p.textContent=t.title_zh+" · "+(pub?(pub.status==="published"?"已上架":"已下架"):(stages[t.stage]||t.stage)+(t.stage==="pending"&&!t.zh_count?"（待翻译）":""));const m=document.createElement("p");m.textContent="英文 "+t.en_count+" 条 / 中文 "+t.zh_count+" 条 · "+t.task_id.slice(0,10);const link=document.createElement("a");link.textContent="查看素材索引";link.href=t.source_url;link.target="_blank";link.rel="noopener noreferrer";const copy=document.createElement("button");copy.type="button";copy.textContent="复制素材地址";copy.onclick=async()=>{try{await navigator.clipboard.writeText(t.source_url);copy.textContent="已复制"}catch{copy.textContent="请长按素材链接复制"}};d.append(p,m,link,copy);if(t.note){const n=document.createElement("p");n.textContent=t.note;d.append(n)}if(pub?.status==="published"){const v=document.createElement("a");v.textContent="查看已发布课程";v.href="#/video-study/lesson/"+encodeURIComponent(pub.id);d.append(v)}taskList.append(d)}
  }catch(e){taskList.textContent="任务读取失败："+e.message}finally{taskRefresh.disabled=false}
 }
 taskRefresh.onclick=refreshTasks;
 $("vsGenerate").onclick=async()=>{if(busy)return;lock(true);try{
  const s=current();fillMeta(s,{});
  if(field("existing").value)throw Error("原始素材采集请选择新增课程；已上架课程通过GPT审核发布修订");
  if(!field("authorized").checked)throw Error("请先确认原始素材公开使用授权");
  if(trackSource!==sourceKey(s)||!tracks.en.length)throw Error("请先取得当前视频的有效英文字幕");
  if(s.type==="movie"&&!(await window.MovieLibrary.catalog()).some(r=>r.id===s.movie_resource_id&&r.media_type==="movie"&&r.published===true))throw Error("R2正式电影目录尚未登记，请先同步");
  if(!/^vs-[a-z0-9_-]{1,97}$/.test(field("id").value))throw Error("新课程ID须以vs-开头");
  if(!field("title_zh").value.trim())throw Error("请填写中文标题");
  if(items.some(x=>x.id===field("id").value))throw Error("课程ID已存在");
  if(!confirm("仅将原始素材上传至公开Pone，并提交GPT制作？不会上架课程或写入R2。"))return;
  say("正在上传素材并读回核验…");
  const task=await window.VSStorage.submitSource({authorized:true,course_id:field("id").value.trim(),title_zh:field("title_zh").value.trim(),title_en:field("title_en").value.trim(),category:field("category").value,cefr_hint:field("cefr").value,cover_url:field("cover_url").value.trim(),duration_seconds:Number(field("duration_seconds").value)||0,video:s,en:tracks.en,zh:tracks.zh},await auth());
  $("vsPaths").textContent="素材索引："+task.source_url;say("Pone素材已验证并登记任务；待GPT制作，尚未上架。");await refreshTasks();
 }catch(e){say(e.message)}finally{lock(false)}};
 async function save(state,preview=false){if(busy||!form.reportValidity())return;lock(true);try{await auth();const selected=items.find(x=>x.id===field("existing").value);if(!selected||selected.registry==="r2")throw Error("新版课程由GitHub Actions发布和管理；此操作仅适用于已存在的旧课程");const row={};for(const n of ["id","title_zh","title_en","category","cefr","cover_url","course_path"])row[n]=field(n).value.trim();if(!validPath(row.course_path))throw Error("请先上传课程包或填写有效R2/Pone地址");if(items.some(x=>x.id===row.id)&&field("existing").value!==row.id)throw Error("课程ID已存在，请从已有课程列表选择，不覆盖其他课程");if(row.cover_url&&!safeCover(row.cover_url))throw Error("封面须为HTTPS路径");row.duration_seconds=Number(field("duration_seconds").value)||0;row.sort_order=Number(field("sort_order").value)||0;row.featured=field("featured").checked;row.status=state;row.updated_at=new Date().toISOString();
 if(state!=="offline"){const p=await readPack(row.course_path);if(p.status!=="published"||p.course.id!==row.id)throw Error("课程包审核状态或课程ID不一致");if(field("source_url").value){const value=field("source_url").value.trim();if(value!==(p.media?.bilibili_url||p.media?.video_url)){const s=current(),actual=p.media?.bilibili_url?A.source("bilibili",p.media.bilibili_url):A.source("hls",p.media.video_url);if(sourceKey(s)!==sourceKey(actual))throw Error("视频地址已变更，请先重新生成或上传课程包")}}if(!p.media?.bilibili_url&&!p.media?.video_url)throw Error("课程包缺少视频源")}
 if(state==="published")row.published_at=items.find(x=>x.id===row.id)?.published_at||row.updated_at;
 const q=await c.from("video_study_catalog").upsert(row,{onConflict:"id"}).select("id");if(q.error||!q.data?.length)throw q.error||Error("保存失败");invalidateCatalogue();say("已保存："+state);await reload(row.id);await change();if(preview)location.hash="#/video-study/preview/"+row.id
 }catch(e){say(e.message||"操作失败")}finally{lock(false)}}
 for(const b of form.querySelectorAll("[data-state]"))b.onclick=()=>save(b.dataset.state);
 $("vsPreview").onclick=()=>{if(busy)return;const old=items.find(x=>x.id===field("existing").value);if(old&&old.course_path===field("course_path").value){location.hash="#/video-study/preview/"+old.id;return}if(old?.status==="published"){say("当前有已上架版本。请明确保存草稿或审核上架后再预览新版本，避免预览意外下架。");return}save("draft",true)};
 try{await reload();await change();await refreshTasks()}catch(e){say(e.message||"目录读取失败")}
 }
 return {render,groups,nextEpisode,lessonHref,openMovieLesson};
})();