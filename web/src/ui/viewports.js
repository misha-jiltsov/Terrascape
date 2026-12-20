// The frames around the 3D views: the compare divider of the main view, and the extra views beside it.
// Aerial photo and height map are flat pictures drawn here; wireframe and second camera are drawn by render/secondary.js.
import { h, iconButton } from './dom.js';
import { VIEWS } from '../render/camera.js';
import { clamp } from '../core/util.js';

export const EXTRA = { aerial: 'Aerial photo', height: 'Height map', wire: 'Wireframe', camera: 'Second camera' };
const HEAD = 28, ACCENT = '#f08a3c';

// A map seen from straight above, with the camera, the chosen thing, dragging, zooming and picking.
function createMap({ place, camera, selection, picture, readout, onGo }) {
  const { HALF } = place, canvas = h('canvas', { class: 'map', tabindex: '0', 'aria-label': 'Map seen from above' }), g = canvas.getContext('2d'), note = h('div', { class: 'readout' });
  let zoom = 1, cx = 0, cy = 0, W = 0, H = 0, last = '', stale = true, over = null;
  const scale = () => Math.min(W, H) / (2 * HALF) * zoom, toX = x => W / 2 + (x - cx) * scale(), toY = y => H / 2 - (y - cy) * scale(), at = e => { const r = canvas.getBoundingClientRect(), s = scale(); return [(e.clientX - r.left - W / 2) / s + cx, (H / 2 - e.clientY + r.top) / s + cy]; };
  const hold = () => { const m = HALF * (1 - 1 / zoom) + 1e-6; cx = clamp(cx, -m, m); cy = clamp(cy, -m, m); };
  let down = null;
  canvas.addEventListener('pointerdown', e => { if (e.button) return; down = { x: e.clientX, y: e.clientY, cx, cy, moved: false }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (down) { const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.hypot(dx, dy) > 4) down.moved = true; if (down.moved) { cx = down.cx - dx / scale(); cy = down.cy + dy / scale(); hold(); } } over = at(e); stale = true; });
  canvas.addEventListener('pointerup', e => { if (down && !down.moved) selection.select(selection.pickAt(...at(e)), { x: e.clientX, y: e.clientY }); down = null; });
  canvas.addEventListener('pointercancel', () => { down = null; }); canvas.addEventListener('pointerleave', () => { over = null; stale = true; });
  canvas.addEventListener('dblclick', e => { const [x, y] = at(e); if (Math.abs(x) < HALF - 3 && Math.abs(y) < HALF - 3) onGo(x, y); });
  canvas.addEventListener('wheel', e => { e.preventDefault(); const p = at(e), z = clamp(zoom * Math.exp(-e.deltaY * .0015), 1, 14); zoom = z; const q = at(e); cx += p[0] - q[0]; cy += p[1] - q[1]; hold(); stale = true; }, { passive: false });
  canvas.addEventListener('keydown', e => { const z = { '+': 1.3, '=': 1.3, '-': 1 / 1.3 }[e.key], m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!z && !m) return; e.preventDefault(); e.stopPropagation(); if (z) zoom = clamp(zoom * z, 1, 14); else { cx += m[0] * 30 / zoom; cy += m[1] * 30 / zoom; } hold(); stale = true; });
  return {
    element: h('div', { class: 'mapbox' }, canvas, note), refresh() { stale = true; },
    draw(w, hh) {
      const d = Math.min(2, devicePixelRatio || 1), c = camera, key = [w, hh, d, c.pos.x.toFixed(1), c.pos.z.toFixed(1), c.yaw.toFixed(2), c.cam.fov.toFixed(0), selection.current?.type, selection.current?.index].join(); if (key === last && !stale) return; last = key; stale = false; W = w; H = hh;
      if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(hh * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(hh * d); } g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#0a0a0b'; g.fillRect(0, 0, w, hh); hold();
      const s = scale(); g.imageSmoothingEnabled = zoom < 8; g.imageSmoothingQuality = 'high'; g.drawImage(picture(), toX(-HALF), toY(HALF), 2 * HALF * s, 2 * HALF * s);
      const item = selection.current; if (item) { g.beginPath(); if (item.data.p) item.data.p.forEach((p, i) => i ? g.lineTo(toX(p[0]), toY(p[1])) : g.moveTo(toX(p[0]), toY(p[1]))); else if (item.type === 'car') { const v = item.data, cs = Math.cos(v.a), sn = Math.sin(v.a); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = a * v.l / 2, q = b * 1; g.lineTo(toX(v.x + p * cs - q * sn), toY(v.y + p * sn + q * cs)); } } else g.arc(toX(item.centre[0]), toY(item.centre[1]), Math.max(3, item.radius * s), 0, 7); g.closePath(); g.fillStyle = ACCENT + '55'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = ACCENT; g.stroke(); }
      const x = toX(c.pos.x), y = toY(-c.pos.z), a = -c.yaw, half = Math.atan(Math.tan(c.cam.fov / 114.6) * c.cam.aspect), R = 46; g.beginPath(); g.moveTo(x, y); g.arc(x, y, R, a - half, a + half); g.closePath(); g.fillStyle = '#ffffff5c'; g.fill(); g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#000'; g.stroke();
      const bar = [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find(m => m * s > 50) || 5000; g.fillStyle = '#000a'; g.fillRect(8, hh - 24, Math.max(44, bar * s) + 12, 17); g.fillStyle = '#fff'; g.fillRect(14, hh - 11, bar * s, 1.5); g.font = '11px "Segoe UI",system-ui,sans-serif'; g.fillText(bar < 1000 ? `${bar} m` : `${bar / 1000} km`, 14, hh - 14);
      const text = over && Math.abs(over[0]) < HALF && Math.abs(over[1]) < HALF ? readout(...over) : ''; if (note.textContent !== text) note.textContent = text;
    },
  };
}

