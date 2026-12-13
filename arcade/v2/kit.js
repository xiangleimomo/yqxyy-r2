// Presentation helpers only: no account access, transport, scores or storage.
globalThis.ArcadeKit = (() => {
  'use strict';
  let enabled = true;
  function sound(signal) {
    let ctx, current;
    const synth = window.speechSynthesis;
    function quiet() {
      if (current) { current = null; synth.cancel(); }
      if (ctx) { ctx.close().catch(() => {}); ctx = null; }
    }
    signal.addEventListener('abort', quiet, {once:true});
    function notes(hz, duration = .18) {
      if (!enabled || signal.aborted || document.hidden) return;
      try {
        ctx ||= new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        hz.forEach((frequency, i) => {
          const osc = ctx.createOscillator(), gain = ctx.createGain();
          const t = ctx.currentTime + i * .072;
          osc.frequency.value = frequency;
          gain.gain.setValueAtTime(0, t);
          gain.gain.linearRampToValueAtTime(.055, t + .008);
          gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
          osc.connect(gain).connect(ctx.destination);
          osc.start(t); osc.stop(t + duration);
        });
      } catch { /* WebViews may not offer audio. Visual feedback is independent. */ }
    }
    function pronounce(word, unavailable) {
      if (signal.aborted || !enabled) return;
      try {
        const voices = synth.getVoices().filter(v => v.localService && /^en\b/i.test(v.lang));
        if (!voices.length) return unavailable();
        if (current) synth.cancel();
        const msg = current = new SpeechSynthesisUtterance(word);
        msg.voice = voices.find(v => v.lang === 'en-US') || voices[0];
        msg.lang = msg.voice.lang; msg.rate = .88;
        msg.onend = msg.onerror = event => {
          if (current !== msg || signal.aborted) return;
          current = null;
          if (event.type === 'error') unavailable();
        };
        synth.speak(msg);
      } catch { current = null; unavailable(); }
    }
    return {notes, pronounce, get enabled(){return enabled;}, toggle(){
      enabled = !enabled;
      if (!enabled) quiet(); else notes([523,784]);
      return enabled;
    }};
  }

  function gridKeys(grid, signal) {
    grid.addEventListener('keydown', event => {
      const buttons = [...grid.children], i = buttons.indexOf(event.target);
      if (i < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
      const n = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
      const step = {ArrowRight:1,ArrowLeft:-1,ArrowUp:-n,ArrowDown:n}[event.key];
      if (!step) return;
      event.preventDefault();
      for (let j = i+step; j >= 0 && j < buttons.length; j += step) {
        if (!buttons[j].disabled) { buttons[j].focus(); return; }
      }
    }, {signal});
  }

  function quality(el, signal) {
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => el.classList.toggle('kit-lite', query.matches ||
      navigator.connection?.saveData || navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2);
    update();
    query.addEventListener('change', update, {signal});
  }
  return {sound, gridKeys, quality};
})();
