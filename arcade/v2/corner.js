// Corner Workshop: sort four lesson parcels onto two displays.
ArcadeKit.playCorner=function(){
  'use strict';
  const host=round,signal=host.abort.signal,audio=ArcadeKit.sound(signal);
  const level=(ArcadeCampaign.current()?.index??0)+1;
  const sequence=ArcadeRules.normalize(words).slice(0,4),items=ArcadeRules.shuffle(sequence);
  const parcels=[0,6,28,34],columns=7;
  const destination=()=>14+6*((sent.size+level-1)%2);
  const help='看中文，找英文编号对应的包裹。取件后送往亮起的左柜或右柜。方向键或 WASD 移动，沿梯子换层；也可点同排、拖动或按住方向。P 暂停，点英文听发音。';
  shell('G28','街角焕新',`
    <section class="corner">
      <div class="corner-room">
        <div class="corner-grid" role="group" aria-label="三层店铺，左右行走，沿梯子上下">
          <div class="corner-shelves" aria-hidden="true"></div>
        </div>
      </div>
      <div class="corner-console">
        <div class="corner-head"><span>取件</span><strong class="corner-clue"></strong><time class="corner-clock"></time></div>
        <div class="corner-bank"></div>
        <div class="corner-note" role="status"></div>
        <div class="corner-controls">
          <button data-step="-1" aria-label="向左">←</button><button data-step="-7" aria-label="向上">↑</button>
          <button data-step="7" aria-label="向下">↓</button><button data-step="1" aria-label="向右">→</button>
          <button class="corner-sound"></button><button id="arcade-pause">暂停</button>
        </div>
      </div>
      <div class="corner-cover"><div>
        <small>CORNER WORKSHOP</small><h2>街角焕新</h2>
        <p>看中文，找同义英文的编号包裹。<br>沿梯子上下，送到亮起的展示柜，每件 +100。<br>用方向键、点同排或拖动移动。</p>
        <button id="arcade-start">开始摆放</button>
      </div></div>
    </section>`,help);
  const stage=document.querySelector('.corner'),find=s=>stage.querySelector(s);
  ArcadeKit.quality(stage,signal);
  const grid=find('.corner-grid'),bank=find('.corner-bank'),clue=find('.corner-clue'),note=find('.corner-note');
  const clock=find('.corner-clock'),panel=find('.corner-console'),cover=find('.corner-cover');
  const start=find('#arcade-start'),sound=find('.corner-sound');
  const fresh=()=>host===round&&!host.done&&!signal.aborted;
  const sent=new Set();
  let pos=31,carried=-1,playing=false,held=null,repeat=0,timer=0,remaining=[110,100,90][level-1]*1000,deadline=0;
  const cards=items.map((w,i)=>{
    const b=document.createElement('button'),badge=document.createElement('b'),term=document.createElement('strong');
    b.className='corner-word';b.dataset.parcel=i;badge.textContent=i+1;term.textContent=w.en;
    b.setAttribute('aria-label','听发音 '+(i+1)+' '+w.en);b.append(badge,term);bank.append(b);
    on(b,'click',()=>{
      if(!fresh()||!playing)return;
      if(!audio.enabled){note.textContent='声音已关';return}
      audio.pronounce(w.en,()=>{if(fresh()&&playing)note.textContent='暂无本地英语发音'});
    });
    return b;
  });
  const row=i=>Math.floor(i/columns);
  const cells=Array.from({length:35},(_,i)=>{
    const b=document.createElement('button'),n=parcels.indexOf(i);
    b.dataset.cell=i;b.tabIndex=-1;
    const shelf=i===14||i===20,ladder=[1,5].includes(i%7),gap=row(i)%2&&!ladder;
    b.dataset.kind=shelf?'shelf':items[n]?'parcel':ladder?'ladder':gap?'gap':'aisle';
    if(gap)b.disabled=true;
    if(row(i)%2===0)b.append(document.createElement('i'));
    if(items[n]){b.dataset.parcel=n;b.prepend(String(n+1))}
    if(shelf)b.prepend(i===14?'左':'右');
    const label=shelf?b.textContent+'展示柜':items[n]?'包裹 '+(n+1):ladder?'楼梯':gap?'空处':'走廊';
    b.setAttribute('aria-label',(row(i)+1)+' 行 '+(i%7+1)+' 列 '+label);
    grid.append(b);on(b,'click',ev=>{if(!ev.detail&&!held)travel(i)});
    return b;
  });
  const bot=document.createElement('span');bot.className='corner-bot';bot.setAttribute('aria-hidden','true');grid.append(bot);
  const route=()=>destination()===14?'左柜':'右柜';
  function render(message=carried<0?'按编号取件 · 沿楼梯换层':'送到中层'+route()){
    const w=sequence[sent.size],ambiguous=items.some(t=>t!==w&&t.zh.trim()===w.zh.trim());
    clue.textContent=w.zh+(ambiguous?' · '+(items.indexOf(w)+1)+' 号':'');
    find('.corner-head span').textContent=carried<0?'取件':route();
    note.textContent=message;
    grid.dataset.carry=carried>=0;
    grid.dataset.dest=destination();
    grid.style.setProperty('--stamp',['0%','50%','100%','0%'][carried]||'0%');
    grid.classList.toggle('violet',carried===3);
    for(const i of [14,20]){
      cells[i].classList.toggle('ready',carried>=0&&destination()===i);
      cells[i].setAttribute('aria-label',cells[i].textContent+'柜'+(cells[i].classList.contains('ready')?'，请放在这里':''));
    }
    cards.forEach((b,i)=>{
      b.classList.toggle('lit',sent.has(i));b.classList.toggle('carried',carried===i);
      cells[parcels[i]].classList.toggle('lit',sent.has(i));
    });
    sound.textContent=audio.enabled?'声音开':'声音关';sound.setAttribute('aria-pressed',String(audio.enabled));
    updateScore('得分 '+sent.size*100+' · '+sent.size+'/'+items.length);
  }
  function place(i){
    const prev=cells[pos];prev.tabIndex=-1;prev.dataset.current='false';prev.removeAttribute('aria-current');
    pos=i;const b=cells[i];b.tabIndex=0;b.dataset.current='true';b.setAttribute('aria-current','step');
    bot.style.transform='translate('+(i%7)*100+'%,'+row(i)*100+'%)';
    if(playing)b.focus({preventScroll:true});
  }
  function cancel(){clearTimeout(repeat);held=null}
  function stop(){clearTimeout(timer);cancel();stage.classList.remove('running')}
  signal.addEventListener('abort',stop,{once:true});
  function end(win){
    if(!fresh()||!playing)return;
    stop();playing=false;
    finish('G28',sent.size*100,win?'店铺焕新完成！':'时间到 · 已摆好 '+sent.size+' 件',win);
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
    if(Math.abs(delta)===columns){
      if(![1,5].includes(i%7)){note.textContent='先走到梯子再换层';return false}
    }else if(row(pos)%2){note.textContent='先沿梯子走到楼面';return false}
    place(i);
    if(i===14||i===20){
      if(carried<0){note.textContent='先找到匹配的包裹';return true}
      if(i!==destination()){note.textContent='这件请放在'+route();return true}
      const plant=document.createElement('i');
      plant.className='corner-plant';
      plant.style.left=(i===14?2:4)*100/7+'%';
      plant.style.top=(sent.size<2?40:80)+'%';
      find('.corner-shelves').append(plant);
      const w=items[carried];sent.add(carried);carried=-1;
      audio.notes([523,659,831]);
      if(sent.size===items.length){end(true);return false}
      render(w.en+' · '+w.zh+' 已摆好 +100');return true;
    }
    const n=parcels.indexOf(i),w=items[n];
    if(carried>=0){note.textContent=items[carried].en+' · 请送到中层'+route();return true}
    if(w&&!sent.has(n)){
      if(w===sequence[sent.size]){
        carried=n;audio.notes([392,587]);render(w.en+' · 送到中层'+route());
      }else{audio.notes([330,247]);note.textContent=w.en+' · '+w.zh+'，再找找'}
    }else note.textContent='按英文编号找包裹';
    return true;
  }
  function travel(i){
    if(!playing||!fresh()||!cells[i]||i===pos)return;
    const same=row(i)===row(pos);
    if(!same&&i%columns!==pos%columns){note.textContent='点同排移动，沿梯子上下';return}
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
    find('.corner-cover h2').textContent='已暂停';start.textContent='继续摆放';start.focus({preventScroll:true});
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
    if(k==='p'){ev.preventDefault();if(!ev.repeat){if(playing)rest();else if(start.textContent==='继续摆放')start.click()}return}
    const delta={a:-1,d:1,w:-7,s:7,arrowleft:-1,arrowright:1,arrowup:-7,arrowdown:7}[k];
    if(!playing||!delta)return;
    ev.preventDefault();if(held||ev.repeat)return;
    if(step(delta)&&playing)beginHold({type:'key',key:k,moved:true},delta);
  });
  on(window,'keyup',ev=>{if(held?.type==='key'&&held.key===ev.key.toLowerCase())cancel()});
  clock.textContent=remaining/1000+' 秒';grid.inert=panel.inert=true;place(pos);render();
};
