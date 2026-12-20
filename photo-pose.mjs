// Works out where a street photo was taken from and where it looks, by matching its skyline with the skyline in the laser scan.
// A photo's own location tag is only a starting point: it can be tens of metres off and rarely says which way the camera faced.
import fs from 'node:fs';
import { WEB, WORK, SEA } from './photo-paths.mjs';
import { building, fronts } from './photo-walls.mjs';
const rd = (f, T) => { const b = fs.readFileSync(f); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
export const D = JSON.parse(fs.readFileSync(WEB + 'place.json')), G = rd(WEB + 'ground.bin', Float32Array), S = rd(WEB + 'surface.bin', Float32Array);
const FM = JSON.parse(fs.readFileSync(WEB + 'far.json')), FZ = rd(WEB + 'far.bin', Int16Array), towers = JSON.parse(fs.readFileSync(WEB + 'skyline.json'));
export const N = D.n, C = D.cell, HALF = D.half, RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const ground = (x, y) => { const u = clamp((x + HALF) / C - .5, 0, N - 1.001), v = clamp((y + HALF) / C - .5, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j; return (G[j * N + i] * (1 - a) + G[j * N + i + 1] * a) * (1 - b) + (G[(j + 1) * N + i] * (1 - a) + G[(j + 1) * N + i + 1] * a) * b; };
const cellOf = (x, y) => { const i = (x + HALF) / C | 0, j = (y + HALF) / C | 0; return x < -HALF || y < -HALF || i >= N || j >= N ? -1 : j * N + i; };

// which building stands on each half-metre cell. All pieces of one building have one number
const first = new Map(); D.houses.forEach((h, k) => { if (!first.has(building(h))) first.set(building(h), k); });
export const numberOf = h => first.get(building(h));
// [x, y, reach]: only the buildings around one spot
const spot = process.env.TERRASCAPE_SPOT && process.env.TERRASCAPE_SPOT.split(',').map(Number); let every; export const allFronts = () => every ||= fronts(D.houses, numberOf).filter(({ w }) => !spot || Math.hypot((w.p[0] + w.q[0]) / 2 - spot[0], (w.p[1] + w.q[1]) / 2 - spot[1]) < spot[2]);
export const foot = new Int16Array(N * N).fill(-1);
D.houses.forEach((h, k) => { const xs = h.p.map(p => p[0]), ys = h.p.map(p => p[1]); for (let j = Math.max(0, (Math.min(...ys) + HALF) / C | 0); j <= Math.min(N - 1, (Math.max(...ys) + HALF) / C | 0); j++) for (let i = Math.max(0, (Math.min(...xs) + HALF) / C | 0); i <= Math.min(N - 1, (Math.max(...xs) + HALF) / C | 0); i++) { const X = (i + .5) * C - HALF, Y = (j + .5) * C - HALF; let c = false; for (let a = 0, b = h.p.length - 1; a < h.p.length; b = a++) if ((h.p[a][1] > Y) !== (h.p[b][1] > Y) && X < (h.p[b][0] - h.p[a][0]) * (Y - h.p[a][1]) / (h.p[b][1] - h.p[a][1]) + h.p[a][0]) c = !c; if (c) foot[j * N + i] = numberOf(h); } });

const edges = []; for (const t of towers) { const cx = t.p.reduce((s, p) => s + p[0], 0) / t.p.length, cy = t.p.reduce((s, p) => s + p[1], 0) / t.p.length, o = Math.floor((cy - FM.y0) / FM.c) * FM.n + Math.floor((cx - FM.x0) / FM.c); if (cx < FM.x0 + 120 || cy < FM.y0 + 120 || cx > FM.x0 + FM.w - 120 || cy > FM.y0 + FM.w - 120) continue; let lo = 1e9; for (let q = -22; q <= 22; q++) for (let r = -22; r <= 22; r++) lo = Math.min(lo, FZ[o + q * FM.n + r] / 10); if (t.s !== 'pyramidal') edges.push({ cx, cy, p: t.p, z: lo - SEA + t.h }); }

// Steepest angle above level, as a slope, that blocks the sky in one compass direction (radians, 0 = east, anticlockwise)
export function skyline(x, y, z, a) {
  const c = Math.cos(a), s = Math.sin(a); let m = -1;
  for (let d = 4; d < 600; d += d < 30 ? .5 : d < 90 ? 1 : 2) { const q = cellOf(x + c * d, y + s * d); if (q < 0) break; const t = (S[q] - z) / d; if (t > m) m = t; }
  for (let d = 20; d < 5200; d += d < 1200 ? 6 : 12) { const X = x + c * d, Y = y + s * d; if (Math.abs(X) < HALF && Math.abs(Y) < HALF) continue; const i = (X - FM.x0) / FM.c | 0, j = (Y - FM.y0) / FM.c | 0; if (X < FM.x0 || Y < FM.y0 || i >= FM.n || j >= FM.n) break; const t = (FZ[j * FM.n + i] / 10 - SEA - z - d * d / 1.5e7) / d; if (t > m) m = t; }
  for (const e of edges) { const along = (e.cx - x) * c + (e.cy - y) * s, off = -(e.cx - x) * s + (e.cy - y) * c; if (along < 50 || Math.abs(off) > 70) continue; for (let i = 0, j = e.p.length - 1; i < e.p.length; j = i++) { const o1 = -(e.p[i][0] - x) * s + (e.p[i][1] - y) * c, o2 = -(e.p[j][0] - x) * s + (e.p[j][1] - y) * c; if (o1 * o2 < 0) { const t = (e.z - z - along * along / 1.5e7) / along; if (t > m) m = t; break; } } }
  return m;
}

// Skylines for a 3 m grid of standing places, made once.
const STEP = 3, AZ = 720, M = Math.floor(2 * HALF / STEP);
let table;
export function skylineTable() {
  if (table) return table; const f = WORK + 'skylines.bin', size = M * M * AZ; if (fs.existsSync(f)) return table = rd(f, Int16Array);
  table = new Int16Array(size); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = (i + .5) * STEP - HALF, y = (j + .5) * STEP - HALF, o = (j * M + i) * AZ; if (foot[cellOf(x, y)] >= 0) { table[o] = 32767; continue; } const z = ground(x, y) + 1.65; for (let a = 0; a < AZ; a++) table[o + a] = Math.round(Math.atan(skyline(x, y, z, a * 2 * Math.PI / AZ)) / RAD * 200); }
  fs.writeFileSync(f, Buffer.from(table.buffer)); return table;
}

// The photo's skyline: for evenly spaced columns, how far down the sky reaches. null where something in the way hides it.
export function photoSkyline({ w, h, k }, n = 72) {
  const out = []; for (let c = 0; c < n; c++) {
    const x = Math.round((c + .5) / n * w); let y = 0, other = 0; if (k[x] !== 1) { out.push(null); continue; }
    let end = -1; for (; y < h; y++) { if (k[y * w + x] === 1) { end = y; other = 0; } else if (++other > h * .05) break; }
    const below = k[Math.min(h - 1, end + 4) * w + x]; out.push(below === 2 || below === 3 || below === 4 ? { u: (x - w / 2) / w, v: (h / 2 - end) / w } : null);
  } return out;
}

// pose: x, y (metres), up (above ground), yaw, pitch, roll (radians), f (focal length in photo widths)
const ray = (p, u, v) => { const cr = Math.cos(p.roll), sr = Math.sin(p.roll), a = (u * cr - v * sr) / p.f, b = (u * sr + v * cr) / p.f, F = Math.cos(p.pitch) - b * Math.sin(p.pitch), Z = Math.sin(p.pitch) + b * Math.cos(p.pitch); return { az: p.yaw - Math.atan2(a, F), el: Math.atan2(Z, Math.hypot(a, F)) }; };
export const project = (p, X, Y, Z) => { if (p.R) return p.see(X, Y, Z); const z0 = ground(p.x, p.y) + p.up, dx = X - p.x, dy = Y - p.y, dz = Z - z0, f = dx * Math.cos(p.yaw) + dy * Math.sin(p.yaw), r = dx * Math.sin(p.yaw) - dy * Math.cos(p.yaw), d = f * Math.cos(p.pitch) + dz * Math.sin(p.pitch), t = -f * Math.sin(p.pitch) + dz * Math.cos(p.pitch); if (d < .5) return null; const a = r / d * p.f, b = t / d * p.f, cr = Math.cos(p.roll), sr = Math.sin(p.roll); return [a * cr + b * sr, -a * sr + b * cr, d]; };
const trimmed = (e, keep = .8) => { e.sort((a, b) => a - b); const n = Math.max(1, e.length * keep | 0); let s = 0; for (let i = 0; i < n; i++) s += e[i]; return s / n; };

// Does what the scan shows along each line of sight agree with the photo's labels? Share of building and non-building pixels that match.
export function agreement(p, L) {
  const z = ground(p.x, p.y) + p.up; let hit = 0, all = 0, b = 0, both = 0, either = 0;
  for (let j = 0; j < 14; j++) for (let i = 0; i < 24; i++) {
    const u = (i + .5) / 24 - .5, v = (.5 - (j + .5) / 14) * L.h / L.w, k = L.k[Math.min(L.h - 1, (j + .5) / 14 * L.h | 0) * L.w + ((i + .5) / 24 * L.w | 0)]; if (k === 0 || k === 7) continue;
    const r = ray(p, u, v), c = Math.cos(r.az), s = Math.sin(r.az), t = Math.tan(r.el); let seen = 1; for (let d = 3; d < 420; d += d < 40 ? .5 : 1) { const q = cellOf(p.x + c * d, p.y + s * d); if (q < 0) { seen = -1; break; } if (S[q] > z + t * d) { seen = foot[q] >= 0 ? 2 : S[q] - G[q] > 1.8 ? 3 : 6; break; } } // 1 sky
    if (seen < 0) continue; const want = k === 4 || k === 5 ? 2 : k, g = seen === 2, w = want === 2; all++; hit += g === w; if (g && w) both++; if (g || w) either++; b += w;
  }
  return { share: all ? hit / all : 0, overlap: either ? both / either : 0, samples: all };
}

export function solve(photo, L) {
  const T = skylineTable(), cols = photoSkyline(L).filter(Boolean); if (cols.length < 18) return { why: 'too little clear skyline' };
  const X = photo.x, Y = photo.y, reach = photo.reach || 36, cells = [];
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) if (Math.hypot((i + .5) * STEP - HALF - X, (j + .5) * STEP - HALF - Y) <= reach && T[(j * M + i) * AZ] !== 32767) cells.push(j * M + i);
  if (!cells.length) return { why: 'the photo was taken outside the area' };
  const pick = cols.filter((_, i) => i % 2 === 0), n = pick.length, top = [], A = new Float64Array(n), E = new Float64Array(n), err = new Float64Array(n);
  const facing = photo.heading === undefined ? null : (90 - photo.heading) * RAD;
  for (const f of photo.f ? [photo.f * .92, photo.f, photo.f * 1.08] : [.62, .7, .8, .9, 1.02, 1.16, 1.32, 1.5, 1.75, 2.05, 2.4]) {
    for (let i = 0; i < n; i++) { const r = ray({ yaw: 0, pitch: 0, roll: 0, f }, pick[i].u, pick[i].v); A[i] = r.az / (2 * Math.PI) * AZ; E[i] = r.el / RAD * 200; }
    for (const c of cells) { const o = c * AZ; for (let a = 0; a < AZ; a += 2) {
      if (facing !== null && Math.abs(Math.sin((a / AZ * 2 * Math.PI - facing) / 2)) > .26) continue; // more than 30 degrees from the phone's compass
      let m = 0; for (let i = 0; i < n; i++) { const q = T[o + (Math.round(a + A[i]) + AZ) % AZ] - E[i]; err[i] = q; m += q; } m /= n; if (m < -2400 || m > 5000) continue;
      let s = 0; for (let i = 0; i < n; i++) s += Math.min(800, Math.abs(err[i] - m)); s *= f / n; if (top.length < 150 || s < top.at(-1).s) { const yaw = a / AZ * 2 * Math.PI, near = top.findIndex(t => Math.abs(Math.sin((t.yaw - yaw) / 2)) < .04 && Math.hypot((t.c % M) - (c % M), (t.c / M | 0) - (c / M | 0)) < 2.5 && Math.abs(t.f / f - 1) < .2); if (near >= 0) { if (top[near].s <= s) continue; top.splice(near, 1); } top.push({ s, c, yaw, f, pitch: m / 200 * RAD }); top.sort((p, q) => p.s - q.s); if (top.length > 150) top.pop(); }
    } }
  }
  const cost = p => { if (p.f < .5 || p.f > 3.2 || Math.abs(p.roll) > .09 || p.up < .6 || p.up > 5 || Math.hypot(p.x - X, p.y - Y) > reach + 8 || Math.abs(p.x) > HALF - 1 || Math.abs(p.y) > HALF - 1) return 99; const z = ground(p.x, p.y) + p.up, e = cols.map(c => { const r = ray(p, c.u, c.v); return Math.min(4, Math.abs(Math.atan(skyline(p.x, p.y, z, r.az)) - r.el) / RAD); }); return trimmed(e) * p.f + (1 - agreement(p, L).overlap) * .9 + Math.abs(p.roll) * 2 + Math.abs(p.up - 1.65) * .04 + Math.hypot(p.x - X, p.y - Y) * .004 + (photo.f ? Math.abs(Math.log(p.f / photo.f)) * 2 : 0); };
  const refine = (p, rounds) => { let best = cost(p), d = { x: 1.5, y: 1.5, yaw: .02, pitch: .015, roll: .012, f: .05 * p.f, up: .4 }; for (let r = 0; r < rounds; r++) { let any = false; for (const k in d) for (const s of [1, -1]) { const q = { ...p, [k]: p[k] + s * d[k] }, e = cost(q); if (e < best) { best = e; p = q; any = true; d[k] *= 1.3; break; } } if (!any) for (const k in d) d[k] *= .55; } return { p, e: best }; };
  let list = top.map(t => { const p = { x: (t.c % M + .5) * STEP - HALF, y: ((t.c / M | 0) + .5) * STEP - HALF, up: 1.65, yaw: t.yaw, pitch: t.pitch, roll: 0, f: t.f }; return { p, e: cost(p) }; }).sort((a, b) => a.e - b.e).slice(0, 16).map(q => refine(q.p, 10)).sort((a, b) => a.e - b.e);
  list = list.slice(0, 6).map(q => ({ ...refine(q.p, 30) })).map(q => ({ ...q, a: agreement(q.p, L) })).map(q => ({ ...q, score: q.e })).sort((a, b) => a.score - b.score);
  const b = list[0], rival = list.find(q => Math.abs(Math.sin((q.p.yaw - b.p.yaw) / 2)) > .12);
  const z = ground(b.p.x, b.p.y) + b.p.up, off = trimmed(cols.map(c => { const r = ray(b.p, c.u, c.v); return Math.abs(Math.atan(skyline(b.p.x, b.p.y, z, r.az)) - r.el) / RAD; }), .8);
  return { pose: b.p, error: off * b.p.f, score: b.score, overlap: b.a.overlap, share: b.a.share, columns: cols.length, rival: rival ? rival.score - b.score : 9 };
}
