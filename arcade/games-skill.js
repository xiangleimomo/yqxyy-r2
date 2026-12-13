// G14 • Prism 301. The host owns the campaign, fee and result.
Arcade.register('G14', () => {
  'use strict';
  const e=Arcade.start('G14','每轮选 3 次，15 轮内用双倍区恰好归零。按住预览、松开选定，或用方向键和空格。');
  const {canvas,ctx}=e, stage=canvas.closest('.stage'), find=q=>stage.querySelector(q);
  const audio=ArcadeKit.sound(round.abort.signal);
  ArcadeKit.quality(stage,round.abort.signal);
  const lite=()=>stage.classList.contains('kit-lite');
  const density=lite()?1:2;
  canvas.width=900*density;canvas.height=600*density;
  canvas.setAttribute('aria-label','301 数字盘。方向键移动，空格选定。触屏按住预览，松开选定，移出取消。');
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
    audio.pronounce(w.en,()=>{status.textContent='暂无本机英语语音'});
  }
  const glossary=find('.word-reader-list');
  glossary.replaceChildren();
  for(const w of e.pool){
    const chip=document.createElement('button'), term=document.createElement('strong'), meaning=document.createElement('span');
    chip.type='button';chip.className='word-reader-chip';
    term.textContent=w.en;meaning.textContent=w.zh;chip.append(term,meaning);glossary.append(chip);
    on(chip,'click',()=>pronounce(w));
  }
  const preview=document.createElement('span'),status=document.createElement('span');
  preview.className='prism-preview';status.className='prism-event';
  status.setAttribute('role','status');
  find('#mission').append(preview,status);
  const term=document.createElement('button');
  term.type='button';term.className='prism-term';reader.replaceChildren(term);
  on(term,'click',()=>pronounce(e.target));
  const rules=document.createElement('button'),cover=find('#arcade-cover');
  rules.type='button';rules.textContent='计分';pause.before(rules);
  on(rules,'click',()=>{
    if(!e.running||round.done)return;
    if(e.paused&&cover.classList.contains('prism-rules')){pause.click();return}
    if(!e.paused)pause.click();
    cover.classList.add('prism-rules');
    cover.querySelector('h2').textContent='计分规则';
    cover.querySelector('p').textContent='外窄环 ×2，内窄环 ×3，其余扇格 ×1。\n圆心 50 算双倍，外心 25，盘外 0。\n剩 1、低于 0 或非双倍归零，本轮余数回退。\n双倍归零加 500 分。点「继续」返回。';
  });
  const order=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
  let remaining=301,turnStart=301,turn=1,used=0,cool=0,held=null;
  let base={x:450,y:280},marks=[],sx=1,sy=1;
  function hud(){
    e.hud('余 '+remaining+' · '+turn+'/15 轮 · '+used+'/3');
    term.textContent=e.target.en+' · '+e.target.zh;
    term.setAttribute('aria-label','听发音 '+term.textContent);
  }
  status.textContent='双倍归零 · 每轮 3 次';hud();
  function cursor(){
    return {x:base.x+Math.sin(e.elapsed*3.4)*11,y:base.y+Math.cos(e.elapsed*2.7)*11};
  }
  function result(p){return Arcade.dartsHit((p.x-450)/1.35,(p.y-285)/1.35)}
  function select(){
    if(!e.running||e.paused||round.done||cool>0)return;
    const p=cursor(),hit=result(p),value=remaining-hit.points;
    used++;marks.push({...p,time:e.elapsed});
    if(marks.length>3)marks.shift();
    if(value===0&&hit.double){
      remaining=0;e.score+=500;hud();
      e.end(true,'双倍收尾，301 清零！');return;
    }
    const bust=value<=1;
    if(bust){
      // The original round resets its 301 balance, not earned arcade points.
      remaining=turnStart;status.textContent=hit.label+' · 回退至 '+turnStart;
      audio.notes([330,220]);
    }else{
      remaining=value;e.score+=hit.points;
      status.textContent=hit.points?hit.label+' · 减 '+hit.points:'盘外 · 0';
      audio.notes(hit.double?[523,784]:[440]);
    }
    if(bust||used===3){
      if(turn===15){e.end(false,'15 轮结束');return}
      turn++;used=0;turnStart=remaining;
    }
    cool=.45;hud();
  }
  // The shared host uses a 900×600 input plane. Map it to a circular board
  // even if the playable mobile rectangle is taller than it is wide.
  function size(){
    const r=canvas.getBoundingClientRect();
    if(!r.width||!r.height)return;
    const unit=Math.min(r.width,r.height)/600;
    sx=900*unit/r.width;sy=600*unit/r.height;
  }
  const observer=new ResizeObserver(size);observer.observe(canvas);size();
  round.abort.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  function virtual(p){return {x:450+(p.x-450)/sx,y:285+(p.y-300)/sy}}
  function cancel(){held=null}
  on(canvas,'pointercancel',cancel);on(window,'blur',cancel);
  on(pause,'click',()=>{cancel();cover.classList.remove('prism-rules')});
  on(window,'keydown',ev=>{if(ev.key.toLowerCase()==='p'){cancel();cover.classList.remove('prism-rules')}});
  e.tap=(p,ev)=>{
    if(!ev){base={x:p.x,y:p.y};select();return}
    if(!ev.isPrimary||ev.button!==0||held!==null||cool>0)return;
    held=ev.pointerId;base=virtual(p);
  };
  e.move=p=>{if(held!==null||!e.pointer.down)base=virtual(p)};
  e.release=(_,ev)=>{
    if(ev.pointerId!==held)return;
    cancel();
    const r=canvas.getBoundingClientRect();
    if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)return;
    base=virtual({x:(ev.clientX-r.left)*900/r.width,y:(ev.clientY-r.top)*600/r.height});
    select();
  };
  e.update=dt=>{
    cool=Math.max(0,cool-dt);
    const move=(plus,minus)=>((e.keys.has(plus)?1:0)-(e.keys.has(minus)?1:0))*110*dt;
    base.x=Arcade.clamp(base.x+move('ArrowRight','ArrowLeft'),185,715);
    base.y=Arcade.clamp(base.y+move('ArrowDown','ArrowUp'),20,550);
    if(e.pressed.has(' ')&&held===null)select();
  };
  // Cache the beveled face once. A running frame composites one texture and
  // at most three small light pulses, without rebuilding any gradients.
  const face=document.createElement('canvas');
  face.width=face.height=600*density;
  const c=face.getContext('2d'),tau=Math.PI*2;
  c.scale(density,density);c.translate(300,300);
  function disk(r,color){
    c.beginPath();c.arc(0,0,r,0,tau);c.fillStyle=color;c.fill();
  }
  const brass=c.createLinearGradient(-150,-280,150,280);
  ['#976543','#ffe7a6','#86432b','#ffd699','#784123','#f2c584'].forEach((v,i)=>brass.addColorStop(i/5,v));
  c.shadowColor='#04091d';c.shadowBlur=10;c.shadowOffsetY=7;
  disk(284,'#120e22');c.shadowBlur=c.shadowOffsetY=0;
  disk(282,brass);disk(276,'#42305e');disk(273,'#9182ff');disk(270,'#112039');
  disk(232,brass);
  for(let i=0;i<20;i++){
    const a=-Math.PI/2+i*tau/20,start=a-tau/40,end=a+tau/40;
    for(const [r,s] of [[0,99],[99,107],[107,162],[162,170]]){
      const accent=r===99||r===162;
      const colors=accent?(i%2?['#ff6f68','#ffb28c']:['#0bbfab','#85faed']):
        (i%2?['#dcbea4','#fff0d7']:['#17274a','#394674']);
      const g=c.createRadialGradient(0,0,r*1.35,0,0,s*1.35);
      g.addColorStop(0,colors[0]);g.addColorStop(.78,colors[1]);g.addColorStop(1,colors[0]);
      c.beginPath();c.arc(0,0,s*1.35,start,end);c.arc(0,0,r*1.35,end,start,true);c.closePath();
      c.fillStyle=g;c.fill();c.lineWidth=1;c.strokeStyle='#2f223f';c.stroke();
    }
    c.textAlign='center';c.textBaseline='middle';c.font='bold 30px system-ui';
    c.fillStyle='#fff3d6';c.fillText(order[i],Math.cos(a)*250,Math.sin(a)*250);
  }
  disk(22.5,'#1c2744');disk(15.9*1.35,'#55ecdc');disk(6.35*1.35,'#ef5268');
  function halo(p,r,color,width){
    ctx.beginPath();ctx.arc(p.x,p.y,r,0,tau);ctx.lineWidth=width;
    ctx.strokeStyle=color;ctx.stroke();
  }
  let last='';
  e.shouldDraw=()=>e.running&&!e.paused;
  e.draw=()=>{
    ctx.save();ctx.setTransform(density,0,0,density,0,0);
    ctx.clearRect(0,0,900,600);ctx.translate(450,300);ctx.scale(sx,sy);ctx.translate(-450,-285);
    ctx.imageSmoothingQuality=lite()?'low':'medium';ctx.drawImage(face,150,-15,600,600);
    for(const m of marks){
      const age=e.elapsed-m.time;
      if(!lite()&&age<.4)halo(m,10+45*age,'rgba(128,255,241,'+(1-age/.4)+')',5);
      e.circle(m.x,m.y,9,'#342a53');e.circle(m.x,m.y,6,'#83fff5');
    }
    const p=cursor(),hit=result(p);
    halo(p,14,'#19152c',9);halo(p,14,cool?'#a7a9bd':'#fff1a4',5);
    e.circle(p.x,p.y,4,'#211433');e.circle(p.x,p.y,2,'#fffcdb');
    ctx.restore();
    const label=hit.points?hit.label:'盘外 0';
    if(label!==last){preview.textContent=label;last=label}
  };
  e.state={get remaining(){return remaining},get turn(){return turn},get used(){return used},
    get cursor(){return cursor()},throwDart:select};
});
