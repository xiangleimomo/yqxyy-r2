/* G06 greenhouse presentation. Original ArcadeRules owns the board and line geometry. */
globalThis.ArcadeWordSearch = function (puzzle) {
  const found=new Set(), roots=new Set(), audio=ArcadeKit.sound(round.abort.signal);
  const wordsList=puzzle.entries.map((w,i)=>`<button type="button" data-word="${i}" aria-label="听 ${esc(w.en)} 的发音"><b>${esc(w.en)}</b><small>${esc(w.zh)}</small></button>`).join('');
  const grid=puzzle.grid.flatMap((row,r)=>row.map((char,c)=>`<button type="button" data-r="${r}" data-c="${c}" tabindex="${r===0&&c===0?0:-1}" aria-label="第 ${r+1} 行，第 ${c+1} 列：${esc(char)}">${esc(char)}</button>`)).join('');
  shell('G06','单词找找看',`<div class="canopy"><div class="canopy-head"><div><p>THE CARTOGRAPHER’S GREENHOUSE</p><h2>温室寻词</h2></div><button type="button" id="canopy-sound" aria-pressed="true">声音</button></div>
  <div class="canopy-layout"><div class="canopy-play"><div class="canopy-scroll" role="region" aria-label="字母棋盘滚动区"><div class="search classic-search" style="--size:${puzzle.size}" role="group" aria-label="找词字母棋盘">${grid}</div></div>
  <div class="canopy-pan" hidden><button type="button" data-pan="-1" aria-label="查看棋盘左边">← 棋盘</button><button type="button" data-pan="1" aria-label="查看棋盘右边">棋盘 →</button></div>
  <p id="selection-hint" role="status">拖动划词，或依次点起点和终点。</p></div><div class="canopy-words"><h3>本盘词语</h3><div class="wordlist">${wordsList}</div><p id="canopy-audio-status" role="status"></p></div></div></div>`,
  '横、竖、斜线都有效，可以反向。拖动或点起点和终点；键盘方向键移动，回车选点，Esc 取消。点右侧词条听发音。');
  const $=s=>document.querySelector(s), root=$('.canopy'), board=$('.canopy .search'), scroll=$('.canopy-scroll'), pan=$('.canopy-pan'), hint=$('#selection-hint');
  ArcadeKit.quality(root,round.abort.signal);
  const cells=[...board.children], at=p=>cells[p.r*puzzle.size+p.c], same=(a,b)=>a?.r===b?.r&&a?.c===b?.c;
  const point=b=>({r:+b.dataset.r,c:+b.dataset.c});
  let start=null,cursor=point(cells[0]), selection=[], gesture=null, current=cells[0];
  function focus(p,move=false){
    if(!at(p))return;
    cursor=p;current.tabIndex=-1;current=at(p);current.tabIndex=0;
    if(move){current.focus({preventScroll:true});const b=current.getBoundingClientRect(),s=scroll.getBoundingClientRect();
     if(b.left<s.left+6)scroll.scrollLeft-=s.left+6-b.left;
     if(b.right>s.right-6)scroll.scrollLeft+=b.right-s.right+6;
    }
  }
  function redraw(){const active=new Set(selection.map(at));for(const b of cells){
    b.classList.toggle('sel',active.has(b));b.classList.toggle('origin',!!start&&b===at(start));b.classList.toggle('found',roots.has(b));}}
  function preview(end){selection=ArcadeRules.line(start,end);redraw();}
  function clear(message){start=null;selection=[];redraw();if(message)hint.textContent=message;}
  function count(){updateScore(`已找到 ${found.size}/${puzzle.entries.length}`);}
  function choose(p){
    focus(p);if(!start){start=p;preview(p);hint.textContent='起点已选，选择同一条直线上的终点。';return;}
    preview(p);if(selection.length<2){clear('需要选一条至少两个字母的直线。');return;}
    const str=selection.map(q=>puzzle.grid[q.r][q.c]).join(''),rev=[...str].reverse().join('');
    const i=puzzle.entries.findIndex((w,n)=>!found.has(n)&&(w.en===str||w.en===rev));
    if(i<0){clear('这段不是尚未找到的目标词，再试试。');audio.notes([190,169]);return;}
    found.add(i);selection.forEach(q=>roots.add(at(q)));
    const w=puzzle.entries[i],item=root.querySelector(`[data-word="${i}"]`);item.classList.add('done');item.setAttribute('aria-label',`已找到 ${w.en}，听发音`);
    count();clear(`找到 ${w.en} · ${w.zh}`);audio.notes([392,523,659]);
    if(found.size===puzzle.entries.length)finish('G06',found.size*100,'全部找到了！');
  }
  function hit(e){const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('.classic-search button');return b&&board.contains(b)?point(b):null;}
  on(board,'pointerdown',e=>{
    if(round.done||gesture||e.button!==0)return;
    const p=hit(e);if(!p)return;e.preventDefault();
    const second=!!start;if(!start)start=p;
    gesture={id:e.pointerId,p,second,drag:false};focus(p);preview(p);board.setPointerCapture(e.pointerId);
  });
  on(board,'pointermove',e=>{if(!gesture||e.pointerId!==gesture.id)return;
    const p=hit(e);if(!p)return;if(!same(p,gesture.p))gesture.drag=true;preview(p);});
  on(board,'pointerup',e=>{
    if(!gesture||e.pointerId!==gesture.id)return;
    const g=gesture,p=hit(e);gesture=null;if(!p){clear('选择棋盘内的终点。');return;}
    if(g.drag||g.second)choose(p);else {preview(p);hint.textContent='起点已选，选择同一条直线上的终点。';}
  });
  function cancel(e){if(gesture&&gesture.id===e.pointerId){gesture=null;clear('选择已取消。');}}
  on(board,'pointercancel',cancel);on(board,'lostpointercapture',cancel);
  on(board,'keydown',e=>{
    if(round.done||e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.key==='Escape'){e.preventDefault();clear('选择已取消。');return;}
    const delta={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[e.key];if(!delta)return;
    e.preventDefault();const p={r:cursor.r+delta[0],c:cursor.c+delta[1]};
    if(p.r<0||p.c<0||p.r>=puzzle.size||p.c>=puzzle.size)return;focus(p,true);if(start)preview(p);
  });
  for(const b of cells){
    on(b,'focus',()=>focus(point(b)));
    on(b,'click',e=>{if(e.detail===0&&!round.done)choose(point(b));});
  }
  for(const b of root.querySelectorAll('[data-word]'))on(b,'click',()=>{const w=puzzle.entries[+b.dataset.word];audio.pronounce(w.en,()=>{$('#canopy-audio-status').textContent='当前设备没有可用的英语朗读声音。';});});
  const sound=$('#canopy-sound');sound.setAttribute('aria-pressed',String(audio.enabled));on(sound,'click',()=>sound.setAttribute('aria-pressed',String(audio.toggle())));
  const size=()=>{pan.hidden=scroll.scrollWidth<=scroll.clientWidth+2;};
  if(typeof ResizeObserver==='function'){const ro=new ResizeObserver(size);ro.observe(scroll);round.abort.signal.addEventListener('abort',()=>ro.disconnect(),{once:true});}else{on(window,'resize',size);}
  for(const b of pan.querySelectorAll('button'))on(b,'click',()=>{scroll.scrollLeft+=+b.dataset.pan*scroll.clientWidth*.72;});
  count();size();
};
