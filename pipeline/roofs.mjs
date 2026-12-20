// Roofs of buildings that one plain shape does not fit: wings around a yard, rows of ridges side by side, parts of different heights.
// The outline is cut in two again and again, each time where the laser heights are explained best, and every piece gets a flat roof, a ridge (gable) or a ridge with sloping ends (hip).
// What comes out is as good as the scan: with one height per square metre (England), dormers, chimneys and the break in a mansard roof stay invisible.
import { inside, signedArea } from './region.mjs';

const MOST = 1.5, SIDE = 4.2, ROOM = 30, round = v => +v.toFixed(3), size = p => Math.abs(signedArea(p)), mid = a => { const s = [...a].sort((p, q) => p - q); return s[s.length >> 1]; };

// Cuts an outline along the line through a in the direction u. Answers the simple shapes on both sides, or null when the line crosses it more than twice
export function cutOutline(p, a, u) {
  const f = q => (q[0] - a[0]) * u[1] - (q[1] - a[1]) * u[0], v = p.map(q => { const d = f(q); return Math.abs(d) < .02 ? 0 : d; }), L = [], R = []; let cross = 0;
  for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length, x = v[i], y = v[j]; if (x >= 0) L.push(p[i]); if (x <= 0) R.push(p[i]); if (x * y < 0) { const t = x / (x - y), q = [p[i][0] + (p[j][0] - p[i][0]) * t, p[i][1] + (p[j][1] - p[i][1]) * t]; L.push(q); R.push(q); cross++; } else if (x === 0) { const h = v[(i + p.length - 1) % p.length]; if (h * y < 0) cross++; else if (h * y > 0) cross += 2; else if (y === 0) { let k = j; while (v[k] === 0 && k !== i) k = (k + 1) % p.length; let b = i; while (v[b] === 0) { b = (b + p.length - 1) % p.length; if (b === i) break; } if (v[b] * v[k] < 0) cross++; } } }
  return cross === 2 && L.length > 2 && R.length > 2 ? [L, R] : null;
}

// The best plain roof for some heights: [x, y, z]. quick: fewer tries, to compare cuts
export function fitRoof(all, angle, quick = false) {
  const most = quick ? 260 : 3000, k = Math.ceil(all.length / most), pts = k > 1 ? all.filter((_, i) => i % k === 0) : all, n = pts.length, z = pts.map(p => p[2]), flat = mid(z), miss = f => { let s = 0; for (const p of pts) s += Math.min(MOST, Math.abs(p[2] - f(p))); return s / n; };
  let best = { k: 'flat', z: flat, e: miss(() => flat) }; const fe = best.e; if (n < 14 || fe < .22) return best;
  for (const a of [angle, angle + Math.PI / 2]) {
    const nx = -Math.sin(a), ny = Math.cos(a), v = pts.map(p => p[0] * nx + p[1] * ny), lo = Math.min(...v), hi = Math.max(...v), w = hi - lo; if (w < 3.5 || w > 24) continue; let mine = null;
    for (const t of quick ? [.4, .5, .6] : [.35, .4, .45, .5, .55, .6, .65]) {
      const v0 = lo + w * t; let on = null, r = 0, s = 0;
      for (let it = 0; it < (quick ? 2 : 3); it++) { let m = 0, Sx = 0, Sy = 0, Sxx = 0, Sxy = 0; for (let i = 0; i < n; i++) { if (on && !on[i]) continue; const X = Math.abs(v[i] - v0), Y = z[i]; m++; Sx += X; Sy += Y; Sxx += X * X; Sxy += X * Y; } if (m < 12) break; s = -(m * Sxy - Sx * Sy) / (m * Sxx - Sx * Sx || 1); r = (Sy + s * Sx) / m; const g = z.map((q, i) => Math.abs(q - r + s * Math.abs(v[i] - v0))), cut = Math.max(.5, mid(g) * 2.5); on = g.map(q => q < cut); }
      if (s < .25 || s > 1.9) continue; const e = miss(p => r - s * Math.abs(p[0] * nx + p[1] * ny - v0)); if (!mine || e < mine.e) mine = { k: 'gable', r, s, v0, nx, ny, e };
    }
    if (!mine) continue; if (mine.e < best.e && mine.e < fe * .8) best = mine;
    if (!quick) { // sloping ends
      const u = pts.map(p => p[0] * ny - p[1] * nx), a0 = Math.min(...u), a1 = Math.max(...u), l = a1 - a0, u0 = (a0 + a1) / 2; if (l < w * .8) continue;
      for (const su of [.8, 1, 1.3]) for (const back of [.35, .5, .65]) { const hl = Math.max(0, l / 2 - w * back), f = p => mine.r - Math.max(mine.s * Math.abs(p[0] * nx + p[1] * ny - mine.v0), mine.s * su * (Math.abs(p[0] * ny - p[1] * nx - u0) - hl)), e = miss(f); if (e < best.e * .9 && e < fe * .8) best = { ...mine, k: 'hip', u0, hl, su: mine.s * su, e }; }
    }
  }
  return best;
}

