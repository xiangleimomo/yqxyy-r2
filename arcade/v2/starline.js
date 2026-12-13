// Starline Mine · a word trail across four glowing galleries.
ArcadeKit.playStarline=function(){
  'use strict';
  const host=round,signal=host.abort.signal,audio=ArcadeKit.sound(signal);
  const level=(ArcadeCampaign.current()?.index??0)+1;
  const sequence=ArcadeRules.normalize(words).slice(0,4),items=ArcadeRules.shuffle(sequence);
  const exits=[0,26,36,62],lift=4,columns=9;
  const ladders=[
    [[2,6],[1,7],[2,6]],
    [[1,7],[4],[1,7]],
    [[7],[1],[7]]
  ][level-1];
  const rails=[
    [[2,3,4,5],[3,4,5],[],[]],
    [[5,6],[2,3],[5,6],[3,4,5]],
    [[1,2,3],[3,4,5,6],[2,3,4,5],[1,2,3]]
  ][level-1];
  const help='看中文，找对应的英文编号。左右沿平台和光轨走，上下爬梯。按顺序收集词星后，回顶层中央升降梯。点英文听发音，方向键或 WASD 移动，P 暂停。';
  shell('G26','星矿归途',`
    <section class="starline">
      <div class="starline-grid" role="group" aria-label="星矿四层步道，左右沿光轨移动，上下爬梯"></div>
      <div class="starline-console">
        <div class="starline-head"><span>寻找</span><strong class="starline-clue" aria-live="polite"></strong><time class="starline-clock"></time></div>
        <div class="starline-bank"></div>
        <div class="starline-note" role="status"></div>
        <div class="starline-controls">
          <button data-step="-1" aria-label="向左">←</button><button data-step="-9" aria-label="向上">↑</button>
          <button data-step="9" aria-label="向下">↓</button><button data-step="1" aria-label="向右">→</button>
          <button class="starline-sound"></button><button id="arcade-pause">暂停</button>
        </div>
      </div>
      <div class="starline-cover"><div>
        <small>STARLINE MINE</small><h2>星矿归途</h2>
        <p>看中文，找对应的英文编号。<br>左右走光轨，上下爬梯，可以长按方向键。<br>收齐词星后回顶层中央的升降梯。</p>
        <button id="arcade-start">进入星矿</button>
      </div></div>
    </section>`,help);
  const stage=document.querySelector('.starline'),find=s=>stage.querySelector(s);
  ArcadeKit.quality(stage,signal);
  const grid=find('.starline-grid'),bank=find('.starline-bank'),clue=find('.starline-clue'),note=find('.starline-note');
  const clock=find('.starline-clock'),panel=find('.starline-console'),cover=find('.starline-cover');
  const start=find('#arcade-start'),pause=find('#arcade-pause'),sound=find('.starline-sound');
  const fresh=()=>host===round&&!host.done&&!signal.aborted;
  const found=new Set();
  let pos=58,playing=false,held=null,repeat=0,timer=0,remaining=[100,90,80][level-1]*1000,deadline=0;
  const cards=items.map((w,i)=>{
    const card=document.createElement('button'),badge=document.createElement('b'),term=document.createElement('strong');
    card.className='starline-word';card.dataset.sample=i;badge.textContent=i+1;term.textContent=w.en;
    card.setAttribute('aria-label','听发音 '+(i+1)+' '+w.en);
    card.append(badge,term);bank.append(card);
    on(card,'click',()=>{
      if(!fresh()||!playing)return;
      if(!audio.enabled){note.textContent='声音已关';return}
      audio.pronounce(w.en,()=>{if(fresh()&&playing)note.textContent='暂无本地英语发音'});
    });
    return card;
  });
  const row=i=>Math.floor(i/columns);
  const cells=Array.from({length:63},(_,i)=>{
    const b=document.createElement('button'),r=row(i),c=i%columns;
    const sample=exits.indexOf(i);
    const kind=r%2?(ladders[(r-1)/2].includes(c)?'ladder':'air'):
      i===lift?'lift':sample>=0&&items[sample]?'sample':rails[r/2].includes(c)?'rail':'platform';
    b.dataset.cell=i;b.dataset.kind=kind;b.tabIndex=-1;
    const label={lift:'升降梯',sample:'词星 '+(sample+1),rail:'光轨',platform:'平台',ladder:'星梯',air:'空隙'}[kind];
    b.setAttribute('aria-label',(r+1)+'行'+(c+1)+'列 '+label);
    if(kind==='sample'){b.dataset.sample=sample;b.textContent=sample+1}
    if(kind==='air')b.setAttribute('aria-disabled','true');
    if(r%2===0&&r<6&&ladders[r/2].includes(c))b.classList.add('ladder-top');
    if(r%2===0&&r>0&&ladders[(r-2)/2].includes(c))b.classList.add('ladder-bottom');
    grid.append(b);on(b,'click',ev=>{if(!ev.detail&&!held)travel(i)});
    return b;
  });
  const explorer=document.createElement('span');
  explorer.className='starline-explorer';explorer.setAttribute('aria-hidden','true');
  grid.append(explorer);
  function render(message='点英文听发音 · 对准星梯再上下移动'){
    const w=sequence[found.size];
    const ambiguous=w&&items.some(t=>t!==w&&t.zh.trim()===w.zh.trim());
    clue.textContent=w?w.zh+(ambiguous?' · '+(items.indexOf(w)+1)+' 号':''):'回顶层中央升降梯';
    find('.starline-head span').textContent=w?'寻找':'归途';
    note.textContent=message;
    cards.forEach((b,i)=>{
      b.classList.toggle('lit',found.has(i));
      cells[exits[i]].classList.toggle('lit',found.has(i));
    });
    cells[lift].classList.toggle('open',!w);
    sound.textContent=audio.enabled?'声音开':'声音关';sound.setAttribute('aria-pressed',String(audio.enabled));
    updateScore('得分 '+found.size*100+' · '+found.size+'/'+items.length);
  }
  function place(i){
    const last=cells[pos];last.dataset.current='false';last.tabIndex=-1;last.removeAttribute('aria-current');
    if(row(i)===row(pos)&&i!==pos)explorer.classList.toggle('west',i<pos);
    pos=i;const cell=cells[i];cell.dataset.current='true';cell.tabIndex=0;cell.setAttribute('aria-current','step');
    explorer.style.transform='translate('+(i%columns)*100+'%,'+row(i)*100+'%)';
    explorer.classList.toggle('climbing',cell.dataset.kind==='ladder');
    explorer.classList.toggle('hanging',cell.dataset.kind==='rail');
    if(playing)cell.focus({preventScroll:true});
  }
  function cancel(){clearTimeout(repeat);held=null}
  function stop(){clearTimeout(timer);cancel()}
  signal.addEventListener('abort',stop,{once:true});
  function end(win){
    if(!fresh()||!playing)return;
    stop();playing=false;
    finish('G26',found.size*100+(win?100:0),win?'词星归位，旅程完成！':'时间到 · 已收集 '+found.size+' 颗词星',win);
  }
  function tick(){
    if(!playing||!fresh())return;
    remaining=Math.max(0,deadline-performance.now());
    if(!remaining){end(false);return}
    const sec=Math.ceil(remaining/1000);
    clock.textContent=sec+' 秒';clock.classList.toggle('urgent',sec<=10);
    clearTimeout(timer);timer=setTimeout(tick,remaining-(sec-1)*1000+2);
  }
  function step(delta){
    if(!playing||!fresh())return false;
    if(performance.now()>=deadline){end(false);return false}
    const i=pos+delta;
    if(!cells[i]||Math.abs(i%columns-pos%columns)>1)return false;
    const vertical=Math.abs(delta)===columns;
    if(cells[i].dataset.kind==='air'||!vertical&&row(pos)%2){
      note.textContent=vertical?'先移动到星梯的位置':'先爬完这段星梯';return false;
    }
    place(i);
    const n=exits.indexOf(i),w=items[n];
    if(i===lift){
      if(found.size===items.length){end(true);return false}
      note.textContent='收齐词星后，升降梯就会开启';
    }else if(w&&!found.has(n)){
      if(w===sequence[found.size]){
        found.add(n);audio.notes([493,659,880]);
        render(w.en+' · '+w.zh+'  +100');
      }else{audio.notes([370,294]);note.textContent=w.en+' · '+w.zh+'，再找找'}
    }else if(found.size===items.length)note.textContent='升降梯已开启 · 返回顶层中央 +100';
    else note.textContent=vertical?'沿星梯上下，回到平台可左右走':'沿平台和光轨找到词星';
    return true;
  }
  function travel(i){
    if(!playing||!fresh()||!cells[i]||i===pos)return;
    const same=row(i)===row(pos);
    if(!same&&i%columns!==pos%columns){note.textContent='沿同一层走，或对准星梯上下移动';return}
    const delta=Math.sign(i-pos)*(same?1:columns);
    while(pos!==i&&step(delta)){}
  }
  function at(ev){
    const b=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('[data-cell]');
    return b?.parentElement===grid?Number(b.dataset.cell):-1;
  }
  on(grid,'pointerdown',ev=>{
    if(!playing||!fresh()||!ev.isPrimary||ev.button!==0||held)return;
    const i=at(ev);if(i<0)return;
    ev.preventDefault();grid.setPointerCapture(ev.pointerId);
    held={id:ev.pointerId,type:'board',last:i};
  });
  on(grid,'pointermove',ev=>{
    if(held?.type!=='board'||held.id!==ev.pointerId)return;
    const i=at(ev);if(i<0||held.last===i)return;
    held.last=i;travel(i);
  });
  on(grid,'pointerup',ev=>{
    if(held?.type!=='board'||held.id!==ev.pointerId)return;
    const i=at(ev);cancel();if(i>=0)travel(i);
  });
  function beginHold(source,delta){
    held=source;
    const advance=()=>{
      if(held!==source)return;
      source.moved=true;
      if(step(delta)&&held===source)repeat=setTimeout(advance,150);
    };
    repeat=setTimeout(advance,235);
  }
  for(const b of stage.querySelectorAll('[data-step]')){
    const delta=Number(b.dataset.step);
    on(b,'pointerdown',ev=>{
      if(!playing||!fresh()||held||!ev.isPrimary||ev.button!==0)return;
      ev.preventDefault();b.setPointerCapture(ev.pointerId);beginHold({type:'pad',id:ev.pointerId},delta);
    });
    on(b,'pointerup',ev=>{
      if(held?.type!=='pad'||held.id!==ev.pointerId)return;
      const tap=!held.moved;cancel();
      if(tap&&document.elementFromPoint(ev.clientX,ev.clientY)===b)step(delta);
    });
    on(b,'click',ev=>{if(!ev.detail&&!held)step(delta)});
  }
  for(const k of ['pointercancel','lostpointercapture'])on(stage,k,ev=>{if(held?.id===ev.pointerId)cancel()});
  stage.addEventListener('touchcancel',cancel,{capture:true,passive:true,signal});
  function rest(){
    if(!playing||!fresh())return;
    tick();if(!playing)return;
    playing=false;stop();panel.inert=grid.inert=true;cover.hidden=false;
    find('.starline-cover h2').textContent='已暂停';start.textContent='继续探索';start.focus({preventScroll:true});
  }
  on(start,'click',()=>{
    if(!fresh()||playing)return;
    playing=true;deadline=performance.now()+remaining;cover.hidden=true;
    panel.inert=grid.inert=false;tick();cells[pos].focus({preventScroll:true});
  });
  on(pause,'click',rest);on(sound,'click',()=>{audio.toggle();render()});
  on(window,'blur',rest);on(document,'visibilitychange',()=>{if(document.hidden)rest()});
  on(window,'keydown',ev=>{
    if(!fresh()||ev.ctrlKey||ev.altKey||ev.metaKey)return;
    const k=ev.key.toLowerCase();
    if(k==='p'){ev.preventDefault();if(!ev.repeat){if(playing)rest();else if(start.textContent==='继续探索')start.click()}return}
    const delta={a:-1,d:1,w:-9,s:9,arrowleft:-1,arrowright:1,arrowup:-9,arrowdown:9}[k];
    if(!playing||!delta)return;
    ev.preventDefault();if(held||ev.repeat)return;
    if(step(delta)&&playing)beginHold({type:'key',key:k,moved:true},delta);
  });
  on(window,'keyup',ev=>{if(held?.type==='key'&&held.key===ev.key.toLowerCase())cancel()});
  clock.textContent=remaining/1000+' 秒';grid.inert=panel.inert=true;place(pos);render();
};
