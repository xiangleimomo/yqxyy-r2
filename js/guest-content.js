/* Shared homepage selection and guest viewing policy. Public R2 data is not an ACL. */
window.GuestContent=(()=>{
 const stories=[["three-kingdoms","三国演义"],["journey-to-the-west","西游记"],["little-fox-rocket-girl-fs0065","火箭女孩"],["little-fox-rocket-girl-s-journey-to-the-west-fs0110","火箭女孩西游记"]];
 const animated=[["dragon-1"],["kung-fu-panda-1"],["zootopia-1"],["despicable-me-1"]];
 const documentaries=[["tmdb-tv-13579","蓝色星球"],["tmdb-tv-74313","蓝色星球2"],["tmdb-tv-208929","蓝色星球3"],["tmdb-tv-1044","地球"]];
 const kidsNames=["海绵宝宝","SpongeBob","布鲁伊","Bluey","小猪佩奇","Peppa Pig","汪汪队","PAW Patrol"];
 const guest=()=>!window.SFCloud?.user?.id;
 const story=id=>!guest()||stories.some(([x])=>x===id);
 const kids=groups=>{const score=g=>{const label=((g.titleZh||"")+" "+(g.title||"")).toLowerCase();const n=kidsNames.findIndex(x=>label.includes(x.toLowerCase()));return n<0?99:n};return groups.filter(g=>g.dynamicTv&&g.libraryCategory==="kids").sort((a,b)=>score(a)-score(b)).slice(0,4)};
 const bookPicks=(rows,kind)=>rows.filter(r=>(r.kind||"book")===kind&&(kind==="magazine"||!r.seriesIds?.length)).slice(0,4);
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
 return {stories,animated,documentaries,kids,bookPicks,guest,story,movieAllowed,movieGroupAllowed,visibleBooks,gate};
})();