const longest = p => { let l = 0, a = 0; p.forEach((q, i) => { const r = p[(i + 1) % p.length], d = Math.hypot(r[0] - q[0], r[1] - q[1]); if (d > l) { l = d; a = Math.atan2(r[1] - q[1], r[0] - q[0]); } }); return a; };
const thin = (p, a) => { const u = p.map(q => q[0] * Math.cos(a) + q[1] * Math.sin(a)), v = p.map(q => q[1] * Math.cos(a) - q[0] * Math.sin(a)); return Math.min(Math.max(...u) - Math.min(...u), Math.max(...v) - Math.min(...v)) < SIDE; };

// outline, heights inside it as [x, y, z], area of one height. Answers pieces { p, roof }, or null when one shape is as good
export function piecesOf(outline, points, A, most = 9) {
  const angle = longest(outline), first = fitRoof(points, angle); if (first.e < .3 || points.length * A < 60) return null;
  const done = [], open = [{ p: outline, pts: points, roof: first }], gain = []; const total = first.e * points.length;
  while (open.length && done.length + open.length < most) {
    open.sort((a, b) => b.roof.e * b.pts.length - a.roof.e * a.pts.length); const o = open.shift(); if (o.roof.e < .3 || o.pts.length * A < 2 * ROOM) { done.push(o); continue; }
    const lines = []; o.p.forEach((q, i) => { const n = o.p.length, b = o.p[(i + n - 1) % n], c = o.p[(i + 1) % n]; if ((q[0] - b[0]) * (c[1] - q[1]) - (q[1] - b[1]) * (c[0] - q[0]) > -.3) return; for (const e of [b, c]) { const l = Math.hypot(e[0] - q[0], e[1] - q[1]); if (l > 1.5) lines.push([q, [(e[0] - q[0]) / l, (e[1] - q[1]) / l]]); } }); // corners that point inwards
    for (const a of [angle, angle + Math.PI / 2]) { const d = [Math.cos(a), Math.sin(a)], m = [-d[1], d[0]], v = o.p.map(q => q[0] * m[0] + q[1] * m[1]), lo = Math.min(...v), w = Math.max(...v) - lo, n = Math.min(11, Math.floor(w / 3)); for (let i = 1; i < n; i++) { const t = lo + w * i / n; if (t - lo > SIDE && lo + w - t > SIDE) lines.push([[m[0] * t, m[1] * t], d]); } }
    const base = fitRoof(o.pts, angle, true).e * o.pts.length; let best = null;
    for (const [q, d] of lines) { const two = cutOutline(o.p, q, d); if (!two || two.some(t => size(t) < ROOM || thin(t, angle))) continue; const side = p => (p[0] - q[0]) * d[1] - (p[1] - q[1]) * d[0] > 0, a = o.pts.filter(side), b = o.pts.filter(p => !side(p)); if (a.length < 12 || b.length < 12) continue; const e = fitRoof(a, angle, true).e * a.length + fitRoof(b, angle, true).e * b.length; if (!best || e < best.e) best = { e, two, a, b }; }
    const few = best && best.e < base * .78 && (base - best.e) * A > 9; if (!few) { done.push(o); continue; }
    for (const [p, pts] of [[best.two[0], best.a], [best.two[1], best.b]]) open.push({ p, pts, roof: fitRoof(pts, angle) });
  }
  const list = [...done, ...open]; if (list.length < 2) return null; const e = list.reduce((s, o) => s + o.roof.e * o.pts.length, 0); return e < total * .75 ? list.map(o => ({ p: o.p, roof: o.roof })) : null;
}

