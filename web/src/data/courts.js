// Sorts out the courts and pitches of the map before they are drawn (0.9.37). The map has them as outlines with a sport, sometimes one outline for several courts, sometimes one inside another or two that overlap.
// Two sets of lines never lie over each other, every court has a surface made for sport, and a running track goes round what lies inside it. General rules only, no place.
import { boxOf, insideOf } from './streets.js';
const area = p => Math.abs(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2, centre = p => [0, 1].map(k => p.reduce((s, q) => s + q[k], 0) / p.length);
// the share of outline a that lies in outline b
function share(a, b) { const A = boxOf(a), B = boxOf(b); if (A[0] > B[2] || A[2] < B[0] || A[1] > B[3] || A[3] < B[1]) return 0; const d = Math.max(.3, Math.sqrt((A[2] - A[0]) * (A[3] - A[1])) / 22); let n = 0, m = 0; for (let x = A[0] + d / 2; x < A[2]; x += d) for (let y = A[1] + d / 2; y < A[3]; y += d) if (insideOf(x, y, a)) { n++; if (insideOf(x, y, b)) m++; } return m / (n || 1); }
// the part of an outline on one side of a line: n · p < d
const cut = (p, n, d) => { const out = [], at = q => q[0] * n[0] + q[1] * n[1] - d; p.forEach((a, i) => { const b = p[(i + 1) % p.length], s = at(a), t = at(b); if (s < 0) out.push(a); if (s < 0 !== t < 0) { const k = s / (s - t); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); } }); return out; };
export const LINED = /^(tennis|padel|pickleball|basketball|netball|multi|streetball|soccer|football|field_hockey|hockey|futsal|rugby|rugby_union|american_football|handball|korfball|volleyball|beachvolleyball|badminton|five-a-side)$/;
// Which sport a pitch is mainly for. Several sports on one outline: the size says which one its lines are for. A big pitch of grass or artificial turf is no basketball court
export function mainSport(a, r) {
  const all = a.sports?.length ? a.sports : [a.sport || ''], soft = /grass|turf/.test(a.s || ''), big = r && r.L > 34 && r.W > 18, ball = all.find(s => /^(soccer|football|five-a-side|futsal)$/.test(s));
  if (/^(basketball|netball|streetball)$/.test(all[0]) && big && (soft || ball || all.length > 1 && r.L > 45)) return 'soccer'; if (all.length > 1 && ball && r && r.L > 24) return 'soccer'; if (all.length > 1 && all.some(s => /basketball|multi/.test(s))) return 'multi'; if (all[0] === 'multi' && big) return 'soccer'; return all[0];
}
// Changes the list of areas and answers it: { areas, merged, parted, inside }
export function settleCourts(areas) {
  const courts = areas.filter(a => a.k === 'pitch').map(a => ({ a, size: area(a.p) })).sort((x, y) => y.size - x.size), gone = new Set(), count = { merged: 0, parted: 0, inside: 0 };
  for (let i = 0; i < courts.length; i++) { const big = courts[i].a; if (gone.has(big)) continue; const inner = [];
    for (let k = i + 1; k < courts.length; k++) { const small = courts[k].a; if (gone.has(small)) continue; const s = share(small.p, big.p); if (s < .03) continue;
      if (s > .8) { if ((small.sport || '') === (big.sport || '') && courts[k].size > .55 * courts[i].size) { gone.add(small); count.merged++; } else inner.push([small, courts[k].size]); continue; }
      if (s > .5 && (small.sport || '') === (big.sport || '') && courts[k].size > .6 * courts[i].size) { gone.add(small); count.merged++; continue; }
      // beside each other with a strip in common: the line half way through the strip parts them
      const c = centre(big.p), d = centre(small.p), l = Math.hypot(d[0] - c[0], d[1] - c[1]) || 1, n = [(d[0] - c[0]) / l, (d[1] - c[1]) / l], far = Math.max(...big.p.map(q => q[0] * n[0] + q[1] * n[1])), from = Math.min(...small.p.map(q => q[0] * n[0] + q[1] * n[1])); if (far <= from) continue; const m = (far + from) / 2, p = cut(big.p, n, m - .05), q = cut(small.p, [-n[0], -n[1]], -m - .05); if (p.length < 3 || q.length < 3 || area(p) < .6 * area(big.p) || area(q) < .6 * area(small.p)) continue; big.p = p; small.p = q; count.parted++; }
    if (inner.length) { const all = inner.reduce((s, q) => s + q[1], 0); count.inside += inner.length; if (all > .45 * courts[i].size || !LINED.test(big.sport || '')) big.plain = 1; else for (const [q] of inner) q.sport && LINED.test(q.sport) ? gone.add(q) : 0; } // either the courts inside have the lines, or the pitch around them
  }
  return { areas: areas.filter(a => !gone.has(a)), ...count };
}
// A pit for long jump lies beside a running track. Where the map has the pit and the big pitch but not the track, the track is predicted round the pitch, when there is room for it. free(x, y): nothing else stands here
export function tracksByPits(areas, rectangle, free) {
  if (areas.some(a => a.k === 'track')) return []; const out = [], pits = areas.filter(a => a.k === 'pitch' && a.sport === 'athletics').map(a => centre(a.p)); for (const a of areas) { if (a.k !== 'pitch' || a.sport === 'athletics') continue; const r = rectangle(a.p); if (!r || r.L < 80 || r.L > 122 || r.W < 40 || r.W > 74 || !pits.some(p => Math.hypot(p[0] - r.c[0], p[1] - r.c[1]) < 115)) continue;
    const others = areas.filter(b => b !== a && b.k === 'pitch' && b.sport !== 'athletics'), v = [-r.u[1], r.u[0]]; let best = null; for (const k of [1, .95, .9, .85]) for (const s of [0, 4, -4, 8, -8, 12, -12]) for (const t of [0, 3, -3, 6, -6, 9, -9]) { const R = 36.5 * k, half = 42.2 * k, w = 7.32 * k, c = [r.c[0] + r.u[0] * s + v[0] * t, r.c[1] + r.u[1] * s + v[1] * t], q = { ...r, c, L: 2 * (half + R + w), W: 2 * (R + w) }; if (a.p.some(p => { const x = Math.max(0, Math.abs((p[0] - c[0]) * r.u[0] + (p[1] - c[1]) * r.u[1]) - half), y = (p[0] - c[0]) * v[0] + (p[1] - c[1]) * v[1]; return Math.hypot(x, y) > R - .3; })) continue; let bad = 0, n = 0; const t2 = trackOf({ p: box(q), lanes: 6, exact: k }, q); if (!t2) continue; for (const ring of [t2.outer, t2.marks[3]]) for (let i = 0; i < ring.length; i++) { const e = ring[(i + 1) % ring.length]; for (let m = 0; m < 8; m++) { const x = ring[i][0] + (e[0] - ring[i][0]) * m / 8, y = ring[i][1] + (e[1] - ring[i][1]) * m / 8; n++; if (!free(x, y) || others.some(o => insideOf(x, y, o.p))) bad++; } } const cost = bad / n + (1 - k) * .4 + (Math.abs(s) + Math.abs(t)) * .0008; if (bad / n < .06 && (!best || cost < best.cost)) best = { cost, p: box(q), k }; }
    if (best) { out.push({ k: 'track', p: best.p, lanes: 6, exact: best.k, guess: 1 }); break; } } return out;
}
const box = q => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [q.c[0] + q.u[0] * a * q.L / 2 - q.u[1] * b * q.W / 2, q.c[1] + q.u[1] * a * q.L / 2 + q.u[0] * b * q.W / 2]);
// The shape of a running track from its outline: two straights and two half circles. p is the outer edge, the inner edge or the line in the middle, which its length tells for a track of 400 m
export function trackOf(a, r) {
  const way = a.p.reduce((s, q, i) => { const b = a.p[(i + 1) % a.p.length]; return s + Math.hypot(b[0] - q[0], b[1] - q[1]); }, 0); if (!r || r.W < 24 || r.L < 45 || way < 130) return null;
  const full = r.L > 140, lanes = Math.max(2, Math.min(10, a.lanes || (full ? 8 : r.L > 90 ? 6 : 4))), w = 1.22 * (a.exact || 1), W = lanes * w, oval = k => ({ R: Math.max(8, r.W / 2 + k), S: Math.max(5, r.L / 2 - r.W / 2) }), length = o => 4 * o.S + 2 * Math.PI * o.R; let best = null;
  for (const k of a.exact ? [0] : full ? [0, W / 2, W] : [a.way ? W / 2 : 0]) { const o = oval(k), e = Math.abs(length({ R: o.R - W, S: o.S }) - (full ? 398 : 0)); if (!best || e < best.e) best = { ...o, e }; }
  if (best.R - W < 6) return null; const at = (s, t) => [r.c[0] + r.u[0] * s - r.u[1] * t, r.c[1] + r.u[1] * s + r.u[0] * t], ring = (R, n = 20) => { const p = []; for (const e of [1, -1]) for (let i = 0; i <= n; i++) { const b = -Math.PI / 2 + Math.PI * i / n; p.push(at(e * (best.S + Math.cos(b) * R), e * Math.sin(b) * R)); } return p; };
  return { outer: ring(best.R), inner: ring(best.R - W), lanes, marks: Array.from({ length: lanes + 1 }, (_, i) => ring(best.R - i * w)), start: [at(best.S, -best.R), at(best.S, -best.R + W)], S: best.S, R: best.R - W, at };
}
