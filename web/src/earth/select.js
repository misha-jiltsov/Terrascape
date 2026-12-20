// Choosing a region on the globe: drag a rectangle, or click the corners of a polygon. Afterwards every corner can be dragged.
import { h } from '../ui/dom.js';
import { DEG } from './geo.js';
import { area, length, nearest, squareOf, shapesOf, crosses } from './geodesy.js';

const NS = 'http://www.w3.org/2000/svg', MOST = 40;
export const SIDE = { least: 120, leastLand: 500, laser: 800, sections: 5000, land: 30000 }; // metres along one side of the square that is built: with laser detail in one piece, with laser detail read in sections, and as terrain

// tool: '' (nothing), 'rect' or 'poly'. While drawing, points grow; when done they are the outline in degrees [longitude, latitude].
export function createSelect({ earth, surface, box, rect }) {
  const listeners = new Set(), shape = document.createElementNS(NS, 'svg'), layer = h('div', { class: 'picks' }), parts = {}; shape.setAttribute('class', 'picked'); shape.setAttribute('aria-hidden', 'true');
  for (const k of ['built', 'square', 'fill', 'line']) { parts[k] = document.createElementNS(NS, 'path'); parts[k].setAttribute('class', k); shape.append(parts[k]); } box.append(shape, layer);
  let tool = '', points = [], done = false, hover = null, dots = [], mids = [], moving = false; const tell = () => { for (const f of listeners) f(); };

  const box4 = (a, b) => { const [w, e] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])], [s, n] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])]; return [[w, s], [e, s], [e, n], [w, n]]; };
  // A spot of the globe under the pointer, caught by the corners and edges of sections that stand already, when they are closer than about 12 pixels. Alt lets go.
  function caught(e, lines = false) {
    const s = earth.spotAt(e.clientX, e.clientY); if (!s || !S.snap || e.altKey) return s; const o = earth.spotAt(e.clientX + 12, e.clientY); if (!o) return s; const k = Math.cos(s[1] * DEG), reach = Math.hypot((o[0] - s[0]) * k, o[1] - s[1]), near = earth.regions.filter(r => Math.abs(r.lat - s[1]) < .3 && Math.abs(r.lon - s[0]) * k < .3).flatMap(shapesOf), far = p => Math.hypot((p[0] - s[0]) * k, p[1] - s[1]);
    let best = null, d = reach; for (const l of near) for (const p of l) if (far(p) < d) { d = far(p); best = p; } if (best) return [...best];
    // a rectangle has only straight sides, so each of them may lie on the line of another one
    if (lines) { const out = [...s]; for (const i of [0, 1]) { let m = reach / (i ? 1 : k); for (const l of near) for (const p of l) if (Math.abs(p[i] - s[i]) < m && far([i ? s[0] : p[0], i ? p[1] : s[1]]) < reach) { m = Math.abs(p[i] - s[i]); out[i] = p[i]; } } return out; }
    for (const l of near) l.forEach((a, i) => { const q = nearest(s, a, l[(i + 1) % l.length]); if (far(q) < d) { d = far(q); best = q; } }); return best || s;
  }
  // Follows a drag anywhere in the window. go(spot) gets the place on the globe under the pointer.
  function drag(e, target, go, end) {
    target.setPointerCapture(e.pointerId); moving = true; const id = e.pointerId, move = q => { if (q.pointerId !== id) return; q.stopImmediatePropagation(); const s = caught(q, tool === 'rect'); if (s) { go(s, q); tell(); } }, stop = q => { if (q.pointerId !== id) return; q.stopImmediatePropagation(); for (const [t, f] of ears) target.removeEventListener(t, f, true); moving = false; end?.(q); tell(); }, ears = [['pointermove', move], ['pointerup', stop], ['pointercancel', stop]];
    for (const [t, f] of ears) target.addEventListener(t, f, true);
  }
  const grips = () => {
    for (const d of [...dots, ...mids]) d.remove(); dots = []; mids = []; if (tool === 'poly' && !done) { dots = points.map((p, i) => h('button', { type: 'button', class: `corner${i ? '' : ' first'}`, title: i ? '' : 'Click to close the shape', 'aria-label': i ? `Corner ${i + 1}` : 'First corner. Click to close the shape.', onclick: () => { if (!i) S.finish(); } })); layer.append(...dots); return; }
    if (!done) return;
    dots = points.map((p, i) => h('button', { type: 'button', class: 'corner', title: tool === 'poly' ? 'Drag to move. Delete removes this corner.' : 'Drag to change the rectangle', 'aria-label': `Corner ${i + 1}. Arrow keys move it.`,
      onpointerdown: e => { if (e.button) return; e.preventDefault(); e.currentTarget.focus({ focusVisible: false }); const far = points[(i + 2) % 4]; drag(e, e.currentTarget, s => put(i, s, far)); },
      onkeydown: e => {
        if (tool === 'poly' && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); e.stopPropagation(); if (points.length > 3) { points.splice(i, 1); grips(); tell(); layer.querySelectorAll('.corner')[Math.min(i, points.length - 1)]?.focus(); } return; }
        const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!m) return; e.preventDefault(); e.stopPropagation(); const k = (e.shiftKey ? 50 : 5) / 111320, p = points[i]; put(i, [p[0] + m[0] * k / Math.cos(p[1] * DEG), p[1] + m[1] * k], points[(i + 2) % 4]); tell();
      } }));
    if (tool === 'poly' && points.length < MOST) mids = points.map((p, i) => h('button', { type: 'button', class: 'middle', tabindex: '-1', title: 'Drag to add a corner', 'aria-hidden': 'true', onpointerdown: e => { if (e.button) return; e.preventDefault(); let added = false; drag(e, e.currentTarget, s => { if (!added) { points.splice(i + 1, 0, s); added = true; } else points[i + 1] = s; }, () => { if (added) grips(); }); } }));
    layer.append(...mids, ...dots);
  };
  const put = (i, s, far) => { if (tool === 'poly') points[i] = s; else { const west = i === 0 || i === 3, south = i < 2; points = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([e, n]) => [(e === (west ? 0 : 1)) ? s[0] : far[0], (n === (south ? 0 : 1)) ? s[1] : far[1]]); } };

  // Hooks of the globe's control, while a region is being drawn. A finished one leaves the globe free to move.
  const hook = {
    down(e) { if (tool !== 'rect' || done) return false; const a = caught(e, true); if (!a) return true; const x = e.clientX, y = e.clientY; points = []; drag(e, surface, s => { points = box4(a, s); }, q => { if (q.type !== 'pointerup' || Math.hypot(q.clientX - x, q.clientY - y) < 6) points = []; else { done = true; earth.tool = null; grips(); } }); return true; },
    click(lat, lon) { if (tool !== 'poly' || points.length >= MOST) return; points.push(hover && Math.abs(hover[0] - lon) < .01 && Math.abs(hover[1] - lat) < .01 ? [...hover] : [lon, lat]); grips(); tell(); },
    double() { if (tool === 'poly' && points.length > 3) { points.pop(); S.finish(); } }, // the second click of the pair has added a corner on top of the first
  };
  surface.addEventListener('pointermove', e => { if (tool === 'poly' && !done) hover = caught(e); }, true);

  const S = {
    snap: true, get tool() { return tool; }, get done() { return done; }, get moving() { return moving; }, get points() { return points; }, onChange: f => { listeners.add(f); },
    start(t) { tool = t; points = []; done = false; hover = null; earth.tool = hook; surface.focus({ preventScroll: true }); grips(); tell(); },
    cancel() { tool = ''; points = []; done = false; hover = null; earth.tool = null; grips(); tell(); },
    undo() { if (!done && points.length) { points.pop(); grips(); tell(); } },
    finish() { if (tool !== 'poly' || done || points.length < 3) return; done = true; earth.tool = null; hover = null; grips(); tell(); },
    use(outline, kind = 'rect') { tool = kind; points = outline.map(p => [...p]); done = true; earth.tool = null; grips(); tell(); },
    // Everything that is known about the shape as it is now; null when there is none yet
    facts() {
      const p = points; if (p.length < (tool === 'poly' ? 3 : 4)) return null; const lons = p.map(q => q[0]), lats = p.map(q => q[1]), w = Math.min(...lons), e = Math.max(...lons), s = Math.min(...lats), n = Math.max(...lats), mid = (s + n) / 2;
      return { corners: p, width: length([w, mid], [e, mid]), height: length([w, s], [w, n]), area: area(p), square: squareOf(p), crossed: crosses(p) };
    },
    draw() {
      const r = rect(); shape.style.display = layer.style.display = tool ? '' : 'none'; if (!tool) return; const at = p => earth.labels.where(p[1] * DEG, p[0] * DEG, r.w, r.h);
      // Long sides follow the ground in eight steps
      const path = (l, closed) => { let d = '', pen = false; const n = l.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const a = l[i], b = l[(i + 1) % n]; for (let k = 0; k <= 8; k++) { const q = at([a[0] + (b[0] - a[0]) * k / 8, a[1] + (b[1] - a[1]) * k / 8]); if (!q) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`; pen = true; } } return d; };
      const open = tool === 'poly' && !done, l = open && hover && points.length ? [...points, hover] : points; parts.line.setAttribute('d', l.length > 1 ? path(l, !open) : ''); parts.fill.setAttribute('d', l.length > 2 ? path(l, true) : '');
      const q = !open && points.length > 2 ? squareOf(points) : null; parts.square.setAttribute('d', q && q.half <= SIDE.land ? path(q.corners, true) : '');
      // what stands already, so that a new section can be drawn beside it or over a gap
      parts.built.setAttribute('d', earth.control.state.range < 1.5e5 ? earth.regions.filter(r => Math.abs(r.lat - earth.control.state.lat / DEG) < 1).flatMap(shapesOf).map(p => path(p, true)).join('') : '');
      const put = (e, p) => { const v = at(p); e.style.visibility = v ? 'visible' : 'hidden'; if (v) e.style.transform = `translate(${v[0].toFixed(1)}px,${v[1].toFixed(1)}px)`; }; dots.forEach((d, i) => points[i] && put(d, points[i])); mids.forEach((d, i) => { const a = points[i], b = points[(i + 1) % points.length]; if (a && b) put(d, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); });
    },
  };
  // Esc goes back one step: first out of the drawing, then the finished region
  addEventListener('keydown', e => {
    if (!tool || earth.mode !== 'earth' || e.defaultPrevented || /^(SELECT|TEXTAREA)$/.test(e.target.tagName) || (e.target.tagName === 'INPUT' && e.target.type === 'text') || e.target.type === 'search' || document.querySelector('.menu:popover-open,.check,dialog[open]')) return;
    if (e.key === 'Escape') { e.preventDefault(); S.cancel(); } else if (e.key === 'Enter' && tool === 'poly' && !done && e.target.tagName !== 'BUTTON') { e.preventDefault(); S.finish(); } else if (e.key === 'Backspace' && tool === 'poly' && !done) { e.preventDefault(); S.undo(); }
  });
  return S;
}
