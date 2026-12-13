// G11 • The letter workshop. The host campaign owns each wave and its score.
Arcade.register('G11', () => {
  'use strict';
  const e=Arcade.start('G11','把英文包裹拖到对应中文箱，或直接点箱子分拣当前包裹。错分或漏分扣生命，分对 20 件过关。');
  const {canvas,ctx}=e, stage=canvas.closest('.stage'), find=q=>stage.querySelector(q);
  const audio=ArcadeKit.sound(round.abort.signal);
  ArcadeKit.quality(stage,round.abort.signal);
  const lite=()=>stage.classList.contains('kit-lite');
  const scale=lite()?1:2, sheet=new Image();
  sheet.src='assets/v2/sort-crates.webp';
  canvas.width=900*scale;canvas.height=600*scale;
  canvas.setAttribute('aria-label','拖动包裹到对应词义；1、2、3 或左、下、右方向键分拣当前包裹。');
  // A short last wave can have only one or two terms. Fill empty answer slots
  // exclusively from the same authorized episode, without adding package targets.
  const targets=e.pool.slice(0,3), options=[...targets];
  const campaign=globalThis.ArcadeCampaign?.current();
  for(const w of campaign?.levels.flatMap(level=>level.review)||[]){
    if(options.length===3)break;
    if(!options.some(o=>o.en.toLowerCase()===w.en.toLowerCase()))options.push(w);
  }
  const bins=ArcadeRules.shuffle(options);
  let boxes=[],selected=null,drag=null,spawn=0,correct=0,serial=0,offset=0,stamp=null;
  let lastActive=null;
  const reader=find('.word-reader-focus'), pause=find('#arcade-pause');
  const sound=document.createElement('button');
  sound.type='button';pause.after(sound);
  function soundLabel(){
    sound.textContent=audio.enabled?'声音开':'声音关';
    sound.setAttribute('aria-pressed',String(audio.enabled));
  }
  soundLabel();on(sound,'click',()=>{audio.toggle();soundLabel()});
  function pronounce(w){
    if(!w)return;
    audio.pronounce(w.en,()=>{reader.textContent='暂无本机英语语音'});
  }
  const task=document.createElement('button');
  task.type='button';task.className='sort-current';
  find('#mission').append(task);on(task,'click',()=>pronounce(selected?.word));
  const glossary=find('.word-reader-list');
  glossary.replaceChildren();
  for(const w of bins){
    const chip=document.createElement('button'), term=document.createElement('strong'), meaning=document.createElement('span');
    chip.type='button';chip.className='word-reader-chip';
    term.textContent=w.en;meaning.textContent=w.zh;chip.append(term,meaning);glossary.append(chip);
    on(chip,'click',()=>pronounce(w));
  }
  reader.textContent='点当前包裹听发音 · 分拣 20 件';
  function hud(){e.hud('分对 '+correct+'/20 · 生命 '+e.lives)}
  function showCurrent(){
    if(lastActive===selected)return;
    lastActive=selected;
    task.textContent=selected?'当前 · '+selected.word.en:'等待包裹';
    task.setAttribute('aria-label',task.textContent+(selected?'，点此听发音':''));
  }
  task.textContent='等待包裹';hud();

  // Native buttons carry the complete Chinese meanings for touch and assistive
  // technology. Position them in the same 900×600 coordinates used by dragging.
  const panel=document.createElement('div');
  panel.className='sort-zones';panel.hidden=true;canvas.after(panel);
  let press=null;
  const zones=bins.map((word,i)=>{
    const button=document.createElement('button');
    button.type='button';button.className='sort-zone';button.dataset.bin=i;
    button.setAttribute('aria-label',(i+1)+' 区：'+word.zh);
    const badge=document.createElement('b'), tag=document.createElement('span');
    badge.textContent=String(i+1);tag.textContent=word.zh;
    button.append(badge,tag);panel.append(button);
    on(button,'keydown',ev=>{if(ev.repeat&&['Enter',' '].includes(ev.key))ev.preventDefault()});
    // A touch immediately after a drag may have no synthetic click. Commit only
    // on release inside the same bin; a keyboard click has detail zero.
    on(button,'pointerdown',ev=>{
      if(press||drag||ev.button!==0||!selected)return;
      press={id:ev.pointerId,i,item:selected};button.setPointerCapture(ev.pointerId);
    });
    on(button,'pointerup',ev=>{
      if(press?.id!==ev.pointerId)return;
      const start=press;press=null;
      const r=button.getBoundingClientRect();
      if(start.i===i&&start.item===selected&&ev.clientX>=r.left&&ev.clientX<r.right&&
        ev.clientY>=r.top&&ev.clientY<r.bottom)sort(i);
    });
    on(button,'pointercancel',()=>{press=null});
    on(button,'click',ev=>{if(!ev.detail&&!drag&&!press)sort(i)});
    return button;
  });
  function fit(){
    const {offsetLeft:l,offsetTop:t,clientWidth:w,clientHeight:h}=canvas;
    Object.assign(panel.style,{left:l+w/15+'px',top:t+h*.65+'px',width:w*13/15+'px',height:h*.35+'px'});
  }
  const resize=new ResizeObserver(fit);
  resize.observe(canvas);resize.observe(canvas.parentElement);
  round.abort.signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  const cover=find('#arcade-cover');
  const observer=new MutationObserver(()=>{panel.hidden=!cover.hidden||!e.running});
  observer.observe(cover,{attributes:true,attributeFilter:['hidden']});
  round.abort.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  on(find('#arcade-start'),'click',()=>{e.pressed.clear();fit();panel.hidden=false});
  function bin(p){
    if(p.y<=390||p.y>600)return -1;
    const i=Math.floor((p.x-60)/260);
    return i>=0&&i<bins.length?i:-1;
  }
  function highlight(i){zones.forEach((b,n)=>b.classList.toggle('sort-over',n===i))}
  function cancel(){
    press=null;
    if(!drag)return;
    selected=boxes.includes(drag.previous)?drag.previous:null;
    drag=null;highlight(-1);showCurrent();
  }
  on(canvas,'pointercancel',cancel);on(window,'blur',cancel);on(pause,'click',cancel);
  on(window,'keydown',ev=>{
    if(ev.key.toLowerCase()==='p')cancel();
    if(!e.running||e.paused||ev.repeat||ev.altKey||ev.ctrlKey||ev.metaKey||!['1','2','3'].includes(ev.key))return;
    ev.preventDefault();e.pressed.add(ev.key);
  });
  on(document,'visibilitychange',()=>{if(document.hidden&&e.running&&!e.paused&&!round.done)pause.click()});
  function reportMistake(text){
    const lost=!(e.invincible>0);
    reader.textContent=text+(lost?' · 生命 −1':' · 保护中');
    audio.notes([349,262]);e.hit();
    if(!e.running){panel.hidden=true;app.querySelector('.result-banner button')?.focus({preventScroll:true})}
  }
  function sort(i){
    if(!e.running||e.paused||!selected||i<0||i>=bins.length)return;
    const item=selected, ok=item.word.en===bins[i].en;
    boxes=boxes.filter(b=>b!==item);selected=null;
    stamp={i,ok,at:e.elapsed,skin:item.skin};
    if(ok){
      correct++;e.score+=50;
      reader.textContent=item.word.en+' · '+item.word.zh+'   +50';
      audio.notes([523,659,784]);
    }else reportMistake('错分：'+item.word.en+' · '+item.word.zh);
    if(correct>=20){
      panel.hidden=true;e.end(true,'分拣任务完成！');
      app.querySelector('#campaign-next')?.focus({preventScroll:true});
      return;
    }
    hud();showCurrent();
  }
  e.tap=(p,event)=>{
    if(press||drag||(event&&event.button!==0))return;
    const index=bin(p);
    if(index>=0){sort(index);return}
    const item=boxes.find(b=>Math.abs(b.x-p.x)<65&&Math.abs(b.y-p.y)<35);
    if(!item)return;
    drag={id:event?.pointerId,item,previous:selected};
    selected=item;showCurrent();
  };
  e.move=p=>{if(drag)highlight(bin(p))};
  e.release=(p,event)=>{
    if(!drag||event?.pointerId!==drag.id)return;
    if(p.x<0||p.x>900||p.y<0||p.y>600){cancel();return}
    const chosen=drag.item;
    drag=null;highlight(-1);
    if(chosen===selected)sort(bin(p));
  };
  e.update=dt=>{
    spawn-=dt;
    if(spawn<0){
      boxes.push({x:-70,y:245,word:Arcade.pick(targets),skin:serial++%3});
      spawn=Math.max(.7,2-correct*.04);
    }
    const advance=(65+correct*2)*dt;
    offset=(offset+advance)%48;
    for(const b of boxes){
      b.x+=advance;
      if(b.x>970){
        if(drag?.item===b)cancel();
        if(selected===b)selected=null;
        b.remove=true;reportMistake('漏分：'+b.word.en);
        if(!e.running)return;
      }
    }
    boxes=boxes.filter(b=>!b.remove);
    if(!selected)selected=boxes[0]||null;
    showCurrent();
    if(!drag&&!press){
      const keys=e.pressed;
      const i=[['1','z','ArrowLeft'],['2',' ','ArrowDown'],['3','x','ArrowRight']]
        .findIndex(group=>group.some(k=>keys.has(k)));
      if(i>=0)sort(i);
    }
  };
  e.state={bins,get boxes(){return boxes},get selected(){return selected},get correct(){return correct}};

  // Frame the fixed hit regions in a taller cabinet on narrow portrait screens.
  let height=600;
  const portrait=matchMedia('(orientation:portrait) and (max-width:640px)');
  const proportion=new ResizeObserver(()=>{
    if(!canvas.clientWidth)return;
    height=portrait.matches?Math.max(600,Math.round(900*canvas.clientHeight/canvas.clientWidth)):600;
    if(canvas.height!==height*scale)canvas.height=height*scale;
    fit();
  });
  proportion.observe(canvas);
  round.abort.signal.addEventListener('abort',()=>proportion.disconnect(),{once:true});
  on(window,'resize',()=>{if(!portrait.matches){height=600;canvas.height=600*scale}});
  function box(x,y,w,h,r,fill){
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();
  }
  function glaze(y,h,stops){
    const grad=ctx.createLinearGradient(0,y,0,y+h);
    stops.forEach((c,i)=>grad.addColorStop(i/(stops.length-1),c));
    return grad;
  }
  function belt(){
    const brass=['#75451d','#fce2a0','#d89c49','#653619'];
    for(const x of [54,824]){
      box(x,322,22,105,5,'#233737');box(x+5,322,6,104,3,'#57716b');
      box(x-5,382,32,18,3,glaze(382,18,brass));
    }
    box(-15,256,930,76,12,'#0c2126');
    box(-15,256,930,31,8,glaze(256,31,['#212c2b','#465956','#102b30']));
    ctx.save();ctx.strokeStyle='#9faba344';ctx.lineWidth=2;ctx.beginPath();
    for(let x=-48+(lite()?0:offset);x<960;x+=48){ctx.moveTo(x,258);ctx.lineTo(x-8,285)}
    ctx.stroke();ctx.restore();
    box(-15,287,930,8,2,glaze(287,8,brass));
    box(-15,295,930,33,3,glaze(295,33,['#31474a','#25434a','#11262b']));
    for(let x=17;x<920;x+=48){
      const g=ctx.createRadialGradient(x-4,305,1,x,310,14);
      g.addColorStop(0,'#eddbc1');g.addColorStop(.45,'#97a599');g.addColorStop(.72,'#3f5251');g.addColorStop(1,'#0d2023');
      ctx.beginPath();ctx.arc(x,310,14,0,Math.PI*2);ctx.fillStyle=g;ctx.fill();
      ctx.beginPath();ctx.arc(x,310,5,0,Math.PI*2);ctx.fillStyle='#132f32';ctx.fill();
    }
    box(-15,327,930,5,2,'#876036');
  }
  function sprite(i,row,x,y,w,h){
    if(sheet.naturalWidth)ctx.drawImage(sheet,i*256,row*256+56,256,152,x-w/2,y-h/2,w,h);
    else box(x-w/2,y-h/2,w,h,8,row?['#b36224','#17686e','#733b78'][i]:'#f7d9ad');
  }
  function parcel(item,x,y,active){
    ctx.save();ctx.translate(x,y);
    if(active){
      box(-63,-39,126,78,11,'#ffda82');
      ctx.fillStyle='#ffe3a3';ctx.beginPath();ctx.moveTo(-11,-53);ctx.lineTo(11,-53);ctx.lineTo(0,-43);ctx.fill();
    }
    sprite(item.skin,0,0,0,128,76);
    const word=item.word.en;
    ctx.scale(1,Math.sqrt(600/height));ctx.fillStyle='#2e2419';ctx.textAlign='center';ctx.textBaseline='middle';
    if(word.length>8){
      const mid=Math.ceil(word.length/2);
      ctx.font='bold 19px system-ui';
      ctx.fillText(word.slice(0,mid),0,-10,97);ctx.fillText(word.slice(mid),0,11,97);
    }else{
      ctx.font='bold 23px system-ui';ctx.fillText(word,0,0,98);
    }
    ctx.restore();
  }
  function current(){
    if(!selected)return;
    const word=selected.word.en;
    const width=Math.min(520,Math.max(225,word.length*27+54));
    const x=450-width/2;
    box(x-2,102,width+4,67,19,glaze(102,67,['#ffe4a6','#e19a4f','#75461d']));
    box(x+2,106,width-4,59,16,'#12323a');
    ctx.fillStyle='#fff1c9';ctx.textAlign='center';ctx.font='bold 36px system-ui';
    ctx.save();ctx.translate(450,136);ctx.scale(1,600/height);ctx.textBaseline='middle';
    ctx.font='bold 41px system-ui';ctx.fillText(word,0,0,width-27);ctx.restore();
  }
  e.shouldDraw=()=>e.running&&!e.paused;
  e.draw=()=>{
    ctx.save();ctx.setTransform(scale,0,0,scale*height/600,0,0);ctx.clearRect(0,0,900,600);
    e.labels.length=0;
    belt();current();
    for(const item of boxes){
      if(drag?.item===item)continue;
      parcel(item,item.x,item.y,item===selected);
      e.labels.push({text:item.word.en,word:item.word,x:item.x,y:item.y+5});
    }
    for(let i=0;i<bins.length;i++){
      const x=190+i*260;
      ctx.save();ctx.fillStyle='#0d1b1e77';ctx.beginPath();ctx.ellipse(x,555,119,13,0,0,Math.PI*2);ctx.fill();
      if(stamp?.i===i&&e.elapsed-stamp.at<.52){
        const age=(e.elapsed-stamp.at)/.52;
        if(!lite()&&stamp.ok)sprite(stamp.skin,0,x,345+age*100,112*(1-age*.5),65*(1-age*.5));
        ctx.globalAlpha=1-age;
        box(x-118,403,236,148,18,stamp.ok?'#93ffce':'#ffc2a3');
      }
      ctx.restore();sprite(i,1,x,477,250,168);
      e.text(['1 · Z / ←','2 · 空格 / ↓','3 · X / →'][i],x,586,18,'#fff1c7');
    }
    if(drag)parcel(drag.item,e.pointer.x,e.pointer.y-36,true);
    ctx.restore();
  };
});
