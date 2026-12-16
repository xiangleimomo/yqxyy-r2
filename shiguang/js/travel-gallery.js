import { uploadPone, MAX_PONE_FILE } from './pone-upload.js';
import { escapeHTML as esc } from './model.js';
import { normalizeTravelMedia, mediaFromLines } from './travel-media.js';
export function galleryHTML(items) {
  let media;
  try { media = normalizeTravelMedia(items); } catch { return ''; }
  if (!media.length) return '';
  return `<section class="travel-gallery" aria-label="旅行图片与视频"><div class="gallery-stage-shell"><div class="gallery-stage" tabindex="0" role="region" aria-label="左右滑动查看图片和视频，也可使用左右方向键">${media.map((item, index) => `<div class="gallery-slide" data-slide="${index}" role="group" aria-label="第 ${index + 1} 项，共 ${media.length} 项">${item.type === 'video' ? `<video controls playsinline preload="none" referrerpolicy="no-referrer" aria-label="旅行视频 ${index + 1}" src="${esc(item.url)}"></video>` : `<img src="${esc(item.url)}" alt="旅行照片 ${index + 1}" draggable="false" referrerpolicy="no-referrer" ${index ? 'loading="lazy"' : ''}>`}<p class="gallery-error" role="status" hidden>媒体无法加载，请编辑记录更新链接。</p></div>`).join('')}</div>${media.length > 1 ? `<span class="gallery-position" aria-live="polite">1 / ${media.length}</span>` : ''}</div>${media.length > 1 ? '<p class="gallery-caption">左右滑动查看 · 电脑可拖动图片或使用左右方向键</p>' : ''}</section>`;
}
export function mountGallery(root) {
  const gallery = root.querySelector('.travel-gallery'); if (!gallery) return () => {};
  const viewport = gallery.querySelector('.gallery-stage');
  const slides = [...gallery.querySelectorAll('[data-slide]')];
  const position = gallery.querySelector('.gallery-position');
  let current = 0, drag = null;
  function update() {
    if (!viewport.clientWidth) return;
    const next = Math.max(0, Math.min(slides.length - 1, Math.round(viewport.scrollLeft / viewport.clientWidth)));
    if (next !== current) { slides[current]?.querySelector('video')?.pause(); current = next; }
    if (position) position.textContent = `${current + 1} / ${slides.length}`;
  }
  function show(index, behavior = 'smooth') {
    const next = Math.max(0, Math.min(slides.length - 1, index));
    viewport.scrollTo({ left: next * viewport.clientWidth, behavior: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : behavior });
  }
  const down = event => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || event.target.closest('video, button, a, input')) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: viewport.scrollLeft };
    viewport.setPointerCapture?.(event.pointerId); viewport.classList.add('is-dragging');
  };
  const move = event => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    if (Math.abs(dx) < 4 || Math.abs(dx) < Math.abs(event.clientY - drag.y)) return;
    event.preventDefault(); viewport.scrollLeft = drag.left - dx;
  };
  const up = event => {
    if (!drag || drag.id !== event.pointerId) return;
    drag = null; viewport.classList.remove('is-dragging');
    if (viewport.hasPointerCapture?.(event.pointerId)) viewport.releasePointerCapture(event.pointerId);
    if (viewport.clientWidth) show(Math.round(viewport.scrollLeft / viewport.clientWidth));
  };
  const key = event => {
    if (event.target.closest('video')) return;
    if (['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); show(current + (event.key === 'ArrowRight' ? 1 : -1)); }
  };
  const error = event => { const slide = event.target.closest?.('.gallery-slide'); if (slide) slide.querySelector('.gallery-error').hidden = false; };
  const resize = () => show(current, 'auto');
  viewport.addEventListener('scroll', update, { passive: true }); viewport.addEventListener('keydown', key);
  viewport.addEventListener('pointerdown', down); viewport.addEventListener('pointermove', move);
  viewport.addEventListener('pointerup', up); viewport.addEventListener('pointercancel', up); viewport.addEventListener('lostpointercapture', up);
  gallery.addEventListener('error', error, true); globalThis.addEventListener?.('resize', resize);
  return () => {
    gallery.querySelectorAll('video').forEach(video => { video.pause(); video.removeAttribute('src'); video.load(); });
    viewport.removeEventListener('scroll', update); viewport.removeEventListener('keydown', key);
    viewport.removeEventListener('pointerdown', down); viewport.removeEventListener('pointermove', move);
    viewport.removeEventListener('pointerup', up); viewport.removeEventListener('pointercancel', up); viewport.removeEventListener('lostpointercapture', up);
    gallery.removeEventListener('error', error, true); globalThis.removeEventListener?.('resize', resize);
  };
}
export function setupTravelEditor() {
  const $ = selector => document.querySelector(selector);
  let originalNoteId = '', generation = 0, uploading = false;
  const groups = { image: $('#travel-images'), video: $('#travel-videos') };
  const cover = () => $('#entry-form').elements.image_url;
  const lines = type => groups[type].value.split(/\r?\n/).filter(Boolean);
  function paint() {
    for (const type of ['image', 'video']) {
      $(`#travel-${type}-list`).innerHTML = lines(type).map((url, index) => `<div class="travel-upload-item"><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${type === 'image' ? '图片' : '视频'} ${index + 1}</a><button type="button" data-media-type="${type}" data-media-index="${index}" data-media-move="-1" ${index === 0 ? 'disabled' : ''}>上移</button><button type="button" data-media-type="${type}" data-media-index="${index}" data-media-move="1" ${index === lines(type).length - 1 ? 'disabled' : ''}>下移</button><button type="button" data-media-type="${type}" data-media-index="${index}" data-media-remove>移除</button></div>`).join('');
    }
    $('#travel-cover-list').innerHTML = cover().value ? `<div class="travel-upload-item"><img src="${esc(cover().value)}" alt="当前封面" width="60"><button type="button" data-cover-remove>移除封面</button></div>` : '<p>尚未选择封面</p>';
  }
  $('#travel-media-editor').addEventListener('click', event => {
    const button = event.target.closest('button'); if (!button || uploading) return;
    if (button.hasAttribute('data-cover-remove')) { cover().value = ''; document.dispatchEvent(new Event('travel-cover-changed')); paint(); return; }
    const type = button.dataset.mediaType; if (!groups[type]) return;
    const list = lines(type), i = Number(button.dataset.mediaIndex);
    if (button.hasAttribute('data-media-remove')) list.splice(i, 1);
    else { const j = i + Number(button.dataset.mediaMove); if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; }
    groups[type].value = list.join('\n'); paint();
  });
  for (const type of ['cover', 'image', 'video']) {
    $(`#travel-${type}-upload`).addEventListener('change', async event => {
      const input = event.target, files = [...input.files]; if (!files.length || uploading) return;
      const token = generation;
      const status = $('#travel-upload-status');
      if (files.some(file => file.size > MAX_PONE_FILE)) { status.textContent = '每个文件最大 1 GiB，请缩小文件后重试。'; input.value = ''; return; }
      if (type !== 'cover' && lines('image').length + lines('video').length + files.length > 18) { status.textContent = '每段旅程最多添加 18 项内容。'; input.value = ''; return; }
      uploading = true;
      $('#travel-media-editor').querySelectorAll('input,button').forEach(el => el.disabled = true);
      try {
        for (let i = 0; i < files.length; i++) {
          status.textContent = `正在上传 ${i + 1} / ${files.length}：${files[i].name}`;
          const url = await uploadPone(files[i], percent => { if (generation === token) status.textContent = `正在上传 ${i + 1} / ${files.length}：${files[i].name} · ${percent}%${percent === 100 ? '，正在等待 pone 返回地址…' : ''}`; });
          if (generation !== token) return;
          if (type === 'cover') { cover().value = url; document.dispatchEvent(new Event('travel-cover-changed')); }
          else groups[type].value = [...lines(type), url].join('\n');
          paint();
        }
        status.textContent = '上传完成，点击“好好收藏”保存。';
      } catch (error) { if (generation === token) status.textContent = `${error.message} 已完成的文件仍保留，可继续选择剩余文件。`; }
      finally {
        if (generation === token) { uploading = false; input.value = ''; $('#travel-media-editor').querySelectorAll('input,button').forEach(el => el.disabled = false); paint(); }
      }
    });
  }
  return {
    reset(enabled, metadata = {}) {
      generation++; uploading = false;
      $('#travel-media-editor').querySelectorAll('input,button').forEach(el => { el.disabled = false; if (el.type === 'file') el.value = ''; });
      $('#travel-upload-status').textContent = '';
      $('#travel-media-editor').hidden = !enabled;
      const media = enabled ? normalizeTravelMedia(metadata.media || []) : [];
      originalNoteId = enabled ? metadata.xhs_note_id || '' : '';
      $('#travel-images').value = media.filter(item => item.type === 'image').map(item => item.url).join('\n');
      $('#travel-videos').value = media.filter(item => item.type === 'video').map(item => item.url).join('\n');
      if (enabled) paint();
    },
    busy() { return uploading; },
    metadata() { return { media: mediaFromLines($('#travel-images').value, $('#travel-videos').value), ...(originalNoteId ? { xhs_note_id: originalNoteId } : {}) }; }
  };
}
