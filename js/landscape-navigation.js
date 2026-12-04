(function () {
  const app = window.MobileApp;
  if (!app?.header || !app.bottom) return;
  const media = matchMedia('(orientation: landscape) and (max-width: 1400px)');
  const drawer = document.createElement('aside');
  drawer.className = 'sf-landscape-drawer';
  drawer.id = 'landscapeNavigation';
  drawer.setAttribute('aria-label', '主导航');
  const handle = document.createElement('button');
  handle.type = 'button';
  handle.className = 'sf-landscape-handle';
  handle.textContent = '›';
  handle.setAttribute('aria-label', '展开导航');
  handle.setAttribute('aria-controls', drawer.id);
  const backdrop = document.createElement('button');
  backdrop.type = 'button';
  backdrop.className = 'sf-landscape-backdrop';
  backdrop.setAttribute('aria-label', '收起导航');
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'sf-landscape-close';
  close.textContent = '×';
  close.setAttribute('aria-label', '收起导航');
  drawer.append(close);
  document.body.append(backdrop, drawer, handle);
  let enabled = false;
  let timer;
  const isReader = () => document.body.classList.contains('flipbook-active') || ['reader', 'magazine-reader'].includes(document.body.dataset.mobilePage);
  function setOpen(open, restoreFocus = false) {
    clearTimeout(timer);
    open = Boolean(open && enabled && !isReader());
    document.body.classList.toggle('sf-landscape-nav-open', open);
    drawer.inert = !open;
    drawer.setAttribute('aria-hidden', String(!open));
    handle.setAttribute('aria-expanded', String(open));
    handle.setAttribute('aria-label', open ? '收起导航' : '展开导航');
    if (!open && restoreFocus) handle.focus({ preventScroll: true });
  }
  function update() {
    enabled = app.active && media.matches;
    document.body.classList.toggle('sf-landscape-nav', enabled);
    if (enabled) drawer.append(app.header, app.bottom);
    else {
      document.body.prepend(app.header);
      document.body.append(app.bottom);
    }
    setOpen(false);
    drawer.hidden = !enabled;
    handle.hidden = !enabled || isReader();
  }
  handle.addEventListener('click', event => {
    setOpen(true);
    if (event.detail === 0) close.focus();
  });
  handle.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') setOpen(true); });
  drawer.addEventListener('pointerenter', () => clearTimeout(timer));
  drawer.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && !drawer.matches(':focus-within')) timer = setTimeout(() => setOpen(false), 500);
  });
  close.addEventListener('click', () => setOpen(false, true));
  backdrop.addEventListener('click', () => setOpen(false, true));
  drawer.addEventListener('click', event => {
    if (event.target.closest('a[href], [data-mobile-account]')) setOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && document.body.classList.contains('sf-landscape-nav-open')) setOpen(false, true);
  });
  window.addEventListener('hashchange', () => setOpen(false));
  media.addEventListener('change', update);
  app.media.addEventListener('change', update);
  new MutationObserver(() => {
    handle.hidden = !enabled || isReader();
    if (isReader() && document.body.classList.contains('sf-landscape-nav-open')) setOpen(false);
  }).observe(document.body, { attributes: true, attributeFilter: ['data-mobile-page', 'class'] });
  update();
})();
