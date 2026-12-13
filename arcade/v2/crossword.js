/* G02 presentation/input only. The original ArcadeRules owns board and clues. */
globalThis.ArcadeCrossword = function (puzzle) {
  const view = (axis) => axis === 'across' ? '横向' : '纵向';
  const key = ({r, c}) => r + ',' + c;
  const starts = new Map(puzzle.entries.map(e => [key(e), e.number]));
  const boards = ['across','down'].map(axis => {
    const entries = puzzle.entries.filter(e => e.axis === axis).sort((a,b)=>a.number-b.number);
    return entries.length ? `<section><h3>${view(axis)}</h3>${entries.map(e=>`<button type="button" data-entry="${puzzle.entries.indexOf(e)}"><b>${e.number}</b><span>${esc(e.zh)}</span><small>${e.en.length} 格</small></button>`).join('')}</section>` : '';
  }).join('');
  const squares = puzzle.grid.flatMap((row,r)=>row.map((ch,c)=>ch
    ? `<label class="cross-square" data-cell="${r},${c}"><small aria-hidden="true">${starts.get(key({r,c}))||''}</small><input maxlength="1" class="cell" data-r="${r}" data-c="${c}" aria-label="第 ${r+1} 行第 ${c+1} 列" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="next"></label>`
    : '<span class="cross-block" aria-hidden="true"></span>')).join('');
  shell('G02','纵横填字',`<div class="binder">
    <div class="binder-head"><div><p>THE BOOKBINDER’S ARCHIVE</p><h2>填字书阁</h2></div><button type="button" id="binder-sound" aria-pressed="true">声音</button></div>
    <div class="binder-current"><div class="cross-current" id="current-clue" aria-live="polite"></div><button type="button" id="direction" aria-keyshortcuts="Space">切换方向</button></div>
    <div class="binder-play"><div class="cross-scroll" tabindex="0" aria-label="填字棋盘，可横向滚动">
      <div class="cross classic-cross" style="--cols:${puzzle.cols}">${squares}</div>
    </div><div class="cross-clues" aria-label="词义线索">${boards}</div></div>
    <div class="binder-controls"><button type="button" id="check" class="primary">检查答案</button><p id="result" role="status"></p></div>
    ${puzzle.omitted.length?`<p class="binder-note">本盘含 ${puzzle.entries.length} 个可交叉词，另有 ${puzzle.omitted.length} 个词未能拼入。</p>`:''}</div>`,
    '选一条中文线索，输入英文。交叉格共用一个字母。方向键移动，空格切换方向，Tab 可自由退出棋盘。手机可左右滑看完整棋盘。');
  const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
  const root=$('.binder'), scroll=$('.binder .cross-scroll'), inputs=$$('.binder .classic-cross input');
  const clueButtons=$$('.binder [data-entry]'), squareByKey=new Map(inputs.map(b=>[b.parentElement.dataset.cell,b]));
  const cellOf=b=>({r:+b.dataset.r,c:+b.dataset.c});
  const expected=b=>puzzle.grid[+b.dataset.r][+b.dataset.c];
  const hits=p=>puzzle.entries.filter(e=>e.cells.some(c=>key(c)===key(p)));
  const audio=ArcadeKit.sound(round.abort.signal);
  ArcadeKit.quality(root,round.abort.signal);
  let selected=puzzle.entries[0], active=selected.cells[0];
  function select(entry,p,focus=false) {
    if (!entry) return;
    selected=entry; active=p||entry.cells[0];
    const members=new Set(entry.cells.map(key));
    inputs.forEach(b=>{
      const k=b.parentElement.dataset.cell;
      b.parentElement.classList.toggle('word-active',members.has(k));
      b.parentElement.classList.toggle('cell-active',k===key(active));
    });
    clueButtons.forEach(b=>{const yes=puzzle.entries[+b.dataset.entry]===entry;
      b.classList.toggle('clue-active',yes); b.setAttribute('aria-pressed',String(yes));});
    const summary=`${entry.number} ${view(entry.axis)} · ${entry.zh}（${entry.en.length} 格）`;
    if ($('#current-clue').textContent!==summary) $('#current-clue').textContent=summary;
    $('#direction').disabled=hits(active).length<2;
    if (focus) {
      const input=squareByKey.get(key(active)); input.focus({preventScroll:true});
      const cellBox=input.getBoundingClientRect(),bounds=scroll.getBoundingClientRect();
      if(cellBox.left<bounds.left+8)scroll.scrollLeft-=bounds.left+8-cellBox.left;
      else if(cellBox.right>bounds.right-8)scroll.scrollLeft+=cellBox.right-bounds.right+8;
    }
  }
  function toggle(){const next=hits(active).find(e=>e!==selected);if(next)select(next,active,true);}
  function step(delta){const n=selected.cells.findIndex(p=>key(p)===key(active));if(selected.cells[n+delta])select(selected,selected.cells[n+delta],true);}
  function check(show=false){
    const filled=inputs.filter(b=>b.value);
    updateScore(`已填 ${filled.length}/${inputs.length} 格`);
    const wrong=filled.filter(b=>b.value.toLowerCase()!==expected(b).toLowerCase());
    if(filled.length===inputs.length&&!wrong.length){
      inputs.forEach(b=>b.disabled=true);
      audio.notes([392,523,659]);
      finish('G02',puzzle.entries.length*100,'纵横填字完成！');
    }else if(show){
      const misses=new Set(wrong);
      inputs.forEach(b=>{const bad=misses.has(b);b.parentElement.classList.toggle('incorrect',bad);b.setAttribute('aria-invalid',String(bad));});
      $('#result').textContent=wrong.length?`有 ${wrong.length} 格需要修改，已在棋盘上标出。`:'已填写的字母都对，继续填空格。';
      audio.notes(wrong.length?[196,174]:[330,494]);
    }
  }
  function clear(b){b.parentElement.classList.remove('incorrect');b.removeAttribute('aria-invalid');$('#result').textContent='';}
  inputs.forEach(b=>{
    const p=cellOf(b);
    const choose=()=>{const options=hits(p);select(options.includes(selected)?selected:options.find(e=>e.axis===selected.axis)||options[0],p);};
    let wasActive=false;
    on(b,'pointerdown',()=>{wasActive=key(active)===key(p)&&document.activeElement===b;});
    on(b,'focus',choose);
    on(b,'click',()=>{if(round.done)return;if(wasActive)toggle();else choose();wasActive=false;});
    on(b,'input',()=>{
      if(round.done)return;
      const letter=b.value.replace(/[^a-z]/ig,'').slice(0,1), original=expected(b);
      b.value=original===original.toUpperCase()?letter.toUpperCase():letter.toLowerCase();
      clear(b);
      if(b.value){step(1);audio.notes([286],.06);}
      check();
    });
    on(b,'keydown',e=>{
      if(round.done||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
      if(e.key===' '){e.preventDefault();toggle();}
      else if(e.key==='Backspace'){
        e.preventDefault();if(!b.value)step(-1);const input=squareByKey.get(key(active));input.value='';clear(input);check();
      }else if(e.key==='Enter'){e.preventDefault();check(true);}
      else{
        const delta={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[e.key];if(!delta)return;
        e.preventDefault();const np={r:p.r+delta[0],c:p.c+delta[1]},options=hits(np);
        if(options.length)select(options.find(x=>x.axis===(delta[0]?'down':'across'))||options[0],np,true);
      }
    });
  });
  clueButtons.forEach(b=>on(b,'click',()=>{if(!round.done)select(puzzle.entries[+b.dataset.entry],null,true);}));
  on($('#direction'),'click',()=>{if(!round.done)toggle();});
  on($('#check'),'click',()=>{if(!round.done)check(true);});
  $('#binder-sound').setAttribute('aria-pressed',String(audio.enabled));
  on($('#binder-sound'),'click',e=>e.currentTarget.setAttribute('aria-pressed',String(audio.toggle())));
  select(selected,active);
  updateScore(`已填 0/${inputs.length} 格`);
};