// Gives the buildings of a scan better roofs. at(x, y): [height of the surface, height of the ground]. C: side of a cell
export function betterRoofs(houses, { at, C, angleOf = longest }) {
  const out = [], count = { cut: 0, pieces: 0, pitched: 0 }, off = [0, 0, 0];
  for (const h of houses) {
    if (h.part || h.step || h.low || h.steps || !(h.roof.e > .3) || houses.some(q => q.step && q.of === h.id)) { out.push(h); continue; }
    const xs = h.p.map(q => q[0]), ys = h.p.map(q => q[1]), step = Math.max(C, Math.sqrt(size(h.p) / 6000)), pts = []; for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) if (inside(x, y, h.p)) { const v = at(x, y); if (v && v[0] - v[1] > 1.5) pts.push([x, y, v[0]]); }
    if (pts.length < 30) { out.push(h); continue; } const tidy = r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'number' ? round(v) : v])), list = piecesOf(h.p, pts, step * step);
    if (!list) { const one = fitRoof(pts, longest(h.p)); if (one.k !== 'flat' && one.e < h.roof.e * .85) { h.roof = tidy(one); count.pitched++; } out.push(h); continue; }
    count.cut++; const n = h.p.length; list.forEach((o, k) => {
      const walls = o.p.map((a, i) => { const b = o.p[(i + 1) % o.p.length], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; for (let j = 0; j < n; j++) { const c = h.p[j], d = h.p[(j + 1) % n], l = Math.hypot(d[0] - c[0], d[1] - c[1]) || 1, u = [(d[0] - c[0]) / l, (d[1] - c[1]) / l], t = (x - c[0]) * u[0] + (y - c[1]) * u[1]; if (t > -.05 && t < l + .05 && Math.abs((x - c[0]) * u[1] - (y - c[1]) * u[0]) < .06) return h.walls[j]; } return 0; });
      count.pieces++; if (o.roof.k !== 'flat') count.pitched++; out.push({ ...h, id: k ? (h.id + k * 7919) % 2147483647 : h.id, p: o.p.map(q => q.map(v => +v.toFixed(2))), walls, roof: tidy(o.roof), wing: 1, of: h.id });
    });
  }
  return { houses: out, count };
}

// Buildings that the scan sees and the map does not have. mass[cell]: 1 where something like a building stands that no outline covers. at(c): centre of a cell, z[c]: height of the surface there.
// Each becomes a plain rectangle, or an outline of rectangles where it has wings. Strips beside known houses are only outlines that do not fit exactly, and are left alone.
export function unmappedBuildings({ mass, N, C, at, z, least = 35, uneven = 2.2 }) {
  const seen = new Uint8Array(mass.length), core = new Uint8Array(mass.length), k = Math.max(1, Math.round(1.5 / C)), out = [];
  for (let j = k; j < N - k; j++) for (let i = k; i < N - k; i++) { const c = j * N + i; if (!mass[c]) continue; let n = 0, all = 0; for (let b = -k; b <= k; b++) for (let a = -k; a <= k; a++) { all++; n += mass[c + b * N + a]; } if (n > all * .92) core[c] = 1; }
  for (let s = 0; s < core.length; s++) { if (!core[s] || seen[s]) continue; const part = [s]; seen[s] = 1; for (let q = 0; q < part.length; q++) { const c = part[q], i = c % N; for (const o of [i ? c - 1 : -1, i < N - 1 ? c + 1 : -1, c - N, c + N]) if (o >= 0 && o < core.length && core[o] && !seen[o]) { seen[o] = 1; part.push(o); } }
    if (part.length * C * C < least) continue; const p = part.map(at); let best = null;
    for (let d = 0; d < 90; d += 2) { const a = d * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [x, y] of p) { const u = x * ca + y * sa, v = y * ca - x * sa; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } const A = (u1 - u0) * (v1 - v0); if (!best || A < best.A) best = { A, ca, sa, u0, u1, v0, v1 }; }
    const { ca, sa } = best, e = k * C * .8, [u0, u1, v0, v1] = [best.u0 - e, best.u1 + e, best.v0 - e, best.v1 + e], l = Math.max(u1 - u0, v1 - v0), w = Math.min(u1 - u0, v1 - v0), fill = part.length * C * C / (best.A || 1); if (w < 4 || fill < .6 || l > 90) continue;
    const r = mid(part.map(c => z[c])), rough = part.reduce((t, c) => t + Math.min(3, Math.abs(z[c] - r)), 0) / part.length; if (rough > uneven) continue; // a roof is even, a tree is not
    out.push({ p: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => [+(u * ca - v * sa).toFixed(2), +(u * sa + v * ca).toFixed(2)]), top: r, cells: part });
  }
  return out;
}
