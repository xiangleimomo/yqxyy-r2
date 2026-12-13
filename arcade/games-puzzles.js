// G20 · The Sun Court. Preserve the lesson snake and its edge-to-edge gold word.
Arcade.register('G20',()=>{
  'use strict';
  const host=round,signal=host.abort.signal,audio=ArcadeKit.sound(signal);
  const list=ArcadeRules.shuffle(ArcadeRules.normalize(words)).slice(0,6).sort((a,b)=>b.en.length-a.en.length);
  const cols=Math.min(6,list[0].en.length),board=[],routes=[];
  let cursor=0;
  for(const w of list){
    const route=[];
    for(const ch of w.en){
      const row=Math.floor(cursor/cols),col=row%2?cols-1-cursor%cols:cursor%cols;
      board[row*cols+col]=ch;route.push(row*cols+col);cursor++;
    }
    routes.push(route);
  }
  const rows=Math.ceil(cursor/cols);
  for(let i=0;i<rows*cols;i++)board[i]??=String.fromCharCode(97+(Math.random()*26|0));
  const help='横、竖、斜向连相邻字母，可转弯、倒序。退回上一格可撤销，不可重用格子。金色贯穿词 200 分，其他词 100 分。按方向键移动、回车选格、空格提交，X 提示，Esc 清空，P 暂停。';
  shell('G20','主题单词迷阵',`
    <section class="ruins">
      <div class="ru-play"><div class="ru-grid" role="group" aria-label="字母石板，方向键移动，回车选择，空格提交"></div></div>
      <div class="ru-panel">
        <div class="ru-head">太阳神殿 <span>SUN COURT</span><button id="arcade-pause">暂停</button></div>
        <div class="ru-clues"></div>
        <output class="ru-text"></output>
        <div class="ru-tools"><button data-act="hint">提示 −25</button><button data-act="clear">清空</button><button data-act="submit">提交</button></div>
        <div class="ru-extra"><button data-act="undo">撤回上词</button><button data-act="sound"></button></div>
      </div>
      <div class="ru-start"><div><small>SUN COURT</small><h2>主题单词迷阵</h2>
        <p>点选或拖过相邻字母，可斜连、转弯或倒拼。<br>回到前一格撤销，找齐全部中文线索。</p>
        <p>金色贯穿词 +200 · 其他词 +100</p>
        <button id="arcade-start">开始探索</button></div></div>
    </section>`,help);
  const stage=document.querySelector('.ruins'),$=s=>stage.querySelector(s);
  const grid=$('.ru-grid'),mask=$('.ru-start'),out=$('.ru-text'),start=$('#arcade-start');
  const pause=$('#arcade-pause'),panel=$('.ru-panel');
  ArcadeKit.quality(stage,signal);
  grid.style.setProperty('--cols',cols);grid.style.setProperty('--rows',rows);
  function button(parent,label){
    const b=document.createElement('button');b.type='button';b.textContent=label;parent.append(b);return b;
  }
  const clues=list.map((w,i)=>{
    const b=button($('.ru-clues'),'');
    on(b,'click',()=>{if(live())speak(i)});return b;
  });
  const tiles=board.map((ch,i)=>{
    const b=button(grid,ch);b.dataset.cell=i;b.tabIndex=i===0?0:-1;
    on(b,'click',ev=>{if(!ev.detail&&live()&&!drag)pick(i)});
    return b;
  });
  const found=new Map();
  let path=[],score=0,drag=null,playing=false,focus=0;
  const live=()=>playing&&host===round&&!host.done&&!signal.aborted;
  const text=()=>path.map(i=>board[i]).join('');
  const points=i=>i===0?200:100;
  function speak(i){
    if(!audio.enabled){out.textContent='声音已关';return}
    audio.pronounce(list[i].en,()=>{if(live())out.textContent='暂无本地英语语音'});
  }
  function render(note=''){
    const owners=new Map();
    for(const [k,cells] of found)for(const i of cells)owners.set(i,k);
    tiles.forEach((b,i)=>{
      const j=path.indexOf(i),owner=owners.get(i);
      b.dataset.state=owner===0?'gold':owner!==undefined?'found':j>=0?'selected':'idle';
      b.setAttribute('aria-pressed',String(j>=0));
      b.setAttribute('aria-label',board[i]+(owner!==undefined?' 已找到':j>=0?' 第 '+(j+1)+' 格':''));
      // Explicit routes as well as colors: retain letter contrast in the center.
      const cells=owners.has(i)?found.get(owner):path,idx=cells.indexOf(i);
      const next=idx<0?undefined:cells[idx+1];
      b.classList.toggle('ru-link',next!==undefined);
      if(next!==undefined){
        const dx=next%cols-i%cols,dy=Math.floor(next/cols)-Math.floor(i/cols);
        b.style.setProperty('--angle',Math.atan2(dy,dx)+'rad');
        b.style.setProperty('--len',dx&&dy?'92%':'63%');
      }
      b.classList.toggle('ru-tip',i===path.at(-1));
    });
    clues.forEach((b,i)=>{
      const done=found.has(i),w=list[i];
      b.textContent=(done?'✓ ':'')+(i===0?'贯穿 · ':'')+w.zh+' · '+(done?w.en:w.en.length);
      b.classList.toggle('ru-found',done);b.setAttribute('aria-label','听发音：'+b.textContent);
    });
    out.textContent=note||text()||'点线索听发音 · 连字母找词';
    $('[data-act=undo]').disabled=!found.size;
    $('[data-act=sound]').textContent=audio.enabled?'声音开':'声音关';
    updateScore('得分 '+score+' · '+found.size+'/'+list.length);
  }
  function add(i){
    if(i<0||!tiles[i]||path.at(-1)===i)return;
    if(path.at(-2)===i){path.pop();render();return}
    if(path.includes(i)||tiles[i].dataset.state!=='idle')return;
    const last=path.at(-1);
    if(last!==undefined&&Math.max(Math.abs(Math.floor(last/cols)-Math.floor(i/cols)),Math.abs(last%cols-i%cols))!==1)return;
    path.push(i);render();audio.notes([340+path.length*24],.07);
  }
  function submit(auto=false){
    if(!path.length)return;
    const value=text(),reverse=[...value].reverse().join('');
    const idx=list.findIndex((w,k)=>!found.has(k)&&(w.en===value||w.en===reverse));
    if(idx<0){
      if(!auto){path=[];render('未匹配 · 再试一次');audio.notes([294,220])}
      return;
    }
    found.set(idx,path);path=[];score+=points(idx);
    render(list[idx].en+' +'+points(idx));audio.notes(idx?[523,659]:[523,659,784]);
    if(found.size===list.length){playing=false;finish('G20',score,'主题词全部找到！',true)}
  }
  function pick(i){if(i===path.at(-1)&&path.length>1)submit();else add(i)}
  function act(name){
    if(!live()||drag)return;
    if(name==='submit'){submit();return}
    if(name==='clear')path=[];
    if(name==='hint'){
      const index=list.findIndex((w,i)=>!found.has(i));
      if(index<0)return;
      const used=new Set([...found.values()].flat());
      if(routes[index].some(i=>used.has(i))){render('路线重叠，请先撤回上词 · 未扣分');return}
      path=routes[index].slice(0,2);score=Math.max(0,score-25);
    }
    if(name==='undo'&&found.size){
      const last=[...found.keys()].pop();found.delete(last);
      score=Math.max(0,score-points(last));path=[];render('已撤回 '+list[last].en+' · 扣回对应得分');return;
    }
    if(name==='sound')audio.toggle();
    render();
  }
  function aim(i){
    tiles[focus].tabIndex=-1;focus=i;tiles[i].tabIndex=0;tiles[i].focus({preventScroll:true});
  }
  function cellAt(ev){
    const n=document.elementFromPoint(ev.clientX,ev.clientY);
    return n?.parentElement===grid?Number(n.dataset.cell):-1;
  }
  function cancel(){
    if(!drag)return;
    path=drag.before;drag=null;
    if(live())render();
  }
  on(grid,'pointerdown',ev=>{
    if(!live()||drag||ev.button!==0||!ev.isPrimary)return;
    const i=cellAt(ev);if(i<0)return;
    ev.preventDefault();aim(i);grid.setPointerCapture(ev.pointerId);
    drag={id:ev.pointerId,before:path.slice(),last:i,confirm:i===path.at(-1)&&path.length>1};
    add(i);
  });
  on(grid,'pointermove',ev=>{
    if(!live()||drag?.id!==ev.pointerId)return;
    const i=cellAt(ev);if(i<0||i===drag.last)return;
    drag.last=i;drag.confirm=false;add(i);
  });
  on(grid,'pointerup',ev=>{
    if(!live()||drag?.id!==ev.pointerId)return;
    const i=cellAt(ev);if(i<0){cancel();return}
    const confirm=drag.confirm&&drag.last===i;
    if(i!==drag.last)add(i);
    drag=null;
    if(confirm||path.length>1)submit(!confirm);
  });
  for(const key of ['pointercancel','lostpointercapture'])on(grid,key,ev=>{if(ev.pointerId===drag?.id)cancel()});
  grid.addEventListener('touchcancel',cancel,{capture:true,passive:true,signal});
  on(window,'blur',cancel);
  function rest(){
    if(!live())return;
    cancel();playing=false;mask.hidden=false;panel.inert=grid.inert=true;
    mask.querySelector('h2').textContent='已暂停';start.textContent='继续探索';start.focus();
  }
  on(start,'click',()=>{
    if(host!==round||host.done)return;
    playing=true;mask.hidden=true;panel.inert=grid.inert=false;aim(focus);
  });
  on(pause,'click',rest);
  on(document,'visibilitychange',()=>{if(document.hidden)rest()});
  for(const b of stage.querySelectorAll('[data-act]'))on(b,'click',()=>act(b.dataset.act));
  on(stage,'keydown',ev=>{
    if(!live()||ev.altKey||ev.ctrlKey||ev.metaKey||drag)return;
    const k=ev.key.toLowerCase(),inGrid=grid.contains(ev.target);
    const action={x:'hint',escape:'clear',' ':'submit'}[k];
    if(k==='p'){ev.preventDefault();if(!ev.repeat)rest();return}
    if(action&&(k!==' '||inGrid)){ev.preventDefault();if(!ev.repeat)act(action);return}
    if(!inGrid)return;
    if(k==='enter'){ev.preventDefault();if(!ev.repeat)pick(focus);return}
    const step={arrowleft:-1,arrowright:1,arrowup:-cols,arrowdown:cols}[k];
    if(!step)return;
    ev.preventDefault();
    const i=focus+step;
    if(tiles[i]&&(Math.abs(step)===cols||Math.floor(i/cols)===Math.floor(focus/cols)))aim(i);
  });
  panel.inert=grid.inert=true;render();
});
