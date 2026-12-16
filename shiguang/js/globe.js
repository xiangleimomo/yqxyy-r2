let landRequest;
const radians = Math.PI / 180;

// Orthographic globe drawn locally. No map token, tiles, tracking, or worker.
export function mountGlobe(canvas, records, onOpen) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  let longitude = 104, latitude = 26, zoom = 1, land = [], disposed = false;
  let width = 0, height = 0, dragging = false, pointer = null, moved = 0;
  let visibleMarkers = [];
  const container = canvas.closest('.globe-layout');
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  if (!landRequest) landRequest = fetch('/shiguang/assets/land-points.json').then(response => {
    if (!response.ok) throw new Error('Map data unavailable');
    return response.json();
  }).catch(error => { landRequest = null; throw error; });
  landRequest.then(data => { if (!disposed) { land = data.points; draw(); } }).catch(() => { if (!disposed) draw(); });

  function project(lon, lat) {
    const lambda = (lon - longitude) * radians, phi = lat * radians, center = latitude * radians;
    return [Math.cos(phi) * Math.sin(lambda), Math.cos(center) * Math.sin(phi) - Math.sin(center) * Math.cos(phi) * Math.cos(lambda), Math.sin(center) * Math.sin(phi) + Math.cos(center) * Math.cos(phi) * Math.cos(lambda)];
  }

  function resize() {
    if (disposed) return;
    const rect = canvas.getBoundingClientRect();
    width = rect.width; height = rect.height;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0); draw();
  }

  function draw() {
    if (disposed || !width || !height) return;
    ctx.clearRect(0, 0, width, height);
    const radius = Math.min(width, height) * .38 * zoom;
    const cx = width / 2, cy = height / 2 - 10;
    const glow = ctx.createRadialGradient(cx, cy, radius * .7, cx, cy, radius * 1.15);
    glow.addColorStop(0, '#385c7410'); glow.addColorStop(.7, '#3276aa20'); glow.addColorStop(1, '#101b3000');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, radius * 1.15, 0, Math.PI * 2); ctx.fill();
    const ocean = ctx.createRadialGradient(cx - radius * .4, cy - radius * .4, 0, cx, cy, radius);
    ocean.addColorStop(0, '#172f45'); ocean.addColorStop(.7, '#0c1d2e'); ocean.addColorStop(1, '#050d18');
    ctx.fillStyle = ocean; ctx.strokeStyle = '#5982a04a'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = '#5d829b22'; ctx.lineWidth = .6;
    const line = points => {
      ctx.beginPath(); let active = false;
      for (const [lon, lat] of points) {
        const [x, y, z] = project(lon, lat);
        if (z < 0) { active = false; continue; }
        if (active) ctx.lineTo(cx + x * radius, cy - y * radius); else ctx.moveTo(cx + x * radius, cy - y * radius);
        active = true;
      }
      ctx.stroke();
    };
    for (let lat = -60; lat <= 60; lat += 30) line(Array.from({ length: 181 }, (_, index) => [-180 + index * 2, lat]));
    for (let lon = -180; lon < 180; lon += 30) line(Array.from({ length: 91 }, (_, index) => [lon, -90 + index * 2]));
    for (const [lon, lat] of land) {
      const [x, y, z] = project(lon, lat); if (z < 0) continue;
      ctx.fillStyle = `rgba(159,184,189,${.25 + z * .58})`;
      ctx.beginPath(); ctx.arc(cx + x * radius, cy - y * radius, Math.max(.6, radius / 180), 0, Math.PI * 2); ctx.fill();
    }
    visibleMarkers = [];
    for (const entry of records) {
      const meta = entry.metadata || {};
      if (!Number.isFinite(meta.latitude) || !Number.isFinite(meta.longitude)) continue;
      const [x, y, z] = project(meta.longitude, meta.latitude); if (z < .01) continue;
      const px = cx + x * radius, py = cy - y * radius;
      visibleMarkers.push({ x: px, y: py, entry });
      ctx.fillStyle = '#f3704335'; ctx.beginPath(); ctx.arc(px, py, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff9d65'; ctx.beginPath(); ctx.arc(px, py, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffd5aa'; ctx.stroke();
      if (z > .15) {
        ctx.fillStyle = '#f4dbca'; ctx.font = '11px sans-serif'; ctx.textAlign = 'left';
        ctx.fillText(entry.title.slice(0, 12), px + 12, py + 4);
      }
    }
    ctx.restore();
    if (!land.length) { ctx.fillStyle = '#8194a9'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('正在加载陆地数据…', cx, cy + radius + 26); }
  }

  function down(event) { dragging = true; moved = 0; pointer = [event.clientX, event.clientY]; canvas.setPointerCapture(event.pointerId); }
  function move(event) {
    if (!dragging) return;
    const dx = event.clientX - pointer[0], dy = event.clientY - pointer[1];
    moved += Math.abs(dx) + Math.abs(dy); longitude -= dx * .35 / zoom; latitude = Math.max(-85, Math.min(85, latitude + dy * .3 / zoom));
    pointer = [event.clientX, event.clientY]; draw();
  }
  function up(event) {
    if (!dragging) return; dragging = false;
    if (moved > 5) return;
    const rect = canvas.getBoundingClientRect();
    const hit = visibleMarkers.find(marker => Math.hypot(marker.x - (event.clientX - rect.left), marker.y - (event.clientY - rect.top)) < 12);
    if (hit) onOpen(hit.entry.id);
  }
  function wheel(event) { event.preventDefault(); zoom = Math.max(.65, Math.min(2.5, zoom - event.deltaY * .001)); draw(); }
  function key(event) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'ArrowLeft') longitude += 10;
    if (event.key === 'ArrowRight') longitude -= 10;
    if (event.key === 'ArrowUp') zoom = Math.min(2.5, zoom + .1);
    if (event.key === 'ArrowDown') zoom = Math.max(.65, zoom - .1);
    if (event.key === 'Home') { longitude = 104; latitude = 26; zoom = 1; }
    draw();
  }
  function controls(event) {
    const action = event.target.closest('[data-globe]')?.dataset.globe;
    if (action === 'in') zoom = Math.min(2.5, zoom + .15);
    if (action === 'out') zoom = Math.max(.65, zoom - .15);
    if (action === 'reset') { longitude = 104; latitude = 26; zoom = 1; }
    const id = event.target.closest('[data-globe-entry]')?.dataset.globeEntry;
    if (id) {
      const record = records.find(entry => entry.id === id);
      if (Number.isFinite(record?.metadata?.longitude)) { longitude = record.metadata.longitude; latitude = record.metadata.latitude; }
      else onOpen(id);
    }
    if (action || id) draw();
  }
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', wheel, { passive: false }); canvas.addEventListener('keydown', key); container.addEventListener('click', controls);
  resize();
  return () => {
    disposed = true; observer.disconnect();
    canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up);
    canvas.removeEventListener('wheel', wheel); canvas.removeEventListener('keydown', key); container.removeEventListener('click', controls);
  };
}
