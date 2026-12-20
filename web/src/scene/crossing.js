// Outlines on the map overlap a little: the wall of the house next door, or of another piece of the same house, can run a few centimetres behind a front. Glass set back in that front would then
// stand behind the other wall, and the window would look walled up. This tells how far back there is room for it. It knows walls only, no place.
import { roofAt } from './styles.js';
const CELL = 8, grids = new WeakMap(), key = (i, j) => i * 100003 + j;
const gridOf = houses => { let g = grids.get(houses); if (g) return g; grids.set(houses, g = new Map()); for (const h of houses) if (h.p) h.p.forEach((a, i) => { const b = h.p[(i + 1) % h.p.length], s = { a, b, h }; for (let x = Math.floor(Math.min(a[0], b[0]) / CELL); x <= Math.floor(Math.max(a[0], b[0]) / CELL); x++) for (let y = Math.floor(Math.min(a[1], b[1]) / CELL); y <= Math.floor(Math.max(a[1], b[1]) / CELL); y++) { const k = key(x, y); (g.get(k) || g.set(k, []).get(k)).push(s); } }); return g; };
// f: the frame of the front, from u0 to u1 along it, z: height of the sill. Answers the distance in metres to the first other wall behind, at most deep
export function roomBehind(houses, h, f, u0, u1, z, deep) {
  if (!houses) return deep; const g = gridOf(houses), o = f.at(0, 0, 0), e = f.at(1, 0, 0), ux = e[0] - o[0], uy = e[1] - o[1], m = f.at((u0 + u1) / 2, 0, 0), x = Math.floor(m[0] / CELL), y = Math.floor(m[1] / CELL), seen = new Set(); let d = deep;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const s of g.get(key(x + i, y + j)) || []) { if (s.h === h || seen.has(s)) continue; seen.add(s); const on = q => { const dx = q[0] - o[0], dy = q[1] - o[1]; return [dx * ux + dy * uy, dy * ux - dx * uy]; }, [pu, pw] = on(s.a), [qu, qw] = on(s.b), lo = Math.max(u0, Math.min(pu, qu)), hi = Math.min(u1, Math.max(pu, qu)); if (hi - lo < .05) continue; // pw, qw: how far behind this front
    const w = u => pw + (qw - pw) * (u - pu) / (qu - pu || 1), a = w(lo), b = w(hi), near = Math.min(a, b); if (Math.max(a, b) < .002 || near >= d || near < -.4) continue; if ((s.h.low ? s.h.g + s.h.low : -1e9) > z + 1 || roofAt(s.h, f.at((lo + hi) / 2, 0, 0)) < z + .1) continue; d = Math.max(0, near); }
  return d;
}
// Is the spot (x, y) at height z inside another building? Then the wall there cannot be seen, and nothing may be fixed to it
const BOX = 24, boxes = new WeakMap(), boxesOf = houses => { let g = boxes.get(houses); if (g) return g; boxes.set(houses, g = new Map()); for (const h of houses) { if (!h.p) continue; const X = h.p.map(p => p[0]), Y = h.p.map(p => p[1]); for (let x = Math.floor(Math.min(...X) / BOX); x <= Math.floor(Math.max(...X) / BOX); x++) for (let y = Math.floor(Math.min(...Y) / BOX); y <= Math.floor(Math.max(...Y) / BOX); y++) { const k = key(x, y); (g.get(k) || g.set(k, []).get(k)).push(h); } } return g; };
const sizes = new WeakMap(), sizeOf = h => { let a = sizes.get(h); if (a === undefined) sizes.set(h, a = Math.abs(h.p.reduce((s, p, i) => { const q = h.p[(i + 1) % h.p.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2); return a; };
// smaller: count only buildings smaller than h. Maps sometimes draw a house inside the outline of a larger one; where their walls coincide, the wall is the smaller one's
export function buried(houses, h, x, y, z, smaller) {
  if (!houses) return false; for (const o of boxesOf(houses).get(key(Math.floor(x / BOX), Math.floor(y / BOX))) || []) { if (o === h || smaller && (sizeOf(o) >= sizeOf(h) || !o.p)) continue; let inside = false; const P = o.p; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) inside = !inside; if (inside && (o.low ? o.g + o.low : -1e9) < z && roofAt(o, [x, y]) > z) return true; } return false;
}
// The highest roof of another building over the spot (x, y), or -1e9 where there is none. edge: how high that roof is at this spot instead, where the two meet: a steep one falls away within a hand's breadth
export function roofBeside(houses, h, x, y, edge = null) {
  if (!houses) return -1e9; let z = -1e9; for (const o of boxesOf(houses).get(key(Math.floor(x / BOX), Math.floor(y / BOX))) || []) { if (o === h) continue; let inside = false; const P = o.p; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) inside = !inside; if (inside) z = Math.max(z, roofAt(o, edge || [x, y])); } return z;
}