// Colours for heights: dark for low, light for high. Evenly growing lightness, so it also reads without colour vision.
const RAMP = [[13, 17, 38], [33, 63, 106], [28, 112, 122], [82, 158, 106], [190, 196, 92], [253, 240, 200]];
const ramp = t => { const q = clamp(t) * (RAMP.length - 1), i = Math.min(RAMP.length - 2, q | 0), f = q - i; return RAMP[i].map((v, k) => v + (RAMP[i + 1][k] - v) * f); };
const MODES = { surface: ['Surface', 'the top of everything the laser hit'], ground: ['Ground', 'the bare ground under the houses and trees'], above: ['Above ground', 'how far things stand above the ground'] };

function createHeights({ G, S, N, C, HALF }) {
  const value = { surface: o => S[o], ground: o => G[o], above: o => Math.max(0, S[o] - G[o]) }, made = {};
  return {
    at: (mode, x, y) => value[mode](Math.min(N - 1, (y + HALF) / C | 0) * N + Math.min(N - 1, (x + HALF) / C | 0)),
    picture(mode) {
      if (made[mode]) return made[mode]; const f = value[mode], sorted = Float32Array.from({ length: N * N / 16 | 0 }, (_, i) => f(i * 16)).sort(), lo = mode === 'above' ? 0 : sorted[sorted.length * .002 | 0], hi = sorted[sorted.length * .998 | 0], c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N), k = mode === 'ground' ? 1.2 : .28;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * N + i, l = i ? o - 1 : o, r = i < N - 1 ? o + 1 : o, d = j ? o - N : o, u = j < N - 1 ? o + N : o, shade = clamp(1 + ((f(l) - f(r)) + (f(u) - f(d))) * -k * -.5, .45, 1.45), q = ((N - 1 - j) * N + i) * 4, v = ramp((f(o) - lo) / (hi - lo || 1)); for (let e = 0; e < 3; e++) im.data[q + e] = v[e] * shade; im.data[q + 3] = 255; }
      g.putImageData(im, 0, 0); made[mode] = c; Object.assign(c, { lo, hi }); return c;
    },
  };
}

