// Roofs of buildings that are more than one plain shape: wings of different heights, setbacks, mansards, courts and light wells that the map does not show.
// First the laser surface inside the outline is divided into faces: pieces that are flat or slope evenly. Then the outline is cut along straight lines where one face ends and another begins,
// each time along the line that explains the most, until the pieces fit. Every piece gets one plain face as its roof; a piece where the laser saw the ground is open sky.
import { inside, signedArea } from './region.mjs';

const CAP = 2.5, size = p => Math.abs(signedArea(p)), round = v => Math.round(v * 1e4) / 1e4, mid = a => { const s = Float64Array.from(a).sort(); return s[s.length >> 1]; };

// Cuts an outline along the line through a in the direction u, also where the line crosses it many times. Answers outlines
export function slice(p, a, u) {
  const n = p.length, f = p.map(q => { const d = (q[0] - a[0]) * u[1] - (q[1] - a[1]) * u[0]; return Math.abs(d) < 1e-4 ? 1e-4 : d; }), V = [], X = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; V.push({ q: p[i], s: f[i] > 0 }); if (f[i] * f[j] < 0) { const t = f[i] / (f[i] - f[j]), q = [p[i][0] + (p[j][0] - p[i][0]) * t, p[i][1] + (p[j][1] - p[i][1]) * t], x = { q, x: (q[0] - a[0]) * u[0] + (q[1] - a[1]) * u[1], at: V.length }; V.push(x); X.push(x); } }
  if (X.length < 2 || X.length % 2) return null; X.sort((b, c) => b.x - c.x); for (let i = 0; i < X.length; i += 2) { X[i].to = X[i + 1]; X[i + 1].to = X[i]; }
  const out = [], used = new Set(); for (let s = 0; s < V.length; s++) { if (V[s].to || used.has(s)) continue; const loop = []; let i = s; for (let go = 0; go < 4 * V.length; go++) { const v = V[i]; if (v.to) { loop.push(v.q, v.to.q); i = (v.to.at + 1) % V.length; } else { if (used.has(i)) break; used.add(i); loop.push(v.q); i = (i + 1) % V.length; } if (i === s) break; } const clean = loop.filter((q, k) => { const r = loop[(k + 1) % loop.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > .02; }); if (clean.length > 2) out.push(clean); }
  return out;
}

// The best even face through some cells, [gx, gy, z]: z = z + gx (x - cx) + gy (y - cy). Points far off are left out step by step
function plane(list, X, Y, Z) {
  let n = list.length, cx = 0, cy = 0; for (const c of list) { cx += X[c]; cy += Y[c]; } cx /= n; cy /= n; const z0 = mid(list.length > 600 ? list.filter((_, i) => i % Math.ceil(list.length / 600) === 0).map(c => Z[c]) : list.map(c => Z[c])); let g = [0, 0, z0], cut = 1.2;
  for (let it = 0; it < 4; it++) { let m = 0, sx = 0, sy = 0, sz = 0, xx = 0, xy = 0, yy = 0, xz = 0, yz = 0; for (const c of list) { const x = X[c] - cx, y = Y[c] - cy, z = Z[c]; if (Math.abs(z - g[2] - g[0] * x - g[1] * y) > cut) continue; m++; sx += x; sy += y; sz += z; xx += x * x; xy += x * y; yy += y * y; xz += x * z; yz += y * z; } if (m < 6 || m < n * .3) break;
    xx -= sx * sx / m; xy -= sx * sy / m; yy -= sy * sy / m; xz -= sx * sz / m; yz -= sy * sz / m; const D = xx * yy - xy * xy; if (D < 1e-6 * (xx + yy) ** 2) break; const a = (xz * yy - yz * xy) / D, b = (yz * xx - xz * xy) / D; g = [a, b, (sz - a * sx - b * sy) / m]; cut = Math.max(.35, cut * .6); }
  const steep = Math.hypot(g[0], g[1]); return { cx, cy, g: steep < .07 || steep > 3.2 ? [0, 0, z0] : g };
}
const lie = (f, x, y) => f.g[2] + f.g[0] * (x - f.cx) + f.g[1] * (y - f.cy);

