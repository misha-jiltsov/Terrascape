// The opening of a way through a building: a hole in each wall it crosses, round above in an old front and flat in a new one, stones around it, and the walls and the ceiling inside (0.9.40).
// Which ways go through is found in data/passages.js.
import { setSkin } from './houseShapes.js';
const STEPS = 14;
// The openings in the wall with frame f. groundOn(u): the ground before the wall there, in the heights of f. tall(p, loc): how high the opening may be there, from that ground
export function openingsOn(h, f, groundOn, tall, old) {
  const out = []; if (!h.passages) return out; const o = f.at(0, 0), e = f.at(1, 0), ux = e[0] - o[0], uy = e[1] - o[1];
  for (const g of h.passages) g.d.forEach((d, i) => { const q = i ? g.p.at(-1) : g.p[0], r = i ? g.p.at(-2) : g.p[1], x = q[0] - o[0], y = q[1] - o[1], u = x * ux + y * uy; if (Math.abs(y * ux - x * uy) > .12 || u < 0 || u > f.L || Math.abs(d[0] * ux + d[1] * uy) < .9) return;
    const l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1, slant = Math.max(.5, Math.abs((r[0] - q[0]) * uy - (r[1] - q[1]) * ux) / l), half = g.w / 2 / slant, u0 = Math.max(.08, u - half), u1 = Math.min(f.L - .08, u + half); if (u1 - u0 < 1) return;
    const loc = groundOn(u), high = tall(g, loc); if (high < 2) return; out.push({ k: 'passage', g, u0, u1, v0: loc - 1.5, v1: loc + high, round: old ? Math.min((u1 - u0) / 2, high * .42) : 0, loc }); (g.tops ||= [])[i] = f.at(0, loc + high)[2]; (g.low ||= [])[i] = f.at(0, loc)[2]; g.top = Math.max(...g.tops.filter(t => t !== undefined)); g.rise = old ? Math.min(g.w / 2, high * .42) : 0; });
  return out;
}
const curve = (o, t) => [o.u0 + (o.u1 - o.u0) * (.5 - .5 * Math.cos(t * Math.PI)), o.v1 - o.round + o.round * Math.sin(t * Math.PI)];
// What belongs to the opening on the outside. beside, up: free wall next to it and over it
export function surround(K, f, o, { box, skin, wall, stone, beside, up, seen }) {
  if (o.round) { setSkin(skin); for (let i = 0; i < STEPS; i++) { const [a, b] = curve(o, i / STEPS), [c, d] = curve(o, (i + 1) / STEPS); K.wall.quad(f.at(a, b), f.at(c, d), f.at(c, o.v1), f.at(a, o.v1), wall); } setSkin('plain'); } if (!seen) return;
  const b = Math.min(.36, beside - .03, up - .05), spring = o.v1 - o.round; if (b < .12) return;
  for (const s of [o.u0 - b, o.u1]) { box(K.trim, f, s, s + b, o.loc - .6, spring, 0, .07, stone, 2); if (o.round) box(K.trim2, f, s - .03, s + b + .03, spring - .16, spring, 0, .12, stone, 2); }
  if (!o.round) { box(K.trim, f, o.u0 - b, o.u1 + b, o.v1, o.v1 + b, 0, .08, stone, 2); return; }
  // wedge stones along the arch, every second one a little paler, and a larger one at the top
  const m = (o.u0 + o.u1) / 2, half = (o.u1 - o.u0) / 2, n = Math.max(7, Math.round(Math.PI * (half + o.round) / 2 / .42) | 1), p = (t, r) => [m - (half + r) * Math.cos(t * Math.PI), spring + (o.round + r) * Math.sin(t * Math.PI)]; setSkin('stone');
  for (let i = 0; i < n; i++) { const key = i === n >> 1, w = key ? .13 : .07, r = key ? Math.min(b + .12, up - .02) : b, a0 = i / n + .003, a1 = (i + 1) / n - .003, A = p(a0, 0), B = p(a1, 0), C = p(a1, r), D = p(a0, r), c = stone.map(v => v * (key ? 1.05 : i % 2 ? .97 : 1.02)), at = (q, w) => f.at(q[0], q[1], w); K.trim.quad(at(B, w), at(A, w), at(D, w), at(C, w), c); K.trim.quad(at(C, w), at(D, w), at(D, 0), at(C, 0), c); K.trim.quad(at(A, w), at(B, w), at(B, 0), at(A, 0), c); if (key) for (const [q, s] of [[A, D], [C, B]]) K.trim.quad(at(q, w), at(s, w), at(s, 0), at(q, 0), c); } setSkin('plain');
}
// The inside: side walls and a flat or round ceiling along the way. Where the ground before the two walls differs, the ceiling slopes with it
export function tunnels(K, h, wall, skin) {
  for (const g of h.passages || []) { if (g.top === undefined) continue; const n = g.p.length, rings = [], half = g.w / 2, floor = Math.min(...g.low.filter(t => t !== undefined)) - 1.5, run = [0], prof = [[-1, 0]], pale = wall.map(v => v * .55 + .3); if (g.rise) for (let i = 0; i <= 10; i++) prof.push([-Math.cos(i / 10 * Math.PI), g.rise * Math.sin(i / 10 * Math.PI) - g.rise]); else prof.push([-1, 0], [1, 0]); prof.push([1, 0]); for (let i = 1; i < n; i++) run.push(run[i - 1] + Math.hypot(g.p[i][0] - g.p[i - 1][0], g.p[i][1] - g.p[i - 1][1])); const t0 = g.tops[0] ?? g.tops[1], t1 = g.tops[1] ?? t0;
    for (let i = 0; i < n; i++) { const a = g.p[Math.max(0, i - 1)], b = g.p[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], d = i === 0 ? g.d[0] : i === n - 1 ? g.d[1] : [-u[1], u[0]], s = d[1] * u[0] - d[0] * u[1], k = half / (Math.sign(s) * Math.max(.5, Math.abs(s))); rings.push([g.p[i], [d[0] * k, d[1] * k]]); }
    for (let i = 1; i < n; i++) { const [p, a] = rings[i - 1], [q, b] = rings[i], at = (c, v, k) => { const [x, z] = prof[k]; return [c[0] + v[0] * x, c[1] + v[1] * x, k === 0 || k === prof.length - 1 ? floor : z + t0 + (t1 - t0) * run[c === p ? i - 1 : i] / (run.at(-1) || 1)]; }; for (let k = 1; k < prof.length; k++) { const side = k === 1 || k === prof.length - 1; setSkin(side ? skin : 'plain'); K.wall.quad(at(p, a, k - 1), at(p, a, k), at(q, b, k), at(q, b, k - 1), side ? wall.map(v => v * .85) : pale); } } setSkin('plain'); }
}
