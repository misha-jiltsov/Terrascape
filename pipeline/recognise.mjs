// Turns laser points, a photo and a map into ground, buildings, separate trees and parked cars. The same method as the first place, for any square of ground.
import { stepsOf } from './parts.mjs';
import { signedArea, inside } from './region.mjs';
import { unmappedBuildings } from './roofs.mjs';

const median = a => { const s = [...a].sort((p, q) => p - q); return s[s.length >> 1] || 0; };
const WATER = 9, BAD = new Set([7, 18, 13, 14, 15, 16]), GROUND = new Set([2, 10, 20]), LOOSE = new Set([0, 1, 3, 4, 5, 12]); // labels of the LAS standard. 13 to 16 are power lines and masts

// Collects points into cells of C metres. Points are not kept, except what the crown heights need.
export function createGrid(HALF, C) {
  const N = Math.round(2 * HALF / C), NN = N * N, F = () => new Float32Array(NN), gs = F(), gn = F(), top = F().fill(-1e9), low = F().fill(1e9), n = F(), sz = F(), s2 = F(), mr = F(), b6 = F(), water = F(), kept = []; let chunk = null, used = 0, total = 0, odd = 0; const labels = {};
  return {
    HALF, C, N, NN, gs, gn, top, low, n, sz, s2, mr, b6, water, labels, get total() { return total; }, kept: () => { if (chunk) { kept.push([chunk[0].subarray(0, used), chunk[1].subarray(0, used)]); chunk = null; } return kept; },
    add(x, y, z, k, r, rs) {
      const i = (x + HALF) / C | 0, j = (y + HALF) / C | 0; if (x < -HALF || y < -HALF || i >= N || j >= N) return; total++; labels[k] = (labels[k] || 0) + 1; if (BAD.has(k)) return; const c = j * N + i;
      if (GROUND.has(k)) { gs[c] += z; gn[c]++; } if (k === 6) b6[c]++; if (k === WATER) water[c]++; if (r === 1 && z > top[c]) top[c] = z; if (z < low[c]) low[c] = z; n[c]++; sz[c] += z; s2[c] += z * z; if (rs > 1) mr[c]++;
      if (LOOSE.has(k) && (odd ^= 1)) { if (!chunk || used === chunk[0].length) { if (chunk) kept.push(chunk); chunk = [new Float32Array(1 << 20), new Int32Array(1 << 20)]; used = 0; } chunk[0][used] = z; chunk[1][used++] = c; }
    },
  };
}