// Divides the cells of one building into even faces. Answers the number of the face for each cell, and the faces
function faces(cells, X, Y, Z, next, A) {
  const n = cells, of = new Int32Array(n).fill(-1), rough = new Float32Array(n), list = []; for (let c = 0; c < n; c++) { let m = 0, k = 0; for (const q of next(c)) { m += Math.abs(Z[q] - Z[c]); k++; } rough[c] = k ? m / k : 9; }
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => rough[a] - rough[b]);
  for (const s of order) { if (of[s] >= 0 || rough[s] > 1) continue; const id = list.length, own = [s]; of[s] = id; let f = { cx: X[s], cy: Y[s], g: [0, 0, Z[s]] }, due = 8;
    for (let k = 0; k < own.length; k++) { for (const q of next(own[k])) if (of[q] < 0 && Math.abs(Z[q] - lie(f, X[q], Y[q])) < (own.length < 12 ? .55 : .4) && Math.abs(Z[q] - Z[own[k]]) < 1.3) { of[q] = id; own.push(q); } if (own.length >= due) { f = plane(own, X, Y, Z); due = own.length * 1.7 | 0; } }
    if (own.length * A < 4) { for (const c of own) of[c] = -2; continue; } list.push({ ...plane(own, X, Y, Z), n: own.length }); for (const c of own) of[c] = list.length - 1; }
  // what belongs to no face goes to the face beside it that lies closest
  for (let again = true, turn = 0; again && turn < 60; turn++) { again = false; for (let c = 0; c < n; c++) { if (of[c] >= 0) continue; let best = 1e9, o = -1; for (const q of next(c)) if (of[q] >= 0) { const d = Math.abs(Z[c] - lie(list[of[q]], X[c], Y[c])); if (d < best) { best = d; o = of[q]; } } if (o >= 0) { of[c] = o; again = true; } } } return { of, list };
}

