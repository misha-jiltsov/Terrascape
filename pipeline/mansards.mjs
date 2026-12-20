// Roofs that no plain roof fits, read from the laser where no roof model exists: mansards (a steep lower band all round and a low upper part) and domes. Both are written
// as roof rings: copies of the outline shrunk towards its middle, each at its own height (the viewer draws them, see web/src/scene/plainHouses.js). A ring roof is kept
// only where it fits the laser clearly better than the plain roof did; it is marked as fitted from the laser.
import { inside, signedArea } from './region.mjs';

const round = v => Math.round(v * 100) / 100, mid = a => { const s = [...a].sort((p, q) => p - q); return s[s.length >> 1]; };
// How far out a spot lies, 0 in the middle c and 1 on the outline: the outline shrunk by this factor passes through the spot (exact for convex outlines)
export const gauge = (p, c, x, y) => { let t = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], nx = b[1] - a[1], ny = a[0] - b[0], den = (a[0] - c[0]) * nx + (a[1] - c[1]) * ny; if (Math.abs(den) > 1e-9) { const v = ((x - c[0]) * nx + (y - c[1]) * ny) / den; if (v > t) t = v; } } return t; };
const centroid = p => { let A = 0, x = 0, y = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length], k = a[0] * b[1] - b[0] * a[1]; A += k; x += (a[0] + b[0]) * k; y += (a[1] + b[1]) * k; }); return A ? [x / 3 / A, y / 3 / A] : [0, 0]; };
// Least squares for z = sum of w_k * f_k(t); answers w or null
function solve(rows, n) {
  const M = Array.from({ length: n }, () => new Float64Array(n + 1)); for (const [f, z] of rows) for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) M[i][j] += f[i] * f[j]; M[i][n] += f[i] * z; }
  for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r; [M[i], M[p]] = [M[p], M[i]]; if (Math.abs(M[i][i]) < 1e-9) return null; for (let r = 0; r < n; r++) if (r !== i) { const k = M[r][i] / M[i][i]; for (let c = i; c <= n; c++) M[r][c] -= k * M[i][c]; } }
  return M.map((r, i) => r[n] / r[i]);
}
// A ring roof for the heights pts [x, y, z] inside outline p: { roof, e } or null
export function fitRings(p, pts) {
  const c = centroid(p), T = pts.map(([x, y, z]) => [gauge(p, c, x, y), z]).filter(([t]) => t <= 1.02); if (T.length < 40) return null; let best = null;
  const tryIt = (rings, kind) => { const e = mid(T.map(([t, z]) => Math.abs(z - at(rings, t)))); if (!best || e < best.e) best = { e, kind, rings }; };
  // mansard: eave z0 on the outline, break z1 at a, top z2 in the middle (z2 ≈ z1 for a flat top)
  for (let a = .55; a <= .94; a += .03) { const hat = t => [Math.max(0, (t - a) / (1 - a)), t >= a ? (1 - t) / (1 - a) : t / a, Math.max(0, 1 - t / a)], w = solve(T.map(([t, z]) => [hat(t), z]), 3); if (!w) continue; const [z0, z1, z2] = w; if (!(z1 - z0 > (1 - a) * 1.2 * spanOf(p, c)) || Math.abs(z2 - z1) > a * .6 * spanOf(p, c)) continue; tryIt([[z0, 1], [z1, a], [z2, 0]], 'mansard'); }
  // dome: z = z0 + H √(1 − t²), drawn with 7 rings
  { const f = t => Math.sqrt(Math.max(0, 1 - Math.min(1, t) ** 2)), w = solve(T.map(([t, z]) => [[1, f(t)], z]), 2); if (w && w[1] > 1.5) tryIt(Array.from({ length: 8 }, (_, i) => { const t = 1 - i / 7; return [w[0] + w[1] * f(t), t]; }), 'dome'); }
  if (!best) return null; return { roof: { k: 'rings', r: round(best.rings.at(-1)[0]), c: c.map(round), rings: best.rings.map(([z, t]) => [round(z), round(t)]), fit: best.kind }, e: best.e };
}
const spanOf = (p, c) => mid(p.map(q => Math.hypot(q[0] - c[0], q[1] - c[1])));
const at = (rings, t) => { for (let i = 1; i < rings.length; i++) { const [z0, a] = rings[i - 1], [z1, b] = rings[i]; if (t >= b) return t >= a ? z0 : z0 + (z1 - z0) * (a - t) / (a - b || 1); } return rings.at(-1)[0]; };

// houses: after the roofs were fitted. at(x, y): [surface, ground]. Answers counts; a house whose ring roof fits much better gets it
export function ringRoofs(houses, { at: laser, C }) {
  const count = { mansards: 0, domes: 0, tried: 0 };
  for (const h of houses) {
    if (h.step || h.low || h.part || h.tower || h.rm || h.how || h.boat || !(h.roof?.e > .45)) continue; const A = Math.abs(signedArea(h.p)); if (A < 50 || A > 4000) continue; count.tried++;
    const xs = h.p.map(q => q[0]), ys = h.p.map(q => q[1]), step = Math.max(C, Math.sqrt(A / 900)), pts = []; for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) { const v = laser(x, y); if (v && v[0] - v[1] > 1.5) pts.push([x, y, v[0]]); }
    const f = fitRings(h.p, pts); if (!f || f.e > .45 || f.e > h.roof.e * .6) continue; h.roof = { ...f.roof, e: round(f.e) }; h.fitted = 1; count[f.roof.fit === 'dome' ? 'domes' : 'mansards']++;
  }
  return count;
}

// Parts of the map that stand metres above nearly all the laser saw over them, such as a part drawn with the height of a turret but the outline of a whole roof.
// Measured data wins: where other parts of the same building cover it, the part goes; otherwise it gets the roof the laser shows. Answers [houses, count]
export function tooHigh(houses, { at: laser, C }) {
  const count = { removed: 0, lowered: 0 }, gone = new Set(), siblings = new Map(); for (const h of houses) if (h.of !== undefined) (siblings.get(h.of) || siblings.set(h.of, []).get(h.of)).push(h);
  for (const h of houses) {
    if (!h.part || h.tower || h.roof?.k !== 'flat') continue; const A = Math.abs(signedArea(h.p)); if (A < 6) continue;
    const xs = h.p.map(q => q[0]), ys = h.p.map(q => q[1]), step = Math.max(C, Math.sqrt(A / 400)), pts = []; for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) if (inside(x, y, h.p)) { const v = laser(x, y); if (v) pts.push([x, y, v[0]]); }
    if (pts.length < 10) continue; const z = pts.map(q => q[2]).sort((a, b) => a - b), near = z.filter(v => v > h.roof.z - 3).length / z.length; if (near > .35) continue; // a thin thing that rises to this height, such as a turret, is found from the laser later (towers.mjs)
    const others = (siblings.get(h.of) || []).filter(q => q !== h && !gone.has(q)), covered = pts.filter(([x, y]) => others.some(q => inside(x, y, q.p))).length / pts.length;
    if (covered > .8) { gone.add(h); count.removed++; } else { h.roof = { k: 'flat', z: round(z[Math.floor(z.length * .9)]), e: round(mid(z.map(v => Math.abs(v - z[Math.floor(z.length * .9)])))) }; h.how = 'laser'; count.lowered++; }
  }
  return [houses.filter(h => !gone.has(h)), count];
}
