// Sky Courier. The route scrolls behind fixed word rings; each word scores only on delivery.
ArcadeKit.playCourier=function(){
  'use strict';
  const host=round,signal=host.abort.signal,audio=ArcadeKit.sound(signal);
  const level=(ArcadeCampaign.current()?.index??0)+1;
  const sequence=ArcadeRules.normalize(words).slice(0,4),items=ArcadeRules.shuffle(sequence);
  const rings=[8,12,36,40],mailbox=3,columns=7;
  const help='读中文，带纸信穿过对应英文编号的风环，再送到顶部红邮筒。点英文可以听发音。用方向键或 WASD 沿云路移动，也可以点同排、同列或拖动。P 暂停。';
  shell('G27','云上信使',`
    <section class="courier">
      <div class="courier-sky">
        <div class="courier-clouds" aria-hidden="true"><i></i><i></i><i></i></div>
        <div class="courier-grid" role="group" aria-label="云端邮路，方向键移动，P 暂停">
          <svg viewBox="0 0 700 700" preserveAspectRatio="none" aria-hidden="true"><polyline /></svg>
        </div>
      </div>
      <div class="courier-console">
        <div class="courier-head"><span>寻找</span><strong class="courier-clue"></strong><time class="courier-clock"></time></div>
        <div class="courier-bank"></div>
        <div class="courier-note" role="status"></div>
        <div class="courier-controls">
          <button data-step="-1" aria-label="向左">←</button><button data-step="-7" aria-label="向上">↑</button>
          <button data-step="7" aria-label="向下">↓</button><button data-step="1" aria-label="向右">→</button>
          <button class="courier-sound"></button><button id="arcade-pause">暂停</button>
        </div>
      </div>
      <div class="courier-cover"><div>
        <small>SKY COURIER</small><h2>云上信使</h2>
        <p>看中文，找英文，穿过对应编号的风环。<br>把信送到顶部红邮筒，每封 +100。<br>用方向键、点同排同列或拖动移动。</p>
        <button id="arcade-start">开始送信</button>
      </div></div>
    </section>`,help);
  const stage=document.querySelector('.courier'),find=s=>stage.querySelector(s);
  ArcadeKit.quality(stage,signal);
  const grid=find('.courier-grid'),bank=find('.courier-bank'),clue=find('.courier-clue'),note=find('.courier-note');
  const clock=find('.courier-clock'),panel=find('.courier-console'),cover=find('.courier-cover');
  const start=find('#arcade-start'),sound=find('.courier-sound'),trail=find('polyline');
  const fresh=()=>host===round&&!host.done&&!signal.aborted;
  const sent=new Set(),steps=[];
  let pos=38,carried=-1,playing=false,held=null,repeat=0,timer=0,remaining=[110,100,90][level-1]*1000,deadline=0;
  const cards=items.map((w,i)=>{
    const b=document.createElement('button'),badge=document.createElement('b'),term=document.createElement('strong');
    b.className='courier-word';b.dataset.ring=i;badge.textContent=i+1;term.textContent=w.en;
    b.setAttribute('aria-label','听发音 '+(i+1)+' '+w.en);b.append(badge,term);bank.append(b);
    on(b,'click',()=>{
      if(!fresh()||!playing)return;
      if(!audio.enabled){note.textContent='声音已关';return}
      audio.pronounce(w.en,()=>{if(fresh()&&playing)note.textContent='暂无本地英语发音'});
    });
    return b;
  });
  const row=i=>Math.floor(i/columns);
  const cells=Array.from({length:49},(_,i)=>{
    const b=document.createElement('button'),n=rings.indexOf(i);
    b.dataset.cell=i;b.tabIndex=-1;
    b.dataset.kind=i===mailbox?'mailbox':items[n]?'ring':'sky';
    if(items[n]){b.dataset.ring=n;b.textContent=n+1}
    const label=i===mailbox?'红邮筒':items[n]?'风环 '+(n+1):'云路';
    b.setAttribute('aria-label',(row(i)+1)+' 行 '+(i%7+1)+' 列 '+label);
    grid.append(b);on(b,'click',ev=>{if(!ev.detail&&!held)travel(i)});
    return b;
  });
  const letter=document.createElement('span');letter.className='courier-letter';letter.setAttribute('aria-hidden','true');grid.append(letter);
  function render(message='点英文听发音 · 穿环取信，送往红邮筒'){
    const w=sequence[sent.size],ambiguous=items.some(t=>t!==w&&t.zh.trim()===w.zh.trim());
    clue.textContent=w.zh+(ambiguous?' · '+(items.indexOf(w)+1)+' 号':'');
    find('.courier-head span').textContent=carried<0?'寻找':'携信';
    note.textContent=message;
    grid.dataset.carry=carried>=0;
    grid.style.setProperty('--stamp',carried<0?'#ffdd7c':['#ffdc84','#69ffde','#ff9a90','#d1a6ff'][carried]);
    cards.forEach((b,i)=>{
      b.classList.toggle('lit',sent.has(i));b.classList.toggle('carried',carried===i);
      cells[rings[i]].classList.toggle('lit',sent.has(i));
    });
    sound.textContent=audio.enabled?'声音开':'声音关';sound.setAttribute('aria-pressed',String(audio.enabled));
    updateScore('得分 '+sent.size*100+' · '+sent.size+'/'+items.length);
  }
  function place(i){
    const prev=cells[pos];prev.tabIndex=-1;prev.dataset.current='false';prev.removeAttribute('aria-current');
    pos=i;const b=cells[i];b.tabIndex=0;b.dataset.current='true';b.setAttribute('aria-current','step');
    letter.style.transform='translate('+(i%7)*100+'%,'+row(i)*100+'%)';
    steps.push((i%7*100+50)+','+(row(i)*100+50));
    if(steps.length>6)steps.shift();
    trail.setAttribute('points',steps.join(' '));
    if(playing)b.focus({preventScroll:true});
  }
  function cancel(){clearTimeout(repeat);held=null}
  function stop(){clearTimeout(timer);cancel();stage.classList.remove('running')}
  signal.addEventListener('abort',stop,{once:true});
  function end(win){
    if(!fresh()||!playing)return;
    stop();playing=false;
    finish('G27',sent.size*100,win?'本趟信件全部送达！':'时间到 · 已送达 '+sent.size+' 封信',win);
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
    place(i);
    if(i===mailbox){
      if(carried<0){note.textContent='先穿过匹配的风环取信';return true}
      const w=items[carried];sent.add(carried);carried=-1;
      audio.notes([523,659,831]);
      if(sent.size===items.length){end(true);return false}
      render(w.en+' · '+w.zh+' 已送达 +100');return true;
    }
    const n=rings.indexOf(i),w=items[n];
    if(carried>=0){note.textContent=items[carried].en+' · 请送到顶部红邮筒';return true}
    if(w&&!sent.has(n)){
      if(w===sequence[sent.size]){
        carried=n;audio.notes([392,587]);render(w.en+' · 已取信，送到顶部红邮筒');
      }else{audio.notes([330,247]);note.textContent=w.en+' · '+w.zh+'，再找找'}
    }else note.textContent='穿过与中文对应的英文风环';
    return true;
  }
  function travel(i){
    if(!playing||!fresh()||!cells[i]||i===pos)return;
    const same=row(i)===row(pos);
    if(!same&&i%columns!==pos%columns){note.textContent='点同排或同列的云路，也可以拖动';return}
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
    find('.courier-cover h2').textContent='已暂停';start.textContent='继续送信';start.focus({preventScroll:true});
  }
  on(start,'click',()=>{
    if(!fresh()||playing)return;
    playing=true;stage.classList.add('running');deadline=performance.now()+remaining;cover.hidden=true;
    panel.inert=grid.inert=false;tick();cells[pos].focus({preventScroll:true});
  });
  on(find('#arcade-pause'),'click',rest);on(sound,'click',()=>{audio.toggle();render()});
  on(window,'blur',rest);on(document,'visibilitychange',()=>{if(document.hidden)rest()});
  on(window,'keydown',ev=>{
    if(!fresh()||ev.ctrlKey||ev.altKey||ev.metaKey)return;
    const k=ev.key.toLowerCase();
    if(k==='p'){ev.preventDefault();if(!ev.repeat){if(playing)rest();else if(start.textContent==='继续送信')start.click()}return}
    const delta={a:-1,d:1,w:-7,s:7,arrowleft:-1,arrowright:1,arrowup:-7,arrowdown:7}[k];
    if(!playing||!delta)return;
    ev.preventDefault();if(held||ev.repeat)return;
    if(step(delta)&&playing)beginHold({type:'key',key:k,moved:true},delta);
  });
  on(window,'keyup',ev=>{if(held?.type==='key'&&held.key===ev.key.toLowerCase())cancel()});
  clock.textContent=remaining/1000+' 秒';grid.inert=panel.inert=true;place(pos);render();
};
