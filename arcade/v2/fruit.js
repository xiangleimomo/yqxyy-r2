// Word Slice. Fruit carries the lesson's word placard; its appearance is not a translation.
Arcade.register('G09', () => {
  'use strict';
  const e=Arcade.start('G09','划过目标词的水果，避开灰云。错词扣分，漏掉目标或碰云扣生命。一划连中有加分。',[{key:' ',label:'划过'}]);
  const {canvas,ctx}=e, stage=canvas.closest('.stage'), find=q=>stage.querySelector(q);
  const reader=find('.word-reader-focus'), pause=find('#arcade-pause');
  const audio=ArcadeKit.sound(round.abort.signal);
  ArcadeKit.quality(stage,round.abort.signal);
  const lite=()=>stage.classList.contains('kit-lite');
  const scale=lite()?1:2;
  canvas.width=900*scale;canvas.height=600*scale;
  canvas.setAttribute('aria-label','单词切切乐：划过目标水果。方向键移动光标，空格在光标处划过，P 暂停。');
  const sheet=new Image();sheet.src='assets/v2/fruit-produce.webp';
  let fruit=[], spawn=0, serial=0, drag=null, trail=[], echoes=[];
  let clock=-1, cursor={x:450,y:455}, active=false;
  const task=document.createElement('button');
  task.type='button';task.className='fruit-task';find('#mission').append(task);
  const sound=document.createElement('button');
  sound.type='button';pause.after(sound);
  function soundLabel(){
    sound.textContent=audio.enabled?'声音开':'声音关';
    sound.setAttribute('aria-pressed',String(audio.enabled));
  }
  soundLabel();on(sound,'click',()=>{audio.toggle();soundLabel()});
  function pronounce(word){
    const label=word.en+' · '+word.zh;
    reader.textContent=label;
    audio.pronounce(word.en,()=>{if(reader.textContent===label)reader.textContent+=' · 暂无本机语音'});
  }
  on(task,'click',()=>pronounce(e.target));
  [...stage.querySelectorAll('.word-reader-chip')].forEach((chip,i)=>{
    const button=document.createElement('button');
    button.type='button';button.className=chip.className;
    button.append(...chip.childNodes);chip.replaceWith(button);
    on(button,'click',()=>pronounce(e.pool[i]));
  });
  function mission(){
    task.textContent='目标  '+e.target.en+' · '+e.target.zh;
    task.setAttribute('aria-label',task.textContent+'，点此听发音');
  }
  function hud(){
    clock=Math.max(0,60-Math.floor(e.elapsed));
    e.hud('生命 '+e.lives+' · '+clock+' 秒');
  }
  mission();hud();
  reader.textContent='看果签 · 划过水果，避开灰云';
  on(find('#arcade-start'),'click',()=>{e.pressed.clear();active=true});
  function cancel(){drag=null;trail=[]}
  on(canvas,'pointercancel',cancel);on(window,'blur',cancel);on(pause,'click',cancel);
  on(window,'keydown',ev=>{if(ev.key.toLowerCase()==='p')cancel()});
  on(document,'visibilitychange',()=>{if(document.hidden&&e.running&&!e.paused&&!round.done)pause.click()});
  on(find('[data-key=" "]'),'click',ev=>{if(!ev.detail&&e.running&&!e.paused)e.pressed.add(' ')});
  function lose(reason){
    if(e.invincible>0)return;
    reader.textContent=reason+' · 生命 −1';
    audio.notes([349,262]);
    e.hit();
    if(e.running)hud();
    else app.querySelector('.result-banner button')?.focus({preventScroll:true});
  }
  function slice(a,b){
    const vx=b.x-a.x,vy=b.y-a.y;
    let hits=0,changed=false;
    for(const f of fruit){
      if(f.cut)continue;
      const t=Arcade.clamp(((f.x-a.x)*vx+(f.y-a.y)*vy)/(vx*vx+vy*vy||1),0,1);
      if(Math.hypot(f.x-a.x-t*vx,f.y-a.y-t*vy)>=f.r+8)continue;
      f.cut=true;changed=true;
      if(f.cloud){
        lose('碰到灰云');
        if(!e.running)return;
      }else{
        const correct=f.word.en===e.target.en;
        if(!lite())echoes.push({...f,at:e.elapsed,correct});
        if(correct){
          hits++;e.score+=30;
          reader.textContent=f.word.en+' · '+f.word.zh+'  +30';
          e.nextWord();mission();
        }else{
          const penalty=Math.min(10,e.score);e.score-=penalty;
          reader.textContent='错词 '+f.word.en+' · '+f.word.zh+(penalty?'  −'+penalty:'');
          audio.notes([330],.12);
        }
      }
    }
    // A single swept segment may collect successive lesson targets in spawn order.
    if(hits>1){
      e.score+=hits*20;
      reader.textContent='连中 '+hits+' 个 · 额外 +'+hits*20;
    }
    if(hits)audio.notes(hits>1?[523,659,784,1047]:[523,784]);
    if(changed)hud();
  }
  function stroke(p){
    if(!drag)return;
    const last=drag.point;
    drag.point={x:p.x,y:p.y};
    if(last.x===p.x&&last.y===p.y)return;
    trail.push({...drag.point,at:e.elapsed});
    if(trail.length>40)trail.shift();
    slice(last,drag.point);
  }
  e.tap=(p,event)=>{
    if(drag||(event&&event.button!==0))return;
    cursor={x:p.x,y:p.y};
    drag={id:event?.pointerId,point:cursor};
    trail=[{...cursor,at:e.elapsed}];slice(cursor,cursor);
  };
  e.move=p=>{
    cursor={x:p.x,y:p.y};
    if(e.pointer.down)stroke(p);
  };
  e.release=(p,event)=>{
    if(!drag||event?.pointerId!==drag.id)return;
    stroke(p);drag=null;
  };
  e.update=dt=>{
    spawn-=dt;
    if(spawn<=0){
      spawn=.65;
      const cloud=Math.random()<.16;
      fruit.push({x:Arcade.rand(100,800),y:650,vx:Arcade.rand(-100,100),vy:Arcade.rand(-640,-540),
        r:34,cloud,word:Math.random()<.6?e.target:Arcade.pick(e.pool),skin:serial++%6});
    }
    for(const f of fruit){
      f.x+=f.vx*dt;f.y+=f.vy*dt;f.vy+=700*dt;
      if(f.y>680&&f.vy>0&&!f.cut){
        f.cut=true;
        if(!f.cloud&&f.word.en===e.target.en)lose('漏掉 '+f.word.en);
        if(!e.running)return;
      }
    }
    fruit=fruit.filter(f=>f.y<700&&!f.cut);
    trail=trail.filter(p=>e.elapsed-p.at<.2);
    echoes=echoes.filter(p=>e.elapsed-p.at<.34);
    const delta=k=>e.keys.has(k)?dt*460:e.pressed.has(k)?16:0;
    if(!drag){
      cursor.x=Arcade.clamp(cursor.x+delta('ArrowRight')-delta('ArrowLeft'),0,900);
      cursor.y=Arcade.clamp(cursor.y+delta('ArrowDown')-delta('ArrowUp'),0,600);
    }
    if(e.pressed.has(' ')){
      const a={x:cursor.x-70,y:cursor.y},b={x:cursor.x+70,y:cursor.y};
      trail=[{...a,at:e.elapsed},{...b,at:e.elapsed}];slice(a,b);
      if(!e.running)return;
    }
    if(Math.max(0,60-Math.floor(e.elapsed))!==clock)hud();
    if(e.elapsed>=60){
      e.end(true,'水果挑战完成！');
      app.querySelector('#campaign-next')?.focus({preventScroll:true});
    }
  };
  e.state={get fruit(){return fruit},get cursor(){return {...cursor}}};

  // A cabinet-sized fruit atlas is shared by all words. When the course actually
  // names one of these six fruits, use its exact image instead of the decorative cycle.
  const names=['apple','orange','pear','strawberry','peach','lime'];
  function produce(f){
    if(!sheet.naturalWidth)return;
    const exact=names.indexOf(f.word.en.toLowerCase());
    const skin=exact<0?f.skin:exact;
    ctx.drawImage(sheet,skin%3*256,Math.floor(skin/3)*256,256,256,-47,-47,94,94);
  }
  function cloud(){
    ctx.save();
    const puff=new Path2D('M-29 23 C-55 19 -51 -13 -29 -14 C-24 -41 15 -39 21 -20 C49 -22 57 15 31 23 Z');
    const fill=ctx.createLinearGradient(0,-36,0,24);
    fill.addColorStop(0,'#e7defb');fill.addColorStop(.36,'#9583a8');fill.addColorStop(1,'#3b344d');
    ctx.fillStyle=fill;ctx.fill(puff);ctx.lineWidth=2;ctx.strokeStyle='#f3eaff';ctx.stroke(puff);
    ctx.translate(0,-2);ctx.lineWidth=5;ctx.strokeStyle='#fff9eb';
    ctx.beginPath();ctx.arc(0,0,17,0,Math.PI*2);ctx.moveTo(-12,-12);ctx.lineTo(12,12);ctx.stroke();ctx.restore();
  }
  function shape(x,y,w,h,r,fill){
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();
  }
  // Keep full words attached with leaders, and stagger labels if paths intersect.
  function placards(){
    const placed=[];
    for(const f of fruit){
      if(f.cut||f.cloud||f.y>630)continue;
      const word=f.word.en;
      const w=Arcade.clamp(word.length*21+30,116,372), h=50;
      const x=Arcade.clamp(f.x,w/2+5,895-w/2);
      let y=f.y-82;
      while(placed.some(p=>Math.abs(x-p.x)<(w+p.w)/2+6 && Math.abs(y-p.y)<h+6)||
            fruit.some(p=>p!==f&&!p.cut&&Math.abs(x-p.x)<w/2+42&&Math.abs(y-p.y)<h/2+44))y-=58;
      y=Math.max(32,y);
      placed.push({x,y,w});
      ctx.lineWidth=6;ctx.strokeStyle='#173932';
      ctx.beginPath();ctx.moveTo(x,y+16);ctx.lineTo(f.x,f.y-31);ctx.stroke();
      ctx.lineWidth=2;ctx.strokeStyle='#ffdc87';ctx.stroke();
      shape(x-w/2,y-h/2,w,h,15,'#112d29f5');
      ctx.strokeStyle='#ffe5a3';ctx.lineWidth=2;ctx.stroke();
      ctx.fillStyle='#fffbee';ctx.font='bold 34px system-ui';ctx.textAlign='center';
      ctx.fillText(word,x,y+12,w-18);
      e.labels.push({x,y:y+5,word:f.word,text:word},{x:f.x,y:f.y+5,word:f.word,text:word});
    }
  }
  function feedback(){
    for(const f of echoes){
      const t=(e.elapsed-f.at)/.34;
      ctx.save();ctx.translate(f.x,f.y);ctx.globalAlpha=1-t;
      for(const sign of [-1,1]){
        ctx.save();ctx.translate(sign*t*46,45*t*t);ctx.rotate(sign*t*.8);
        ctx.beginPath();ctx.rect(sign===1?0:-50,-50,50,100);ctx.clip();produce(f);ctx.restore();
      }
      if(f.correct){
        ctx.shadowColor='#122f20';ctx.shadowBlur=5;
        e.text('+30',0,-42-50*t,33,'#fffbb5');
      }
      ctx.restore();
    }
    if(!lite()&&trail.length>1){
      ctx.beginPath();ctx.lineCap='round';ctx.lineJoin='round';
      for(const p of trail)ctx.lineTo(p.x,p.y);
      ctx.lineWidth=12;ctx.strokeStyle='#23766980';ctx.stroke();
      ctx.lineWidth=5;ctx.strokeStyle='#c5fff0';ctx.stroke();
    }
    if(active&&!drag){
      ctx.save();ctx.translate(cursor.x,cursor.y);
      for(const direction of [-1,1]){
        ctx.save();ctx.scale(direction,1);
        const bracket=new Path2D('M48 -12 Q70 -12 70 0 Q70 12 48 12');
        ctx.lineWidth=9;ctx.strokeStyle='#143827';ctx.stroke(bracket);
        ctx.lineWidth=4;ctx.strokeStyle='#fff6a2';ctx.stroke(bracket);ctx.restore();
      }
      ctx.beginPath();ctx.arc(0,0,6,0,Math.PI*2);ctx.fillStyle='#fff4b3';ctx.fill();
      ctx.lineWidth=3;ctx.strokeStyle='#12362b';ctx.stroke();ctx.restore();
    }
  }
  e.shouldDraw=()=>e.running&&!e.paused;
  e.draw=()=>{
    ctx.save();ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,900,600);
    e.labels.length=0;
    placards();
    for(const f of fruit){
      if(f.cut)continue;
      ctx.save();ctx.translate(f.x,f.y);
      if(!lite()){ctx.shadowColor='#1425139c';ctx.shadowBlur=7;ctx.shadowOffsetY=5}
      if(f.cloud)cloud();
      else{
        if(!lite())ctx.rotate(f.vy*.00055);
        produce(f);
      }
      ctx.restore();
    }
    if(e.invincible>0){
      shape(20,25,156,44,18,'#352a47da');
      e.text('短暂保护',98,56,25,'#f0defb');
    }
    feedback();ctx.restore();
  };
});