export function createViewports({ center, store, place, camera, selection, secondary, viewer, onViews }) {
  // ---------- compare divider
  const bar = h('div', { id: 'bar', role: 'slider', tabindex: '0', 'aria-label': 'Compare original and rebuilt', 'aria-valuemin': '0', 'aria-valuemax': '100' }), before = h('div', { class: 'tag' }, place.kind === 'land' ? 'Original data' : 'Original scan'), after = h('div', { class: 'tag' }, 'Rebuilt'); center.append(bar, before, after);
  let main = { x: 0, y: 0, w: 1, h: 1 }, side = 0, rects = {}, open = [], closing = false; // closing: the last view is sliding away
  const placeBar = () => { const X = viewer.split * main.w, off = viewer.split <= .002 || viewer.split >= .998; bar.hidden = before.hidden = after.hidden = off; if (off) return; bar.style.left = X + 'px'; before.style.right = center.clientWidth - X + 16 + 'px'; after.style.left = X + 16 + 'px'; bar.setAttribute('aria-valuenow', Math.round(viewer.split * 100)); };
  const setSplit = v => { v = clamp(v); viewer.split = v; placeBar(); store.set('split', v); };
  bar.addEventListener('pointerdown', e => { bar.setPointerCapture(e.pointerId); bar.onpointermove = q => setSplit((q.clientX - main.x) / main.w); }); bar.addEventListener('pointerup', () => { bar.onpointermove = null; }); bar.addEventListener('pointercancel', () => { bar.onpointermove = null; });
  bar.addEventListener('keydown', e => { const d = { ArrowLeft: -.02, ArrowRight: .02 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); setSplit(viewer.split + d); } });

  // ---------- extra views
  const heights = createHeights(place.maps || place), say = (text) => h('span', { class: 'hint' }, text), go = (x, y) => { if (camera.walk) [x, y] = place.freeSpot(x, y); camera.go(camera.walk ? { x, y, up: 1.62, yaw: camera.yaw, pitch: camera.pitch, fov: camera.cam.fov } : { x, y, z: Math.max(camera.pos.y, selection.clearOf(x, y)), flying: camera.mode === 'fly', yaw: camera.yaw, pitch: camera.pitch, fov: camera.cam.fov }, true); };
  const shared = { place, camera, selection, onGo: go }, aerial = createMap({ ...shared, picture: () => place.photo, readout: (x, y) => `${Math.abs(x).toFixed(0)} m ${x < 0 ? 'west' : 'east'}, ${Math.abs(y).toFixed(0)} m ${y < 0 ? 'south' : 'north'} of the centre` });
  const mode = () => place.kind === 'land' ? 'ground' : store.get('heightMode'), relief = createMap({ ...shared, picture: () => heights.picture(mode()), readout: (x, y) => `${heights.at(mode(), x, y).toFixed(1)} m` });
  const scaleLow = h('span'), scaleHigh = h('span'), scaleBar = h('i', { style: `background:linear-gradient(90deg,${RAMP.map(c => `rgb(${c})`).join()})` }), scale = h('div', { class: 'scale' }, scaleLow, scaleBar, scaleHigh); relief.element.append(scale);
  const modePick = h('select', { 'aria-label': 'Which height', onchange: e => store.set('heightMode', e.target.value) }, Object.entries(MODES).filter(([k]) => place.kind !== 'land' || k === 'ground').map(([k, [t, title]]) => h('option', { value: k, title }, t)));
  store.on('heightMode', v => { modePick.value = v; const p = panes.height; if (p && !p.el.hidden) labelScale(); relief.refresh(); });
  const labelScale = () => { const p = heights.picture(mode()); scaleLow.textContent = `${p.lo.toFixed(0)} m`; scaleHigh.textContent = `${p.hi.toFixed(0)} m`; modePick.title = `Shows ${MODES[mode()][1]}`; };
  const from = h('select', { 'aria-label': 'Second camera position', onchange: e => { const v = e.target.value; if (v === 'here') store.set('secondCamera', camera.here()); else if (v.startsWith('b')) { const b = store.marks()[+v.slice(1)]; if (b) store.set('secondCamera', structuredClone(b.view)); } else store.set('secondCamera', v.slice(1)); } });
  const fillFrom = () => { const v = store.get('secondCamera'), free = typeof v !== 'string'; from.replaceChildren(h('option', { value: 'vfollow' }, 'Behind the main camera'), ...Object.keys(VIEWS).map(k => h('option', { value: 'v' + k }, namesOfViews(place)[k])), ...store.marks().map((b, i) => h('option', { value: 'b' + i }, b.name)), h('option', { value: 'here' }, 'Copy the main view'), ...(free ? [h('option', { value: 'free' }, 'Own position')] : [])); from.value = free ? 'free' : 'v' + v; };
  store.on('secondCamera', v => { secondary.second.set(v); fillFrom(); }, true); store.on('bookmarks', fillFrom);
  const pad = h('div', { class: 'pad', tabindex: '0', 'aria-label': 'Second camera. Drag to look around, wheel to move.' }); let drag = null, saver = 0; const keep = () => { clearTimeout(saver); saver = setTimeout(() => store.set('secondCamera', secondary.second.view()), 300); };
  pad.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; pad.setPointerCapture(e.pointerId); }); pad.addEventListener('pointermove', e => { if (!drag) return; secondary.second.turn((e.clientX - drag[0]) * .005, (e.clientY - drag[1]) * .005); drag = [e.clientX, e.clientY]; keep(); }); pad.addEventListener('pointerup', () => { drag = null; }); pad.addEventListener('pointercancel', () => { drag = null; });
  pad.addEventListener('wheel', e => { e.preventDefault(); secondary.second.forward(-e.deltaY * .05); keep(); }, { passive: false });
  pad.addEventListener('keydown', e => { const t = { ArrowLeft: [.06, 0], ArrowRight: [-.06, 0], ArrowUp: [0, .05], ArrowDown: [0, -.05] }[e.key], f = { '+': 4, '=': 4, '-': -4 }[e.key]; if (!t && !f) return; e.preventDefault(); e.stopPropagation(); if (t) secondary.second.turn(...t); else secondary.second.forward(f); keep(); });

  const parts = { aerial: [aerial.element, say('Double-click to go there')], height: [relief.element, modePick], wire: [h('div', { class: 'glass' }), say('Same camera as the main view')], camera: [pad, from] }, panes = {};
  for (const k in EXTRA) { const [body, tool] = parts[k], el = h('section', { class: 'view', hidden: true, 'aria-label': EXTRA[k] }, h('header', {}, h('b', {}, EXTRA[k]), tool, iconButton('close', `Close ${EXTRA[k].toLowerCase()}`, () => onViews(open.filter(v => v !== k)))), body); panes[k] = { el, body }; center.append(el); }
  const grip = h('div', { class: 'grip middle', role: 'separator', tabindex: '0', 'aria-orientation': 'vertical', 'aria-label': 'Resize the extra views', title: 'Drag to resize' }); center.append(grip); let W = null;

  return {
    setSplit, get main() { return main; }, get rects() { return rects; }, get open() { return open; },
    connect(workspace) {
      W = workspace; const share = e => 1 - (e.clientX - main.x) / center.clientWidth;
      grip.addEventListener('pointerdown', e => { grip.setPointerCapture(e.pointerId); grip.classList.add('on'); grip.onpointermove = q => W.setShare(share(q)); const end = () => { grip.onpointermove = grip.onpointerup = grip.onpointercancel = null; grip.classList.remove('on'); W.setShare(W.layout.share, true); }; grip.onpointerup = grip.onpointercancel = end; });
      grip.addEventListener('keydown', e => { const d = { ArrowLeft: .03, ArrowRight: -.03 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); W.setShare(W.layout.share + d, true); } });
      const sync = () => { const next = W.layout.views.filter(v => EXTRA[v]); for (const k of ['wire', 'camera']) if (next.includes(k)) secondary.open(k); else if (open.includes(k) && next.length) secondary.close(k); if (next.length) open = [...next]; closing = !next.length; this.layout(); }; W.onChange(sync); sync();
    },
    // Called by the workspace whenever the rectangle for the 3D views changes
    layout(r) {
      if (r) { main = r.main; side = r.side; } if (closing && side < 1 && open.length) { for (const k of open) secondary.close(k); open = []; }
      const n = open.length, each = n ? main.h / n : 0; rects = {}; grip.hidden = side < 2; grip.style.left = main.w + 'px';
      for (const k in panes) { const i = open.indexOf(k), el = panes[k].el; el.hidden = i < 0 || side < 2; if (el.hidden) continue; const top = Math.round(i * each), bottom = Math.round((i + 1) * each); Object.assign(el.style, { left: main.w + 'px', width: side + 'px', top: top + 'px', height: bottom - top + 'px' }); rects[k] = { x: main.x + main.w + 1, y: main.y + top + HEAD, w: Math.max(0, side - 1), h: Math.max(0, bottom - top - HEAD - (i < n - 1 ? 1 : 0)) }; }
      if (rects.height) labelScale(); placeBar();
    },
    // Prepares the maps one piece at a time while nothing else is going on, so that opening one does not stutter
    warm() { const idle = window.requestIdleCallback || (f => setTimeout(f, 200)), work = [...(place.kind === 'land' ? ['ground'] : Object.keys(MODES)).map(k => () => heights.picture(k)), () => { if (!rects.aerial) aerial.draw(64, 64); }, () => { if (!rects.height) relief.draw(64, 64); }], next = () => { work.shift()(); if (work.length) idle(next); }; idle(next); },
    // The flat maps are redrawn only when something on them changed
    draw() { for (const [k, m] of [['aerial', aerial], ['height', relief]]) if (rects[k]?.w > 8 && rects[k].h > 8) m.draw(rects[k].w, rects[k].h); },
  };
}
export const namesOfViews = place => place.kind === 'land' ? { ...VIEW_NAMES, park: 'Open country' } : VIEW_NAMES;
export const VIEW_NAMES = { postcard: 'Postcard', street: 'Street', above: 'From above', park: 'Park' };
