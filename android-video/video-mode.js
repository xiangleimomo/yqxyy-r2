/* Isolated video-only mobile edition. Loaded only in the independent APK. */
(function(){
  'use strict';
  const app=App,mobile=window.MobileApp,shelf=window.MediaShelf;
  const e=v=>app.escapeHtml(String(v??''));
  const playable=x=>x&&x.status==='published'&&!x.legacyDuplicateOf&&!!(x.video?.hlsUrl||x.video?.directUrl||x.video?.embedUrl||x.video?.mp4Url);
  const cleanId=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]+$/.test(s);
  const href=(id,n)=>'#/lesson/'+encodeURIComponent(id)+'/'+Number(n);
  const allowed=new Set(['home','movies','movie','movie-series','movie-hub','series','lesson','search','mobile-me','mobile-audiovisual','account']);
  document.documentElement.classList.add('sf-video-edition');
  document.body.classList.add('sf-video-edition');
  document.title='一起看英语';
  mobile.header.querySelector('.sf-app-brand').innerHTML='<strong data-mobile-name>一起看英语</strong><span>纯视频版</span>';
  mobile.bottom.innerHTML=[['home','#/home','首页'],['audiovisual','#/mobile-audiovisual','分类'],['mine','#/mobile-me','我的']].map(([key,url,title])=>'<a href="'+url+'" data-mobile-tab="'+key+'">'+mobile.icon(key)+'<span>'+title+'</span></a>').join('');
  const oldIdentity=mobile.refreshIdentity.bind(mobile);
  mobile.refreshIdentity=function(){oldIdentity();this.header.querySelector('[data-mobile-name]').textContent='一起看英语';};
  const oldSync=mobile.sync.bind(mobile);
  mobile.sync=function(a,p,id){oldSync(a,p,id);document.getElementById('globalSearch').placeholder='搜索中英文片名、动画故事';};
  const oldRender=app.render.bind(app);
  app.render=async function(){
    const [page,a]=this.route();
    if(!allowed.has(page)||(page==='movies'&&a==='episodes')){location.replace('#/home');return;}
    return oldRender();
  };
  app.updateUtilityNav=function(){};
  app.queueSearchSuggestions=function(){this.hideSearchSuggestions();};
  app.globalSearch=function(){
    const q=document.getElementById('globalSearch').value.trim();
    if(q){this.hideSearchSuggestions();location.hash='#/search/'+encodeURIComponent(q);}
  };
  // Learning sequence requirements do not apply to this separate viewing edition.
  // Guest restrictions, publication state and cloud permissions remain unchanged.
  app.canAccessEpisode=function(id,n){return cleanId(id)&&Number(n)>0&&!this.isGuestEpisodeLimit(id,n);};
  app.guestEpisodeGate=function(id){return '<section class="empty"><h2>登录后继续观看</h2><p>游客可观看本系列前 3 集。</p><button class="btn" data-guest-register>登录 / 注册</button><p><a href="#/series/'+e(id)+'">返回选集</a></p></section>';};
  app.guestLevelGate=function(){return '<section class="empty"><h2>登录后观看更多分级</h2><p>游客可浏览 Level 0–3。</p><button class="btn" data-guest-register>登录 / 注册</button><p><a href="#/home/all">返回动画故事</a></p></section>';};
  shelf.nav=function(scope,mode='all'){
    const base=scope==='movies'?'movies':'home';
    const tabs=scope==='movies'?[['animated','动画大电影'],['kids','动画片'],['documentary','纪录片'],['favorites','收藏'],['recent','观看记录']]:[['all','全部故事'],['direct','其他动画'],['favorites','收藏'],['recent','观看记录']];
    return '<nav class="book-reading-tabs" aria-label="视频分类">'+tabs.map(([key,title])=>'<a href="#/'+base+'/'+key+'"'+(mode===key?' aria-current="page"':'')+'>'+title+'</a>').join('')+'</nav>';
  };
  const originalCard=shelf.card.bind(shelf);
  shelf.card=function(a,item,resume='',learning=false,state=null){return originalCard(a,item,resume,false,state);};
  const originalBind=shelf.bindCards.bind(shelf);
  shelf.bindCards=function(a,root=a.el()){
    originalBind(a,root);
    root.querySelectorAll('.media-card .book-cover-trigger').forEach(btn=>{
      const link=btn.parentElement.querySelector('.book-actions a');
      if(link)btn.onclick=()=>link.click();
    });
  };
  const categories=[['#/home/all','动画故事','ANIMATED STORIES','animation-story.png'],['#/movies/kids','动画片','CARTOONS','animation-story.png'],['#/movies/animated','动画大电影','ANIMATED MOVIES','movie-class.png'],['#/movies/documentary','纪录片','DOCUMENTARIES','periodicals.png']];
  const shortcuts='<div class="sf-video-shortcuts"><a href="#/home/recent">故事观看记录</a><a href="#/movies/recent">影视观看记录</a><a href="#/home/favorites">故事收藏</a><a href="#/movies/favorites">影视收藏</a></div>';
  function categoryHTML(){return '<div class="sf-video-categories">'+categories.map(([url,title,en,img])=>'<a href="'+url+'"><img src="assets/nav-icons/'+img+'" alt=""><div><strong>'+title+'</strong><small>'+en+'</small></div><span>›</span></a>').join('')+'</div>';}
  mobile.home=async function(a){a.el().innerHTML='<section class="sf-video-welcome"><small>YQXYY VIDEO</small><h1>一起看英语</h1><p>选择喜欢的影片，直接观看。</p></section>'+categoryHTML()+shortcuts;};
  mobile.visual=mobile.home;
  app.renderHome=function(status='all',level='all'){const mode=this.route()[1];return ['all','direct'].includes(mode)?shelf.render(this,'animation',{mode,level}):mobile.home(this);};
  mobile.mine=function(a){
    const user=window.SFCloud?.user;
    a.el().innerHTML='<section class="sf-app-profile"><img src="assets/icons/account.webp" alt=""><div><h1>'+e(window.SFCloud?.nickname?.()||(user?'我的账号':'游客'))+'</h1><p>收藏和观看记录</p></div><button data-mobile-account type="button">'+(user?'账号设置':'登录 / 注册')+'</button></section>'+shortcuts+'<section class="sf-app-update-panel" id="sfAppUpdatePanel"><div class="sf-app-update-top"><strong>一起看英语 · 纯视频版</strong><span id="sfAppVersion">版本查询中…</span></div><p id="sfAppUpdateStatus" role="status"></p><button type="button" id="sfAppUpdateButton">检查更新</button></section>';
    window.YQXYYUpdates?.attach?.(document.getElementById('sfAppUpdatePanel'));
  };
  app.renderSearch=async function(q){
    const route=location.hash,needle=q.trim().toLowerCase();
    const [stories,library]=await Promise.all([this.getJSON('data/series-list.json'),window.MovieClassroom.getLibrary(this)]);
    if(route!==location.hash)return;
    const storyCards=stories.filter(s=>!String(s.seriesId).startsWith('movie-')&&!['coming','locked','draft','retired'].includes(s.status)&&!this.isGuestRestrictedLevel(s.level)).map(s=>({...shelf.animation(s),search:[s.title,s.titleZh,s.seriesId].join(' ')}));
    const movies=library.series.flatMap(g=>g.dynamicTv?[shelf.movieSeries(g)]:g.films.map(f=>shelf.movieFilm(g,f,library.playableById)));
    const seen=new Set(),items=[...storyCards,...movies].filter(x=>!x.disabled&&[x.title,x.search,x.id].join(' ').toLowerCase().includes(needle)&&!seen.has(x.key)&&seen.add(x.key));
    this.el().innerHTML='<h1 class="sf-video-heading">搜索结果：'+e(q)+'</h1>'+(items.length?shelf.cards(this,items):'<section class="empty">没有找到匹配影片。</section>');
    shelf.bindCards(this);
  };
  app.renderSeries=async function(id){
    if(!cleanId(id)){location.replace('#/home');return;}
    const route=location.hash,{series,episodes}=await this.loadSeries(id);
    if(route!==location.hash)return;
    if(this.movieCourseUnavailable(series))return;
    if(this.isGuestRestrictedLevel(series.level)){this.el().innerHTML=this.guestLevelGate();this.bindGuestEpisodeGate();return;}
    const list=episodes.filter(playable),render=rows=>rows.map(ep=>{
      const n=Number(ep.episodeId),locked=this.isGuestEpisodeLimit(id,n);
      return '<a class="sf-video-episode" href="'+href(id,n)+'">'+this.episodeCover(ep,'episode-thumbnail')+'<div><strong>第 '+this.displayEpisodeNumber(ep)+' 集 · '+e(ep.title)+'</strong><small>'+e(ep.titleZh||'')+'</small></div><span>'+(locked?'登录':'播放')+'</span></a>';
    }).join('');
    this.el().innerHTML='<div class="breadcrumb"><a href="#/home/all">动画故事</a> › '+e(series.seriesTitleZh||series.seriesTitle)+'</div><section class="sf-video-series"><img src="'+e(series.coverImage||'assets/covers/'+id+'.svg')+'" alt=""><div><h1>'+e(series.seriesTitleZh||series.seriesTitle)+'</h1><p>Level '+e(series.level)+' · '+list.length+' 集</p></div></section><label class="sf-video-filter">选集 <input type="search" id="videoEpisodeSearch" placeholder="搜索集数或标题"></label><div id="videoEpisodeList">'+(render(list)||'<section class="empty">暂无已发布视频。</section>')+'</div>';
    const input=document.getElementById('videoEpisodeSearch'),host=document.getElementById('videoEpisodeList');
    this.bindEpisodeCovers(host);
    input.oninput=()=>{const q=input.value.trim().toLowerCase();host.innerHTML=render(list.filter(ep=>[ep.title,ep.titleZh,this.displayEpisodeNumber(ep)].join(' ').toLowerCase().includes(q)));this.bindEpisodeCovers(host);};
  };
  app.renderLesson=async function(id,n){
    if(!cleanId(id)){location.replace('#/home');return;}
    const route=location.hash,{series,episodes}=await this.loadSeries(id);
    if(route!==location.hash)return;
    if(this.movieCourseUnavailable(series))return;
    const ep=episodes.find(x=>Number(x.episodeId)===Number(n));
    if(!playable(ep)){this.el().innerHTML='<section class="empty"><h2>本集暂无已发布视频</h2><a href="#/series/'+e(id)+'">返回选集</a></section>';return;}
    if(this.isGuestRestrictedLevel(series.level)){this.el().innerHTML=this.guestLevelGate();this.bindGuestEpisodeGate();return;}
    if(this.isGuestEpisodeLimit(id,n)){this.el().innerHTML=this.guestEpisodeGate(id);this.bindGuestEpisodeGate();return;}
    this.rememberEpisode(id,n);
    this.disposeHlsPlayers(this.el());
    const list=episodes.filter(playable),idx=list.indexOf(ep),prev=list[idx-1],next=list[idx+1];
    const tab=this.activeLessonTab==='directVideo'&&ep.video.directUrl?'directVideo':'watch';
    this.activeLessonTab='watch';
    const d={seriesId:id,episodeId:n,series,ep,reading:null,vocab:[],quiz:null,phrases:[],grammar:[],review:{}};
    this.el().innerHTML='<div class="breadcrumb"><a href="#/series/'+e(id)+'">返回选集</a></div><section class="sf-video-watch-head"><h1>第 '+this.displayEpisodeNumber(ep)+' 集 · '+e(ep.title)+'</h1><p>'+e(ep.titleZh||series.seriesTitleZh||'')+'</p></section><section id="lessonPanel" class="content-panel">'+(tab==='directVideo'?this.directVideoPanel(d):this.watchPanel(d))+'</section><nav class="sf-video-episode-nav">'+(prev?'<a href="'+href(id,prev.episodeId)+'">上一集</a>':'<span>第一集</span>')+'<a href="#/series/'+e(id)+'">全部选集</a>'+(next?'<a href="'+href(id,next.episodeId)+'">下一集</a>':'<span>最后一集</span>')+'</nav>';
    this.bindLessonPanel(tab,d);
    this.el().querySelectorAll('.mark-complete,[data-act="quiz"]').forEach(el=>el.remove());
    const direct=this.el().querySelector('video.direct-video-player');
    if(direct)shelf.bindPlayer(direct,'anim-'+id,{href:href(id,n),seriesId:id,episodeId:n});
  };
  app.openLearningModal=function(tab,id,n){if(tab==='watch'&&cleanId(id))location.hash=href(id,n);};
  app.start();
})();
