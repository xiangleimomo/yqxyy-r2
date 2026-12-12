/* Phone/tablet app shell. Desktop routes and layouts remain the original site. */
window.MobileApp = {
  media: matchMedia('(max-width:1100px), (pointer:coarse) and (max-width:1400px)'),
  get active() { return this.media.matches; },
  icon(name) {
    const paths={home:'<path d="m3 10 9-7 9 7v10H3zM9 20v-7h6v7"/>',audiovisual:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m10 8 6 4-6 4z"/><path d="M7 4v3M17 4v3M7 17v3M17 17v3"/>',animation:'<rect x="3" y="4" width="18" height="16" rx="4"/><path d="m10 8 6 4-6 4z"/>',reading:'<path d="M12 6C8 3 3 4 3 4v15s5-1 9 2c4-3 9-2 9-2V4s-5-1-9 2zm0 0v15"/>',mine:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',arrow:'<path d="m9 5 7 7-7 7"/>'};
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.home}</svg>`;
  },
  init() {
    this.header=document.createElement('header');this.header.className='sf-app-header';
    this.header.innerHTML=`<div class="sf-app-header-row"><button class="sf-app-avatar" type="button" data-mobile-account aria-label="我的账户"><img src="assets/icons/account.webp" alt=""></button><a class="sf-app-brand" href="#/home"><strong data-mobile-name>一起学英语</strong><span>让每个故事，成为一次成长</span></a><a class="sf-app-points" href="#/rewards" aria-label="我的积分">⭐ <b data-mobile-points>0</b></a><button class="sf-app-search-toggle" type="button" aria-label="搜索" aria-expanded="false">${this.icon('search')}</button></div><div class="sf-app-search-slot" hidden></div>`;
    document.body.prepend(this.header);
    this.bottom=document.createElement('nav');this.bottom.className='sf-app-bottom';this.bottom.setAttribute('aria-label','移动端主导航');
    this.bottom.innerHTML=[['home','#/home','首页'],['audiovisual','#/mobile-audiovisual','视听'],['reading','#/mobile-reading','阅读'],['mine','#/mobile-me','我的']].map(([key,url,title])=>`<a href="${url}" data-mobile-tab="${key}">${this.icon(key)}<span>${title}</span></a>`).join('');document.body.appendChild(this.bottom);
    const search=document.querySelector('.search-box');this.search=search;this.searchMarker=document.createComment('desktop-search');search.before(this.searchMarker);
    this.header.querySelector('.sf-app-search-toggle').onclick=()=>{
      const slot=this.header.querySelector('.sf-app-search-slot'),open=slot.hidden;slot.hidden=!open;
      this.header.querySelector('.sf-app-search-toggle').setAttribute('aria-expanded',String(open));
      if(open)document.getElementById('globalSearch').focus();
    };
    document.addEventListener('click',event=>{if(this.active&&event.target.closest('[data-mobile-account]'))window.SFCloud?.open();});
    document.addEventListener('sf-access-change',()=>this.refreshIdentity());
    const badge=document.querySelector('#navRewards .nav-points-badge');if(badge)new MutationObserver(()=>this.refreshIdentity()).observe(badge,{childList:true,characterData:true,subtree:true});
    this.media.addEventListener('change',()=>{this.setMode();if(typeof App!=='undefined')App.render();});
    this.setMode();
  },
  setMode() {
    document.body.classList.toggle('sf-mobile-app',this.active);document.documentElement.classList.toggle('sf-mobile-app',this.active);
    if(this.active)this.header.querySelector('.sf-app-search-slot').appendChild(this.search);
    else this.searchMarker.after(this.search);
  },
  refreshIdentity() {
    if(!this.header)return;
    const name=window.SFCloud?.nickname?.()||'一起学英语';
    this.header.querySelector('[data-mobile-name]').textContent=name;
    this.header.querySelector('[data-mobile-points]').textContent=this.app?.getPoints?.()||0;
  },
  sync(app,page,a) {
    this.app=app;this.refreshIdentity();document.body.dataset.mobilePage=page;
    const selected=page==='home'&&!a?'home':['reading','reader','magazines','magazine-reader','series-books','mobile-reading'].includes(page)?'reading':['mobile-me','account','checkin','homework','family','wordbank','writing','honors','rewards'].includes(page)?'mine':'audiovisual';
    this.bottom.querySelectorAll('a').forEach(link=>{const on=link.dataset.mobileTab===selected;if(on)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');});
    const open=!!app.routeSearchQuery?.();
    this.header.querySelector('.sf-app-search-slot').hidden=!open;this.header.querySelector('.sf-app-search-toggle').setAttribute('aria-expanded',String(open));
  },
  section(title,url,content) {return `<section class="sf-app-section"><div class="sf-app-section-head"><h2>${title}</h2>${url?`<a href="${url}">查看全部 ›</a>`:''}</div>${content}</section>`;},
  async home(app) {
    const route=location.hash,uid=window.SFCloud?.user?.id,e=value=>app.escapeHtml(String(value||'')),media=window.MediaShelf,run=(this.homeRun||0)+1;
    this.homeRun=run;
    const specs=[['stories','动画故事','#/home/all'],['kids','儿童动画','#/movies/kids'],['animated','动画大电影','#/movies/animated'],['documentary','纪录片','#/movies/documentary'],['books','绘本阅读','#/reading'],['magazines','期刊杂志','#/magazines']];
    const recentHTML=seriesRows=>{
    const list=seriesRows.filter(row=>!String(row.seriesId).startsWith('movie-')&&row.status!=='coming'&&(!app.isGuest()||!app.isGuestRestrictedLevel(row.level)));
    const progress=Object.values(app.storage('progress')||{}).filter(row=>list.some(series=>series.seriesId===row.seriesId)).sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')))[0];
    const last=list.find(row=>row.seriesId===progress?.seriesId);
    const recent=last?'<a class="sf-app-continue" href="#/lesson/'+e(last.seriesId)+'/'+Number(progress.episodeId)+'"><img src="'+e(last.cover)+'" alt=""><div><span class="sf-app-eyebrow">继续上次的学习</span><h3>'+e(last.titleZh||last.title)+'</h3><p>上次学到第 '+Number(progress.episodeId)+' 集</p></div><span class="sf-app-play" aria-hidden="true">▶</span></a>':'<div class="sf-app-welcome"><div><span class="sf-app-eyebrow">WELCOME TO YQXYY</span><h1>今天，发现一个新世界</h1><p>看故事 · 读绘本 · 探索知识</p></div><img src="assets/nav-icons/animation-story.png" alt=""></div>';

      return recent;
    };
    app.el().innerHTML='<div class="sf-app-dashboard"><div data-home-recent>'+recentHTML([])+'</div><div class="sf-app-home-shelves">'+specs.map(([key,title,href])=>'<div data-home-shelf="'+key+'">'+this.section(title,href,'<div class="sf-app-empty" aria-busy="true">正在加载…</div>')+'</div>').join('')+'</div></div>';
    const dashboard=app.el().querySelector('.sf-app-dashboard'),slots=Object.fromEntries(specs.map(([key])=>[key,dashboard.querySelector('[data-home-shelf="'+key+'"]')]));
    const current=()=>this.homeRun===run&&location.hash===route&&window.SFCloud?.user?.id===uid&&this.active&&dashboard.isConnected;
    const unavailable=(...keys)=>{if(!current())return;for(const [key,title,href] of specs.filter(x=>keys.includes(x[0])))slots[key].innerHTML=this.section(title,href,'<p class="sf-app-empty">暂时无法读取，点击查看全部重试。</p>');};
    let states=media?new Map(Object.entries(media.local())):new Map(),seriesRows=null,movieLibrary=null;
    const drawStories=()=>{if(!current()||!seriesRows)return;dashboard.querySelector('[data-home-recent]').innerHTML=recentHTML(seriesRows);if(!media)return;
      const animationById=new Map(seriesRows.map(row=>[row.seriesId,row]));
      const featuredStories=[
        ['three-kingdoms','三国演义'],['journey-to-the-west','西游记'],
        ['little-fox-rocket-girl-fs0065','火箭女孩'],
        ['little-fox-rocket-girl-s-journey-to-the-west-fs0110','火箭女孩西游记']
      ].flatMap(([id,title])=>{
        const row=animationById.get(id);
        return row&&!['coming','draft','locked'].includes(row.status)?[{...media.animation(row),title}]:[];
      });
      slots.stories.innerHTML=this.section('动画故事','#/home/all',media.cards(app,featuredStories,states));

      media.bindCards(app,slots.stories);
    };
    const drawMovies=()=>{if(!current()||!movieLibrary||!media)return;
      const groups=movieLibrary?.series||[];
      // Homepage editorial picks are independent of catalogue insertion order.
      const filmsById=new Map(groups.flatMap(group=>group.films.map(film=>[film[0],{group,film}])));
      const featured=picks=>picks.flatMap(([id,title])=>{
        const entry=filmsById.get(id);
        if(!entry||!movieLibrary?.playableById?.has(id))return [];
        const card=entry.group.dynamicTv?media.movieSeries(entry.group):media.movieFilm(entry.group,entry.film,movieLibrary.playableById);
        return [{...card,title:title||card.title}];
      });
      const animatedMovies=featured([
        ['dragon-1'],['kung-fu-panda-1'],['zootopia-1'],['despicable-me-1']
      ]);
      const documentaries=featured([
        ['tmdb-tv-13579','蓝色星球'],['tmdb-tv-74313','蓝色星球2'],
        ['tmdb-tv-208929','蓝色星球3'],['tmdb-tv-1044','地球']
      ]);
      const curatedKids=['海绵宝宝','SpongeBob','布鲁伊','Bluey','小猪佩奇','Peppa Pig','汪汪队','PAW Patrol'];
      const kidsGroups=groups.filter(group=>group.dynamicTv&&group.libraryCategory==='kids');
      const score=group=>{const label=(group.titleZh||'')+' '+(group.title||'');const idx=curatedKids.findIndex(name=>label.toLowerCase().includes(name.toLowerCase()));return idx<0?99:idx;};
      const featuredKids=[...kidsGroups].sort((a,b)=>score(a)-score(b)).slice(0,4).map(group=>media.movieSeries(group));
      const pendingKids=[
        ['海绵宝宝','SpongeBob SquarePants','🧽'],
        ['布鲁伊','Bluey','🐶'],
        ['小猪佩奇','Peppa Pig','🐷'],
        ['汪汪队立大功','PAW Patrol','🐾']
      ];
      const placeholders='<div class="sf-app-kids-placeholders">'+pendingKids.map(([name,en,emoji])=>'<article class="sf-app-kids-placeholder"><div class="sf-app-kids-symbol" aria-hidden="true">'+emoji+'</div><strong>'+name+'</strong><small>'+en+'</small><span>待上架</span></article>').join('')+'</div>';
      slots.kids.innerHTML=this.section('儿童动画','#/movies/kids',featuredKids.length?media.cards(app,featuredKids,states):placeholders);
      slots.animated.innerHTML=this.section('动画大电影','#/movies/animated',animatedMovies.length?media.cards(app,animatedMovies,states):'<p class="sf-app-empty">精选动画电影即将呈现</p>');
      slots.documentary.innerHTML=this.section('纪录片','#/movies/documentary',documentaries.length?media.cards(app,documentaries,states):'<p class="sf-app-empty">精选纪录片即将呈现</p>');
      for(const key of ['kids','animated','documentary'])media.bindCards(app,slots[key]);
    };
    const storyJob=app.getJSON('data/series-list.json').then(value=>{seriesRows=value;drawStories();}).catch(()=>unavailable('stories'));
    const movieJob=window.MovieClassroom.getLibrary(app).then(value=>{movieLibrary=value;drawMovies();}).catch(()=>unavailable('kids','animated','documentary'));
    const bookJob=window.BookReader.library(app,false,null,false).then(bookRows=>{if(!current())return;
      const pictureBooks=bookRows.filter(row=>(row.kind||'book')==='book'&&!row.seriesIds?.length).slice(0,4);
      const magazines=bookRows.filter(row=>row.kind==='magazine').slice(0,4);
      slots.books.innerHTML=this.section('绘本阅读','#/reading',pictureBooks.length?window.BookReader.bookCards(app,pictureBooks,'',{compact:true}):'<p class="sf-app-empty">暂无精选绘本</p>');
      slots.magazines.innerHTML=this.section('期刊杂志','#/magazines',magazines.length?window.BookReader.bookCards(app,magazines,'',{compact:true}):'<p class="sf-app-empty">暂无精选期刊</p>');
      window.BookReader.bindBookCards(app,slots.books);window.BookReader.bindBookCards(app,slots.magazines);
    }).catch(()=>unavailable('books','magazines'));
    // Personal progress never blocks any public shelf. Update only story/movie cards once it arrives.
    if(media)media.states(app).then(value=>{if(!current())return;states=value;drawStories();drawMovies();}).catch(()=>{});
    await Promise.allSettled([storyJob,movieJob,bookJob]);
  },
  visual(app) {
    app.el().innerHTML=`<div class="sf-app-reading-home sf-app-visual-home"><div class="sf-app-page-title"><small>WATCH & LISTEN</small><h1>视听，让故事跃然眼前</h1><p>在影像与声音中学习语言、探索世界。</p></div><div class="sf-app-reading-choices sf-app-visual-choices"><a href="#/video-study" class="violet"><img src="assets/nav-icons/movie-class.png" alt=""><div><span>ENGLISH INTENSIVE STUDY</span><h2>视频精学</h2><p>双语字幕、词汇、听写、跟读与测验</p></div>›</a><a href="#/home/all" class="blue"><img src="assets/nav-icons/animation-story.png" alt=""><div><span>ANIMATED STORIES</span><h2>动画故事</h2><p>跟随角色，在故事中学习英语</p></div>›</a><a href="#/movies/kids" class="violet"><img src="assets/nav-icons/animation-story.png" alt=""><div><span>KIDS' CARTOONS</span><h2>儿童动画</h2><p>海绵宝宝、布鲁伊等精彩英语动画剧集</p></div>›</a><a href="#/movies/animated" class="orange"><img src="assets/nav-icons/movie-class.png" alt=""><div><span>ANIMATED MOVIES</span><h2>动画大电影</h2><p>欣赏经典影片，感受真实表达</p></div>›</a><a href="#/movies/documentary" class="mint"><img src="assets/nav-icons/periodicals.png" alt=""><div><span>DOCUMENTARIES</span><h2>纪录片</h2><p>认识自然、人文与科学世界</p></div>›</a></div>${this.section('我的视听内容','',`<div class="sf-app-service-list"><a href="#/home/favorites">⭐ 动画故事收藏 ›</a><a href="#/home/recent">◷ 动画故事观看记录 ›</a><a href="#/movies/favorites">🎬 光影课堂收藏 ›</a><a href="#/movies/recent">◷ 光影课堂观看记录 ›</a></div>`)}</div>`;
  },
  reading(app) {
    app.el().innerHTML=`<div class="sf-app-reading-home"><div class="sf-app-page-title"><small>READING TIME</small><h1>阅读，让故事继续</h1><p>把喜欢的故事，变成每天的陪伴。</p></div><div class="sf-app-reading-choices"><a href="#/reading" class="mint"><img src="assets/nav-icons/picture-books.png" alt=""><div><span>PICTURE BOOKS</span><h2>绘本阅读</h2><p>翻开故事，探索世界</p></div>›</a><a href="#/magazines" class="violet"><img src="assets/nav-icons/periodicals.png" alt=""><div><span>MAGAZINES</span><h2>期刊杂志</h2><p>发现新知，拓展视野</p></div>›</a></div>${this.section('我的阅读','',`<div class="sf-app-service-list"><a href="#/reading/mine/favorites">⭐ 绘本收藏 ›</a><a href="#/reading/mine/recent">◷ 最近阅读 ›</a><a href="#/magazines/mine/favorites">📚 期刊收藏 ›</a><a href="#/reading/local">📂 打开本地绘本 ›</a></div>`)}</div>`;
  },
  mine(app) {
    const e=value=>app.escapeHtml(String(value||'')),user=window.SFCloud?.user;
    const androidAdminLinks=(/YQXYYAndroid\//i.test(navigator.userAgent||'')&&window.SFCloud?.isAdmin?.())?this.section('管理员工具','',`<div class="sf-app-service-list"><a href="#/movie-source-admin"><span>🎬 全站播放源管理</span>›</a><a href="#/movie-admin"><span>📽️ 影视资源管理</span>›</a><a href="#/video-study/admin"><span>视频精学管理</span>›</a></div>`):'';
    const progress=Object.values(app.storage('progress')||{}),series=new Set(progress.map(row=>row.seriesId));
    app.el().innerHTML=`<div class="sf-app-me"><div class="sf-app-profile"><img src="assets/icons/account.webp" alt=""><div><h1>${e(window.SFCloud?.nickname?.()||(user?'我的学习空间':'你好，小小探索家'))}</h1><p>${user?'每一份努力，都值得被看见':'登录后同步学习进度与收藏'}</p></div><button type="button" data-mobile-account>${user?'账户设置':'登录 / 注册'}</button></div><div class="sf-app-stats"><a href="#/home/recent"><b>${series.size}</b><span>学习系列</span></a><a href="#/home/recent"><b>${progress.length}</b><span>学习记录</span></a><a href="#/rewards"><b>${app.getPoints()}</b><span>我的积分</span></a></div>${this.section('我的学习','',`<div class="sf-app-service-list">${[['#/announcements','📢','网站公告'],['#/homework','📝','学习作业'],['#/wordbank','📘','我的单词表'],['#/writing','✍️','英文写作'],['#/home/favorites','⭐','收藏的动画'],['#/home/recent','◷','动画故事记录'],['#/movies/recent','◷','影视观看记录'],['#/reading/mine/recent','📖','绘本阅读记录'],['#/magazines/mine/recent','📖','期刊阅读记录']].map(([url,icon,title])=>`<a href="${url}"><span>${icon} ${title}</span>›</a>`).join('')}</div>`)}${this.section('成长与奖励','',`<div class="sf-app-mini-tools">${[['#/checkin','checkin','每日签到'],['#/honors','honors','我的荣誉'],['#/rewards','rewards','积分奖励']].map(([url,image,title])=>`<a href="${url}"><img src="assets/icons/${image}.webp" alt=""><span>${title}</span></a>`).join('')}</div>`)}${androidAdminLinks}<section class="sf-app-update-panel" id="sfAppUpdatePanel" aria-label="软件版本与更新"><div class="sf-app-update-top"><strong>一起学英语</strong><span id="sfAppVersion">版本查询中…</span></div><p id="sfAppUpdateStatus" role="status">可检查是否有新的安卓安装包</p><button type="button" id="sfAppUpdateButton">检查更新</button></section><a class="sf-app-extra" href="/source-lab/" ${window.SourceAccess?.allowed?'':'hidden style="display:none"'}>片源探索 ›</a></div>`;
    window.YQXYYUpdates?.attach?.(document.getElementById('sfAppUpdatePanel'));
  }
};
MobileApp.init();
