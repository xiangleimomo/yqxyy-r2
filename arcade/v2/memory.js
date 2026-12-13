globalThis.ArcadeMemory = function (pool) {
  'use strict';
  const cards = ArcadeRules.shuffle(pool.flatMap(w => [
    {text:w.en, key:w.en, lang:'en'}, {text:w.zh, key:w.en, lang:'zh-CN'}
  ]));
  const hidden = i => '背面卡片 ' + (i + 1);
  const compass = `<svg width="0" height="0" aria-hidden="true" style="position:absolute">
    <defs><linearGradient id="brass" x2=".6" y2="1">
      <stop stop-color="#fff8c7"/><stop offset=".54" stop-color="#ffcc73"/><stop offset="1" stop-color="#b66939"/>
    </linearGradient>
    <symbol id="orrery" viewBox="-50 -50 100 100">
      <g stroke="url(#brass)" fill="none">
        <circle r="36" stroke-dasharray="1 5.283" stroke-width="3"/>
        <circle r="32"/><ellipse rx="21" ry="40" transform="rotate(36)"/>
        <ellipse rx="44" ry="13" transform="rotate(-32)" stroke-width="2"/>
        <path d="M0-26Q2-3 19 0Q2 3 0 26Q-2 3-19 0Q-2-3 0-26" fill="url(#brass)"/>
      </g>
      <circle cx="-27" cy="22" r="4" fill="#ffdc91"/><circle cx="29" cy="-11" r="2.5" fill="#fff2cf"/>
    </symbol></defs></svg>`;
  shell('G03','中英文翻翻乐',`<div class="observatory">
    ${compass}
    <div class="obs-meta">
      <div class="obs-stars" aria-hidden="true">${pool.map(() => '<i></i>').join('')}</div>
      <button type="button" class="obs-sound"></button>
    </div>
    <div class="obs-grid" role="group" aria-label="翻出对应的英文和中文">
      ${cards.map((c,i) => `<button type="button" class="memory-card" data-i="${i}" aria-label="${hidden(i)}">
        <span class="obs-turn" aria-hidden="true">
          <span class="obs-cover"><svg viewBox="-50 -50 100 100"><use href="#orrery" width="100" height="100" x="-50" y="-50"/></svg></span>
          <span class="card-face" lang="${c.lang}">${esc(c.text)}</span>
        </span>
      </button>`).join('')}
    </div>
    <div class="obs-dock"><span role="status" aria-live="polite">翻开两张，找到对应的英文和中文</span>
      <button type="button" class="obs-read" hidden>听发音</button>
    </div>
  </div>`, '每次翻两张，中英文相符时留下。方向键移动，回车翻牌。');
  const root = app.querySelector('.observatory'), grid = root.querySelector('.obs-grid');
  const buttons = [...grid.children], stars = root.querySelector('.obs-stars').children;
  const status = root.querySelector('[role="status"]'), sound = root.querySelector('.obs-sound');
  const read = root.querySelector('.obs-read'), signal = round.abort.signal;
  const audio = ArcadeKit.sound(signal);
  ArcadeKit.gridKeys(grid, signal);
  ArcadeKit.quality(root, signal);
  root.style.setProperty('--pairs', pool.length);
  const matched = new Set();
  let first = null, moves = 0, locked = false, spoken = '';
  function hud() {
    updateScore(`配对 ${matched.size}/${pool.length} · 翻牌 ${moves} 次`);
    sound.textContent = audio.enabled ? '声音开' : '声音关';
    sound.setAttribute('aria-pressed', String(audio.enabled));
    read.hidden = !spoken || !audio.enabled;
  }
  function voice() {
    const word = spoken;
    if (word) audio.pronounce(word, () => {
      if (spoken === word) status.textContent = word + ' · 暂无本机英语语音';
    });
  }
  hud();
  on(sound, 'click', () => { audio.toggle(); hud(); });
  on(read, 'click', voice);
  // Set type scale from the actual face dimensions, not vocabulary length alone.
  function fit() {
    for (const button of buttons) {
      const face = button.querySelector('.card-face');
      let px = Math.min(26, Math.floor(button.clientHeight * .31));
      if (face.lang === 'en') px = Math.max(13, Math.min(px, Math.floor((button.clientWidth-18) / (.58*face.textContent.length))));
      do {
        face.style.fontSize = px + 'px';
        if (face.scrollWidth <= face.clientWidth && face.scrollHeight <= face.clientHeight) break;
      } while (--px >= 13);
    }
  }
  const observer = new ResizeObserver(fit);
  observer.observe(grid);
  signal.addEventListener('abort', () => observer.disconnect(), {once:true});
  buttons.forEach((button,i) => on(button, 'click', () => {
    if (round.done || locked || matched.has(cards[i].key) || first === i) return;
    const card = cards[i];
    button.classList.add('open');
    button.setAttribute('aria-label', card.text);
    audio.notes([first === null ? 440 : 523], .1);
    spoken = card.lang === 'en' ? card.text : '';
    if (first === null) {
      first = i;
      status.textContent = card.text;
      hud();
      return;
    }
    const pair = [first,i], correct = cards[first].key === card.key;
    moves++;
    locked = true;
    status.textContent = card.text;
    hud();
    later(() => {
      pair.forEach(j => buttons[j].classList.add(correct ? 'aligned' : 'miss'));
      audio.notes(correct ? [659,831,988] : [330,277]);
      if (correct) {
        stars[matched.size].classList.add('lit');
        spoken = card.key;
        status.textContent = pair.map(j => cards[j].text).join(' · ');
        hud();
      } else {
        status.textContent = '不匹配，记住位置再试';
      }
    }, 340);
    later(() => {
      const moveFocus = pair.some(j => buttons[j] === document.activeElement);
      if (correct) {
        matched.add(card.key);
        pair.forEach(j => {
          buttons[j].classList.add('matched');
          buttons[j].disabled = true;
        });
        if (moveFocus) buttons.find(b => !b.disabled)?.focus({preventScroll:true});
      } else {
        pair.forEach(j => {
          buttons[j].classList.remove('open','miss');
          buttons[j].setAttribute('aria-label', hidden(j));
        });
        spoken = '';
      }
      first = null;
      locked = false;
      hud();
      if (matched.size === pool.length) {
        finish('G03',Math.max(pool.length*10,pool.length*100-(moves-pool.length)*20),'全部配对成功！');
        const next = app.querySelector('#campaign-next');
        if (next) {
          // Campaign owns the new checkpoint round; do not retain the outgoing signal.
          const review = document.createElement('div'), player = ArcadeKit.sound(round.abort.signal);
          review.className = 'obs-review';
          review.innerHTML = pool.map(w => `<button type="button"><b lang="en">${esc(w.en)}</b> ${esc(w.zh)}</button>`).join('') +
            '<small role="status"></small>';
          const hint = review.querySelector('small');
          hint.textContent = player.enabled ? '点词条听发音' : '声音已关闭';
          review.querySelectorAll('button').forEach((btn,i) => {
            if (!player.enabled) btn.disabled = true;
            on(btn,'click', () => player.pronounce(pool[i].en, () => { hint.textContent = '暂无本机英语语音'; }));
          });
          next.before(review);
          updateScore('本盘 ' + moves + ' 次 · ' + pool.length + ' 对');
          next.focus({preventScroll:true});
        }
      }
    }, 750);
  }));
};