// grid: from createGrid. photo: decoded picture of the square. map: { buildings, roads, parks, trees }. say(text), step(0 to 1)
export function recognise({ grid, photo: J, map, want = {}, say = () => {}, step = () => {} }) {
  const { HALF, C, N, NN, gs, gn, top, n, sz, s2, mr, b6, water } = grid, F = () => new Float32Array(NN), at = c => [(c % N + .5) * C - HALF, ((c / N | 0) + .5) * C - HALF], per = m2 => m2 / (C * C), round = v => +v.toFixed(2);
  const cell = (x, y) => { const i = (x + HALF) / C | 0, j = (y + HALF) / C | 0; return i >= 0 && j >= 0 && i < N && j < N ? j * N + i : -1; };
  // Fills empty cells from coarser and coarser averages of their surroundings
  const fill = (v, ok) => { const lv = [[v, ok, N]]; while (lv.at(-1)[2] > 1) { const [a, w, m] = lv.at(-1), h = Math.ceil(m / 2), A = new Float32Array(h * h), W = new Float32Array(h * h); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const q = (j >> 1) * h + (i >> 1); A[q] += a[j * m + i] * w[j * m + i]; W[q] += w[j * m + i]; } for (let q = 0; q < h * h; q++) if (W[q]) { A[q] /= W[q]; W[q] = 1; } lv.push([A, W, h]); } for (let l = lv.length - 2; l >= 0; l--) { const [a, w, m] = lv[l], [A,, h] = lv[l + 1]; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) if (!w[j * m + i]) { const x = Math.min(h - 1, Math.max(0, (i - .5) / 2)), y = Math.min(h - 1, Math.max(0, (j - .5) / 2)), x0 = x | 0, y0 = y | 0, x1 = Math.min(h - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), fx = x - x0, fy = y - y0; a[j * m + i] = (A[y0 * h + x0] * (1 - fx) + A[y0 * h + x1] * fx) * (1 - fy) + (A[y1 * h + x0] * (1 - fx) + A[y1 * h + x1] * fx) * fy; } } return v; };
  const blur = (a, r) => { const t = F(), o = F(); for (let j = 0; j < N; j++) { let s = 0, c = 0; for (let i = -r; i < N; i++) { if (i + r < N) { s += a[j * N + i + r]; c++; } if (i - r - 1 >= 0) { s -= a[j * N + i - r - 1]; c--; } if (i >= 0) t[j * N + i] = s / c; } } for (let i = 0; i < N; i++) { let s = 0, c = 0; for (let j = -r; j < N; j++) { if (j + r < N) { s += t[(j + r) * N + i]; c++; } if (j - r - 1 >= 0) { s -= t[(j - r - 1) * N + i]; c--; } if (j >= 0) o[j * N + i] = s / c; } } return o; };

  // ---------- ground and surface
  const ground = F(), okG = F(), okT = F(); let seen = 0, hits = 0;
  for (let c = 0; c < NN; c++) { if (gn[c]) { ground[c] = gs[c] / gn[c]; okG[c] = 1; seen++; } else if (water[c] && n[c]) { ground[c] = sz[c] / n[c]; okG[c] = 1; } if (top[c] > -1e8) { okT[c] = 1; hits++; } else top[c] = 0; }
  if (seen < NN * .02) throw new Error('Too few points are marked as ground here, so the heights of buildings and trees cannot be worked out. This happens over open water, and with scans that were never labelled.');
  if (hits < NN * .25) throw new Error(`The laser scan is too thin or has too many holes here: only ${Math.round(100 * hits / NN)}% of the ground was hit.`);
  fill(ground, okG); fill(top, okT); const base = ground.reduce((a, b) => Math.min(a, b), 1e9), H = F(), rough = F(), multi = F();
  for (let c = 0; c < NN; c++) { ground[c] -= base; top[c] -= base; H[c] = top[c] - ground[c]; if (n[c]) { const m = sz[c] / n[c]; rough[c] = Math.sqrt(Math.max(0, s2[c] / n[c] - m * m)); multi[c] = mr[c] / n[c]; } }
  const rgb = (x, y) => { const i = Math.min(J.width - 1, Math.max(0, (x + HALF) / (2 * HALF) * J.width | 0)), j = Math.min(J.height - 1, Math.max(0, (HALF - y) / (2 * HALF) * J.height | 0)), q = (j * J.width + i) * 4; return [J.data[q], J.data[q + 1], J.data[q + 2]]; };
  const green = F(), bright = F(); for (let c = 0; c < NN; c++) { const [r, g, b] = rgb(...at(c)); green[c] = (2 * g - r - b) / (r + g + b + 1); bright[c] = (r + g + b) / 765; }
  const plane = F(); for (let j = 2; j < N - 2; j++) for (let i = 2; i < N - 2; i++) { let s = 0, x = 0, y = 0, q = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const z = top[(j + b) * N + i + a]; s += z; x += a * z; y += b * z; q += z * z; } plane[j * N + i] = Math.sqrt(Math.max(0, q / 25 - (s / 25) ** 2 - (x / 50) ** 2 * 2 - (y / 50) ** 2 * 2)); }
  step(.12);

  // ---------- map outlines, moved as a whole by up to 2 m so that they match the scan
  const B = map.buildings.map(b => ({ ...b, p: b.p.map(q => [...q]) })), raster = () => { const m = new Int32Array(NN).fill(-1); B.forEach((b, k) => { const xs = b.p.map(q => q[0]), ys = b.p.map(q => q[1]); for (let j = Math.max(0, (Math.min(...ys) + HALF) / C | 0); j <= Math.min(N - 1, (Math.max(...ys) + HALF) / C | 0); j++) for (let i = Math.max(0, (Math.min(...xs) + HALF) / C | 0); i <= Math.min(N - 1, (Math.max(...xs) + HALF) / C | 0); i++) if (inside((i + .5) * C - HALF, (j + .5) * C - HALF, b.p)) m[j * N + i] = k; }); return m; };
  let lost = 0, foot = raster(), best = [-1, 0, 0]; const reach = Math.round((want.shift || 2) / C); for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) { let s = 0; for (let j = Math.max(0, -dy); j < Math.min(N, N - dy); j++) for (let i = Math.max(0, -dx); i < Math.min(N, N - dx); i++) if (foot[j * N + i] >= 0) { const c = (j + dy) * N + i + dx; s += H[c] > 3 && plane[c] < .35 ? 1 : -1; } if (s > best[0]) best = [s, dx * C, dy * C]; }
  if (best[1] || best[2]) { for (const b of B) b.p = b.p.map(q => [q[0] + best[1], q[1] + best[2]]); foot = raster(); } if (B.length) say(`Map outlines moved by ${best[1]} m, ${best[2]} m to line up with the scan`); step(.2);

  // ---------- a small neural network: is this tall thing a building or a tree? It learns from the mapped outlines, or from the labels of the scan where nobody has mapped buildings.
  const feats = [H, rough, multi, green, bright, plane, blur(rough, 2), blur(multi, 2), blur(green, 2), blur(plane, 2), blur(bright, 2)], D = feats.length, mu = [], sd = [], tall = []; for (let c = 0; c < NN; c++) if (H[c] > 1.8 && !water[c]) tall.push(c);
  let mapped = 0, marked = 0; for (const c of tall) { if (foot[c] >= 0) mapped++; if (b6[c] > .5 * n[c]) marked++; } const byScan = mapped < .03 * tall.length && marked > mapped, isBuilding = c => byScan ? b6[c] > .5 * n[c] : foot[c] >= 0, known = byScan ? marked : mapped;
  for (const f of feats) { let a = 0, b = 0; for (const c of tall) { a += f[c]; b += f[c] * f[c]; } a /= tall.length || 1; mu.push(a); sd.push(Math.sqrt(Math.max(0, b / (tall.length || 1) - a * a)) + 1e-6); }
  const block = 60 / C, held = c => ((c % N / block | 0) * 7 + ((c / N | 0) / block | 0) * 3) % 4 === 0, train = tall.filter(c => !held(c)), test = tall.filter(held), HID = 24, pr = F(); let seed = 11, learned = null; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  if (known > 200 && train.length > 500 && known < tall.length - 200) {
    const W1 = Float64Array.from({ length: HID * (D + 1) }, () => (rnd() - .5) * .6), W2 = Float64Array.from({ length: HID + 1 }, () => (rnd() - .5) * .6), h = new Float64Array(HID), x = new Float64Array(D);
    const fwd = c => { for (let d = 0; d < D; d++) x[d] = (feats[d][c] - mu[d]) / sd[d]; let o = W2[HID]; for (let k = 0; k < HID; k++) { let s = W1[k * (D + 1) + D]; for (let d = 0; d < D; d++) s += W1[k * (D + 1) + d] * x[d]; h[k] = Math.tanh(s); o += W2[k] * h[k]; } return 1 / (1 + Math.exp(-o)); };
    const each = Math.min(train.length, 400000); for (let ep = 0; ep < 8; ep++) { const lr = .02 * .6 ** ep; for (let t = 0; t < each; t++) { const c = train[rnd() * train.length | 0], y = isBuilding(c) ? 1 : 0, e = fwd(c) - y; for (let k = 0; k < HID; k++) { const g = e * W2[k] * (1 - h[k] * h[k]); W2[k] -= lr * e * h[k]; for (let d = 0; d < D; d++) W1[k * (D + 1) + d] -= lr * g * x[d]; W1[k * (D + 1) + D] -= lr * g; } W2[HID] -= lr * e; } step(.2 + .35 * (ep + 1) / 8); }
    let ok = 0, tp = 0, fp = 0, fn = 0; for (const c of test) { const p = fwd(c) > .5, y = isBuilding(c); ok += p === y; tp += p && y; fp += p && !y; fn += !p && y; } learned = { cells: train.length, tested: test.length, right: +(100 * ok / (test.length || 1)).toFixed(1), finds: +(100 * tp / (tp + fn || 1)).toFixed(1), from: byScan ? 'scan labels' : 'map' };
    say(`Neural network learned from ${train.length.toLocaleString('en')} cells (${learned.from}); on ${test.length.toLocaleString('en')} others it is right ${learned.right}% of the time`); for (const c of tall) pr[c] = fwd(c);
  } else { for (const c of tall) pr[c] = isBuilding(c) || (plane[c] < .25 && multi[c] < .2 && green[c] < .04 && H[c] > 2.4) ? .9 : .1; say('Too few buildings here to teach the neural network, so simple rules tell buildings and trees apart', 'warning'); }
  const ai = new Uint8Array(2 * NN).fill(255, 0, NN); for (const c of tall) { ai[c] = Math.round(pr[c] * 200); ai[NN + c] = (isBuilding(c) ? 1 : 0) + (held(c) ? 2 : 0); }
  const sm = blur(pr, 1), cls = new Uint8Array(NN); for (const c of tall) cls[c] = sm[c] > .5 ? 2 : 1; step(.6);

  // ---------- separate trees: flood down from the tops. want.winter: the scan was flown while the trees were bare, so it sees branches here and there: tops close together are one tree, and its crown is at least as wide as usual for its height
  let trees = [], mappedTrees = null;
  if (want.trees !== false) {
    const chm = F(); for (let c = 0; c < NN; c++) if (cls[c] === 1 && foot[c] < 0) chm[c] = H[c]; const cs = blur(blur(chm, 1), 1), lab = new Int32Array(NN).fill(-1), T = [], ord = []; for (let c = 0; c < NN; c++) if (chm[c] > 2 && cs[c] > 1.5) ord.push(c); ord.sort((a, b) => cs[b] - cs[a]);
    const G = 16, gw = Math.ceil(N / G), near = new Map(), put = (i, j, l) => { const k = (j / G | 0) * gw + (i / G | 0); (near.get(k) || near.set(k, []).get(k)).push(l); }; // tree tops by squares of 16 cells, to find the nearest one quickly
    for (const c of ord) { const i = c % N, j = c / N | 0; let l = -1, bz = -1; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = (j + b) * N + i + a; if (i + a < 0 || j + b < 0 || i + a >= N || j + b >= N || lab[q] < 0) continue; if (cs[q] > bz) { bz = cs[q]; l = lab[q]; } }
      if (l < 0) { const most = want.winter && cs[c] > 4 ? .3 * cs[c] + 1.2 : Math.max(1.6, .2 * cs[c] + .6), g = Math.ceil(most / C / G); let md = 1e9, ml = -1; for (let b = -g; b <= g; b++) for (let a = -g; a <= g; a++) for (const k of near.get(((j / G | 0) + b) * gw + (i / G | 0) + a) || []) { const d = Math.hypot(T[k].i - i, T[k].j - j) * C; if (d < md) { md = d; ml = k; } } if (md < most) l = ml; else { l = T.length; T.push({ i, j, h: 0, n: 0, c: [0, 0, 0], z: [] }); put(i, j, l); } }
      lab[c] = l; const t = T[l], p = rgb(...at(c)); t.n++; t.h = Math.max(t.h, chm[c]); for (let d = 0; d < 3; d++) t.c[d] += p[d]; }
    for (const [zs, cells] of grid.kept()) for (let q = 0; q < zs.length; q++) { const c = cells[q]; if (lab[c] < 0) continue; const z = zs[q] - base - ground[c]; if (z > .7) T[lab[c]].z.push(z); }
    for (const t of T) t.w = 0; for (let c = 0; c < NN; c++) if (lab[c] >= 0) { const i = c % N, j = c / N | 0; let w = 0; for (let b = -2; b <= 2 && !w; b++) for (let a = -2; a <= 2; a++) { const q = (j + b) * N + i + a; if (i + a >= 0 && i + a < N && j + b >= 0 && j + b < N && (foot[q] >= 0 || cls[q] === 2)) { w = 1; break; } } T[lab[c]].w += w; }
    const sliver = t => { const r = Math.sqrt(t.n * C * C / Math.PI), by = t.w / t.n; return (by > .55 && t.h / (2 * r) > 1.7) || (by > .8 && r < 1.8) || t.h / (2 * r) > 5; };
    trees = T.filter(t => t.n * C * C > 2.2 && t.h > 2.3 && t.h < 45 && !sliver(t)).map(t => { t.z.sort((a, b) => a - b); const [x, y] = at(t.j * N + t.i); return { x: round(x), y: round(y), h: +t.h.toFixed(1), r: round(Math.max(Math.sqrt(t.n * C * C / Math.PI), want.winter ? Math.min(7, .3 * t.h) : 0)), b: +(t.z[t.z.length * .08 | 0] || t.h * .3).toFixed(1), c: t.c.map(v => Math.round(v / t.n)) }; });
    if (map.trees.length) mappedTrees = [map.trees.filter(m => trees.some(t => Math.hypot(t.x - m[0], t.y - m[1]) < Math.max(3, t.r + 1))).length, map.trees.length]; say(`${trees.length.toLocaleString('en')} trees and large bushes found${mappedTrees ? `; ${mappedTrees[0]} of the ${mappedTrees[1]} mapped trees are among them` : ''}`);
  }
  step(.75);

  // ---------- roofs: try flat and gabled shapes and keep whichever fits the laser points
  const car = map.roads.filter(r => /^(primary|secondary|tertiary|residential|unclassified|trunk)$/.test(r.t)), dR = (x, y) => { let m = 1e9; for (const r of car) { for (let i = 1; i < r.p.length; i++) { const [a, b] = r.p[i - 1], [c, d] = r.p[i], u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1))); m = Math.min(m, Math.hypot(x - a - t * u, y - b - t * v)); } } return m; };
  // buildings that stand in the scan and not on the map: new ones, and those whose outline the map cuts off at the edge
  if (want.buildings !== false) { const mass = new Uint8Array(NN); for (let c = 0; c < NN; c++) if (cls[c] === 2 && foot[c] < 0 && H[c] > 2.5) mass[c] = 1; for (const b of unmappedBuildings({ mass, N, C, at, z: top, least: want.winter ? 60 : 35, uneven: want.winter ? .9 : 2.2 })) { B.push({ id: 9100000 + lost++, p: b.p, tags: {}, found: 1 }); } if (lost) { foot = raster(); say(`${lost.toLocaleString('en')} buildings stand in the scan but not on the map. They are built as plain shapes from the laser heights`); } }
  const cells = B.map(() => []), clampIn = v => Math.max(-HALF + .1, Math.min(HALF - .1, v)), errs = []; for (let c = 0; c < NN; c++) if (foot[c] >= 0) cells[foot[c]].push(c); let gabled = 0;
  const height = B.map((b, k) => { const q = cells[k].filter(c => H[c] > 1.5); return q.length ? median(q.map(c => top[c])) : 0; });
  const dropped = []; let given = 0;
  // Where the laser measured nothing, or shows open ground at a building whose height somebody mapped, the map is believed. Only open ground where the map knows no more than an outline means that nothing stands there.
  const asMapped = (b, all) => {
    const seen = all.filter(c => okT[c]).length / all.length, known = b.h > 1.8 && Math.abs(b.h - 5) > .01; if (seen > .5 && !known) { dropped.push({ id: b.id, why: 'the laser shows open ground there, and the map has only an outline' }); return null; }
    given++; const gz = Math.min(...b.p.map(p => ground[cell(clampIn(p[0]), clampIn(p[1]))])), col = all.map(c => rgb(...at(c))); return { id: b.id, how: known ? 'map' : 'rule', p: b.p.map(p => p.map(round)), g: round(gz), roof: { k: 'flat', z: round(median(all.map(c => ground[c])) + (known ? b.h : 5)) }, rc: [0, 1, 2].map(d => median(col.map(p => p[d]))), walls: b.p.map(() => 1), colour: b.tags['building:colour'], roofColour: b.tags['roof:colour'], name: b.tags.name, no: b.tags['addr:housenumber'], st: b.tags['addr:street'] };
  };
  const houses = want.buildings === false ? [] : B.map((b, k) => {
    const all = cells[k]; let q = all.filter(c => cls[c] === 2); if (q.length < .3 * all.length) q = all.filter(c => H[c] > 1.5); if (q.length < per(5)) return all.length < per(5) || b.found ? null : asMapped(b, all);
    const E = b.p.map((p, i) => { const r = b.p[(i + 1) % b.p.length]; return [r[0] - p[0], r[1] - p[1]]; }), L = E.reduce((a, e) => Math.hypot(...e) > Math.hypot(...a) ? e : a), th = Math.atan2(L[1], L[0]); let pts = q.map(c => [...at(c), top[c]]); const pts0 = pts; if (pts.length > 12000) { const s = Math.ceil(pts.length / 12000); pts = pts.filter((_, i) => i % s === 0); }
    const fz = median(pts.map(p => p[2])), cost = f => pts.reduce((s, p) => s + Math.min(1.5, Math.abs(p[2] - f(p))), 0) / pts.length; let bst = { e: cost(() => fz), k: 'flat', z: fz }; const fe = bst.e;
    for (const a of [th, th + Math.PI / 2]) { const nx = -Math.sin(a), ny = Math.cos(a), v = pts.map(p => p[0] * nx + p[1] * ny), lo = v.reduce((s, q) => Math.min(s, q), 1e9), hi = v.reduce((s, q) => Math.max(s, q), -1e9), w = hi - lo; if (w < 4 || w > 22) continue;
      for (let f = .3; f <= .71; f += .05) { const v0 = lo + w * f; let idx = pts.map((_, i) => i), r = 0, s = 0; for (let it = 0; it < 3; it++) { let Sx = 0, Sy = 0, Sxx = 0, Sxy = 0; for (const i of idx) { const X = Math.abs(v[i] - v0), Y = pts[i][2]; Sx += X; Sy += Y; Sxx += X * X; Sxy += X * Y; } const m = idx.length; s = -(m * Sxy - Sx * Sy) / (m * Sxx - Sx * Sx || 1); r = (Sy + s * Sx) / m; const g = pts.map((p, i) => Math.abs(p[2] - (r - s * Math.abs(v[i] - v0)))), cut = Math.max(.5, median(g) * 2.5); idx = g.map((e, i) => e < cut ? i : -1).filter(i => i >= 0); if (idx.length < 12) break; } if (s < .28 || s > 2.2) continue; const e = cost(p => r - s * Math.abs(p[0] * nx + p[1] * ny - v0)); if (e < bst.e && e < fe * .8) bst = { e, k: 'gable', r, s, v0, nx, ny }; } }
    if (bst.k === 'gable') gabled++; const steps = bst.k === 'flat' && fe > .7 ? stepsOf(pts0, C, ground[q[0]], th) : null; if (steps) bst.z = steps.base; errs.push(bst.e); const gz = Math.min(...b.p.map(p => ground[cell(clampIn(p[0]), clampIn(p[1]))])), col = q.map(c => rgb(...at(c))), rc = [0, 1, 2].map(d => median(col.map(p => p[d])));
    // 0: a wall against a neighbour, 1: open, 2: faces a street. A neighbour that is much lower does not hide the wall above it.
    const walls = b.p.map((p, i) => { const r = b.p[(i + 1) % b.p.length], dx = r[0] - p[0], dy = r[1] - p[1], l = Math.hypot(dx, dy), ox = dy / l, oy = -dx / l, x = (p[0] + r[0]) / 2, y = (p[1] + r[1]) / 2; if (l < 1.5) return 0; let free = 30; for (let d = .8; d < 30; d += .5) { const c = cell(x + ox * d, y + oy * d); if (c < 0) break; const o = foot[c]; if (o >= 0 && o !== k && height[o] > height[k] - 7) { free = d; break; } if (dR(x + ox * d, y + oy * d) < 5.5) return l > 2.2 ? 2 : 1; } return free < 1.8 ? 0 : 1; });
    for (const z of ['r', 's', 'v0', 'nx', 'ny', 'z', 'e']) if (bst[z] !== undefined) bst[z] = +bst[z].toFixed(4);
    return { id: b.id, ...(b.found ? { found: 1 } : {}), p: b.p.map(p => p.map(round)), g: round(gz), roof: bst, rc, walls, colour: b.tags['building:colour'], roofColour: b.tags['roof:colour'], name: b.tags.name, no: b.tags['addr:housenumber'], st: b.tags['addr:street'], steps: steps?.steps };
  }).filter(Boolean);
  // the steps of a tower are shapes of their own, standing on the one below
  for (const h of [...houses]) if (h.steps) { h.steps.forEach((s, i) => houses.push({ id: (h.id + i + 1) % 2147483647, p: s.p.map(p => p.map(round)), g: h.g, low: round(s.low - h.g), step: 1, of: h.id, roof: { k: 'flat', z: round(s.z), e: h.roof.e }, rc: h.rc, walls: [1, 1, 1, 1], colour: h.colour, roofColour: h.roofColour, name: h.name, no: h.no, st: h.st })); delete h.steps; }
  errs.sort((a, b) => a - b); const roofError = Math.round(100 * (errs[errs.length >> 1] || 0)); let miss = 0; for (let c = 0; c < NN; c++) if (cls[c] === 2 && foot[c] < 0) miss++;
  say(houses.length ? `${houses.length.toLocaleString('en')} buildings rebuilt, ${gabled.toLocaleString('en')} with pitched roofs; the typical roof is within ${roofError} cm of the laser points` : 'No mapped buildings stand here'); const unmapped = Math.round(miss * C * C); if (unmapped > 400) say(`${unmapped.toLocaleString('en')} m² looks like building but is not on the map, so nothing is built there`); step(.92);

  // ---------- parked cars: car-sized bumps beside the roads
  const cars = []; if (want.cars !== false) {
    const lanes = map.roads.filter(r => /^(primary|secondary|tertiary|residential|unclassified)$/.test(r.t)), near = new Uint8Array(NN), road = (x, y) => { let m = [1e9, 0]; for (const r of lanes) for (let i = 1; i < r.p.length; i++) { const [a, b] = r.p[i - 1], [c, d] = r.p[i], u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1))), e = Math.hypot(x - a - t * u, y - b - t * v); if (e < m[0]) m = [e, Math.atan2(v, u)]; } return m; };
    const ok = new Uint8Array(NN); for (let c = 0; c < NN; c++) { const h = H[c]; if (h > .7 && h < 2.7 && !water[c] && road(...at(c))[0] < 8.2) ok[c] = 1; } const done = new Uint8Array(NN);
    for (let c0 = 0; c0 < NN; c0++) { if (!ok[c0] || done[c0]) continue; const st = [c0], m = []; done[c0] = 1; while (st.length) { const c = st.pop(); m.push(c); for (const d of [1, -1, N, -N]) { const q = c + d; if (q >= 0 && q < NN && ok[q] && !done[q]) { done[q] = 1; st.push(q); } } }
      const A = m.length * C * C; if (A < 4 || A > 60) continue; let mx = 0, my = 0; const P = m.map(at); for (const p of P) { mx += p[0]; my += p[1]; } mx /= m.length; my /= m.length; const th = road(mx, my)[1], ux = Math.cos(th), uy = Math.sin(th), u = P.map(p => (p[0] - mx) * ux + (p[1] - my) * uy), v = P.map(p => -(p[0] - mx) * uy + (p[1] - my) * ux), u0 = Math.min(...u), L = Math.max(...u) - u0 + C, W = Math.max(...v) - Math.min(...v) + C, v0 = (Math.max(...v) + Math.min(...v)) / 2; if (W > 3.4 || W < 1.3 || L < 3 || L / W < 1.35) continue; const k = Math.max(1, Math.round(L / 5.3)), hh = Math.max(...m.map(c => top[c] - ground[c]));
      for (let i = 0; i < k; i++) { const uu = u0 + (i + .5) * L / k - .25, x = mx + ux * uu - uy * v0, y = my + uy * uu + ux * v0; cars.push({ x: round(x), y: round(y), a: +th.toFixed(3), l: round(Math.min(5, Math.max(3.9, L / k - .4))), h: round(Math.min(2.1, Math.max(1.4, hh))), c: rgb(x, y) }); } }
    say(`${cars.length.toLocaleString('en')} parked cars found in the scan`);
  }
  step(1); const list = map.roads.map(r => ({ ...r, p: r.p.map(p => p.map(round)) })), parks = map.parks.map(p => ({ ...p, p: p.p.map(q => q.map(round)) }));
  if (given) say(`${given} buildings that the laser did not see have the height of the map`);
  return { outlines: B.filter(b => !b.found).map(b => ({ id: b.id, p: b.p, name: b.tags.name })), dropped, moved: [best[1], best[2]], base, ground, top, ai, houses, trees, cars, roads: list, parks, learned, roofError, gabled, unmapped, covered: hits / NN, labels: grid.labels };
}
export { signedArea };