// outline; at(x, y): [surface, ground] or null; C: side of a cell. Answers pieces { p, roof, open } or null when one shape is enough
export function cutRoof(outline, at, C, { fine = C, least = .3 } = {}) {
  const xs = outline.map(q => q[0]), ys = outline.map(q => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), W = Math.max(...xs) - x0, H = Math.max(...ys) - y0, area = size(outline), step = Math.max(C, Math.sqrt(area / 9000)), nx = Math.ceil(W / step), ny = Math.ceil(H / step), index = new Int32Array(nx * ny).fill(-1), X = [], Y = [], Z = [], B = [], spot = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + .5) * step, y = y0 + (j + .5) * step; if (!inside(x, y, outline)) continue; const v = at(x, y); if (!v) continue; index[j * nx + i] = X.length; spot.push(j * nx + i); X.push(x); Y.push(y); Z.push(v[0]); B.push(v[1]); }
  const n = X.length, A = step * step; if (n < 30) return null; const next = c => { const s = spot[c], i = s % nx, o = []; if (i > 0 && index[s - 1] >= 0) o.push(index[s - 1]); if (i < nx - 1 && index[s + 1] >= 0) o.push(index[s + 1]); if (s >= nx && index[s - nx] >= 0) o.push(index[s - nx]); if (s + nx < index.length && index[s + nx] >= 0) o.push(index[s + nx]); return o; };
  { const raw = Float64Array.from(Z); for (let c = 0; c < n; c++) { const l = [raw[c], ...next(c).map(q => raw[q])]; Z[c] = mid(l); } } // single odd points go
  const { of, list } = faces(n, X, Y, Z, next, A); if (!list.length) return null;
  const miss = (cells, f) => { let s = 0; for (const c of cells) s += Math.min(CAP, Math.abs(Z[c] - lie(f, X[c], Y[c]))); return s; };
  const best = cells => { const n = new Map(); for (const c of cells) if (of[c] >= 0) n.set(of[c], (n.get(of[c]) || 0) + 1); let b = null; const few = cells.length > 900 ? cells.filter((_, i) => i % Math.ceil(cells.length / 600) === 0) : cells, k = cells.length / few.length; for (const [id] of [...n].sort((p, q) => q[1] - p[1]).slice(0, 4)) { const e = miss(few, list[id]) * k; if (!b || e < b.e) b = { e, f: list[id] }; } return b || { e: cells.length * CAP, f: list[0] }; };
  const all = Array.from({ length: n }, (_, i) => i), whole = best(all); if (whole.e / n < least) return null;
  // the directions of the walls, longest first
  const turn = []; outline.forEach((q, i) => { const r = outline[(i + 1) % outline.length], l = Math.hypot(r[0] - q[0], r[1] - q[1]), a = ((Math.atan2(r[1] - q[1], r[0] - q[0]) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2); const t = turn.find(t => Math.min(Math.abs(t.a - a), Math.PI / 2 - Math.abs(t.a - a)) < .06); if (t) t.l += l; else turn.push({ a, l }); }); turn.sort((p, q) => q.l - p.l);
  const ways = turn.slice(0, 4).flatMap(t => [t.a, t.a + Math.PI / 2]).map(a => [Math.cos(a), Math.sin(a)]), most = Math.min(90, 8 + area / 45 | 0), WIDE = Math.max(1.4, fine * 1.4), LEAST = Math.max(5, fine * fine * 8);
  const narrow = p => { let w = 1e9; for (const d of ways) { let lo = 1e9, hi = -1e9; for (const q of p) { const v = q[1] * d[0] - q[0] * d[1]; lo = Math.min(lo, v); hi = Math.max(hi, v); } w = Math.min(w, hi - lo); } return w < WIDE; };
  const open = [{ p: outline, cells: all, ...whole }], done = [];
  while (open.length && open.length + done.length < most) {
    let k = 0; open.forEach((o, i) => { if (o.e > open[k].e) k = i; }); const o = open.splice(k, 1)[0]; if (o.e * A < 3 || o.cells.length * A < 2 * LEAST) { done.push(o); continue; }
    const own = new Set(o.cells), edge = []; for (const c of o.cells) for (const q of next(c)) if (q > c && of[q] !== of[c] && own.has(q)) { const d = Math.min(CAP, Math.abs(Z[q] - Z[c]) + .15); edge.push([(X[c] + X[q]) / 2, (Y[c] + Y[q]) / 2, d]); }
    const tries = []; for (const d of ways) { const bins = new Map(); for (const [x, y, w] of edge) { const b = Math.round((y * d[0] - x * d[1]) / (step / 2)); bins.set(b, (bins.get(b) || 0) + w); } const near = b => (bins.get(b) || 0) + .7 * ((bins.get(b - 1) || 0) + (bins.get(b + 1) || 0)), tops = [...bins.keys()].map(b => [near(b), b]).sort((p, q) => q[0] - p[0]), took = []; for (const [w, b] of tops) { if (took.length > 8) break; if (took.some(t => Math.abs(t - b) < 3)) continue; took.push(b); const t = b * step / 2; const key = ways.indexOf(d) + ':' + b; if (!o.stuck?.has(key)) tries.push([w, [-d[1] * t, d[0] * t], d, key]); } }
    let win = null; for (const [, a, d, key] of tries.sort((p, q) => q[0] - p[0]).slice(0, 24)) { const L = [], R = []; for (const c of o.cells) ((X[c] - a[0]) * d[1] - (Y[c] - a[1]) * d[0] > 0 ? L : R).push(c); if (L.length * A < LEAST || R.length * A < LEAST) continue; const p = best(L), q = best(R), e = p.e + q.e; if (!win || e < win.e) win = { e, a, d, key }; }
    if (!win || (o.e - win.e) * A < 3 || win.e > o.e * .97) { done.push(o); continue; }
    // A cut may leave slivers, for example behind a pilaster. They get no roof of their own but go along with the piece beside them
    const parts = slice(o.p, win.a, win.d), whole = parts && parts.filter(p => size(p) >= LEAST * .6 && !narrow(p)); if (!parts || parts.length < 2 || whole.length < 2 || parts.length - whole.length > 6) { o.stuck = (o.stuck || new Set()).add(win.key); if (o.stuck.size > 5) done.push(o); else open.push(o); continue; }
    for (const p of parts) { const cells = o.cells.filter(c => inside(X[c], Y[c], p)); if (!whole.includes(p) || !cells.length) done.push({ p, cells: cells.length ? cells : o.cells.slice(0, 1), e: 0, f: null }); else open.push({ p, cells, ...best(cells) }); }
  }
  const last = [...done, ...open]; { // each sliver takes the roof of the piece it touches longest
    const touch = (p, q) => { let l = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .02) return; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; q.forEach((c, j) => { const d = q[(j + 1) % q.length], away = r => Math.abs((r[0] - a[0]) * u[1] - (r[1] - a[1]) * u[0]); if (away(c) > .05 || away(d) > .05) return; const s = (c[0] - a[0]) * u[0] + (c[1] - a[1]) * u[1], t = (d[0] - a[0]) * u[0] + (d[1] - a[1]) * u[1]; l += Math.max(0, Math.min(L, Math.max(s, t)) - Math.max(0, Math.min(s, t))); }); }); return l; };
    for (let turn = 0; turn < 3; turn++) for (const o of last) if (!o.f) { let m = .1, w = null; for (const q of last) if (q.f && !q.of) { const l = touch(o.p, q.p); if (l > m) { m = l; w = q; } } if (w) { o.of = w; o.f = w.f; } } for (const o of last) if (!o.f) { o.f = whole.f; o.of = { cells: o.cells }; }
  }
  const made = new Map(), shape = o => { let f = plane(o.cells, X, Y, Z); if (miss(o.cells, f) > o.e) f = o.f; const floor = mid(o.cells.map(c => B[c])), high = mid(o.cells.map(c => Z[c])) - floor, zs = o.p.map(q => lie(f, ...q)), top = Math.max(...o.cells.map(c => Z[c])) + .6, e = miss(o.cells, f) / o.cells.length, flat = !f.g[0] && !f.g[1] || Math.max(...zs) > top + 1 || Math.min(...zs) < floor + 1.5;
    return { p: o.p, open: high < 1.9, e, roof: flat ? { k: 'flat', z: round(mid(o.cells.map(c => Z[c]))), e: round(e) } : { k: 'plane', gx: round(f.g[0]), gy: round(f.g[1]), z: round(f.g[2] - f.g[0] * f.cx - f.g[1] * f.cy), r: round(Math.max(...zs)), e: round(e) } }; }, pieces = last.map(o => { if (!o.of || !o.of.p) return shape(o); if (!made.has(o.of)) made.set(o.of, shape(o.of)); const m = made.get(o.of), r = m.roof; return { p: o.p, open: m.open, e: m.e, roof: r.k === 'plane' ? { ...r, r: round(Math.max(...o.p.map(q => r.z + r.gx * q[0] + r.gy * q[1]))) } : r }; });
  const after = pieces.reduce((s, p) => s + p.e * size(p.p), 0) / area; return pieces.length > 1 && after < whole.e / n * .85 ? pieces : null;
}

// Gives every building of a scan whose plain roof does not fit its faces. at, C as above; fine: the side of a cell the scan was really measured with
export function faceRoofs(houses, { at, C, fine = C }) {
  const out = [], count = { cut: 0, pieces: 0, open: 0, area: 0, sloping: 0 }, gone = new Set(), centre = p => [0, 1].map(i => p.reduce((s, q) => s + q[i], 0) / p.length), high = houses.filter(h => h.low > 1 && !h.step), under = h => h.part && high.some(q => q.of === h.of && inside(...centre(q.p), h.p)), top = o => o.roof.k === 'flat' ? () => o.roof.z : (x, y) => o.roof.z + o.roof.gx * x + o.roof.gy * y;
  for (const h of houses) {
    // Parts of the map stand where the map puts them, but how high they are is often only worked out from a number of floors: what was measured is better. A part below another one is not seen from above
    if (h.step || h.low || /^(slope|rings)$/.test(h.roof.k) || (h.part ? under(h) : h.how || !(h.roof.e > .3))) { out.push(h); continue; } const list = cutRoof(h.p, at, C, { fine }); if (!list || list.every(o => o.open)) { out.push(h); continue; }
    gone.add(h.id); count.cut++; const n = h.p.length, up = list.filter(o => !o.open), all = round(up.reduce((s, o) => s + size(o.p), 0)), eaves = mid(up.flatMap(o => { const m = [0, 1].map(i => o.p.reduce((s, q) => s + q[i], 0) / o.p.length); return Array(Math.max(1, Math.round(size(o.p) / 15))).fill(top(o)(...m) - h.g); }));
    for (const o of list) if (o.open) { count.open++; count.area += size(o.p); }
    const from = out.length; up.forEach((o, k) => { const roof = top(o), walls = o.p.map((a, i) => { const b = o.p[(i + 1) % o.p.length], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; for (let j = 0; j < n; j++) { const c = h.p[j], d = h.p[(j + 1) % n], l = Math.hypot(d[0] - c[0], d[1] - c[1]) || 1, u = [(d[0] - c[0]) / l, (d[1] - c[1]) / l], t = (x - c[0]) * u[0] + (y - c[1]) * u[1]; if (t > -.05 && t < l + .05 && Math.abs((x - c[0]) * u[1] - (y - c[1]) * u[0]) < .06) return h.walls[j]; }
        const ox = x + (b[1] - a[1]) / L * .5, oy = y - (b[0] - a[0]) / L * .5, q = list.find(r => r !== o && inside(ox, oy, r.p)); if (!q) return 0; return L > 1.2 && (q.open || roof(x, y) - top(q)(x, y) > 2.6) ? 1 : 0; });
      count.pieces++; if (o.roof.k !== 'flat') count.sloping++; out.push({ ...h, id: k ? (h.id + k * 7919) % 2147483647 : h.id, p: o.p.map(q => q.map(v => +v.toFixed(2))), walls, roof: o.roof, wing: 1, of: h.of ?? h.id, part: undefined, how: undefined, all, eaves: round(eaves) }); });
    let door = null, long = 0; for (const q of out.slice(from)) q.walls.forEach((t, i) => { const a = q.p[i], b = q.p[(i + 1) % q.p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) * (t === 2 ? 3 : t ? 1 : 0); if (l > long) { long = l; door = q; } }); if (door) door.door = 1;
  }
  count.area = Math.round(count.area); return { houses: out.filter(h => !(h.step && gone.has(h.of))), count }; // boxes that an earlier step stacked on a roof to come closer to the laser are no longer needed
}
