// Puts raised streets and squares back. A laser scan comes as two layers: the surface with everything on it, and the bare ground somebody worked out from it by taking houses, trees and bridges away.
// That working out sometimes takes away too much: a street on arches or a courtyard on a platform counts as a bridge or a roof, and the "ground" falls to what is many metres below.
// The surface knows better. Where it runs on smoothly from a street, without any step, outside of mapped houses and bridges, one can walk there: so that is the ground.
// Streets that pass below something are told apart by the jump in the surface where they go under it; there the bare ground stays.
import { clamp } from '../core/util.js';
const toLine = (x, y, [a, b], [c, d]) => { const u = c - a, v = d - b, t = clamp(((x - a) * u + (y - b) * v) / (u * u + v * v || 1)); return Math.hypot(x - a - t * u, y - b - t * v); };

const CAR = /^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|service|pedestrian)/;
// D: the place's data with trees and roads. G: bare ground, changed here. S: surface. foot: house on each cell or -1. wet(x, y). over: roads and paths on bridges, { p, w }
export function raiseGround({ D, G, S, N, C, HALF, foot, wet, over = [], paths = [] }) {
  const n = N * N, seen = new Uint8Array(n), shut = new Uint8Array(n), old = Float32Array.from(G), col = x => Math.floor((x + HALF) / C), mid = i => (i + .5) * C - HALF, count = { area: 0, most: 0, parts: 0, refused: 0, at: null };
  for (const r of over) for (let k = 1; k < r.p.length; k++) { const a = r.p[k - 1], b = r.p[k], w = (r.w || 4) / 2 + 4; for (let j = Math.max(0, col(Math.min(a[1], b[1]) - w)); j <= Math.min(N - 1, col(Math.max(a[1], b[1]) + w)); j++) for (let i = Math.max(0, col(Math.min(a[0], b[0]) - w)); i <= Math.min(N - 1, col(Math.max(a[0], b[0]) + w)); i++) if (toLine(mid(i), mid(j), a, b) < w) shut[j * N + i] = 1; }
  if (wet) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (wet(mid(i), mid(j))) shut[j * N + i] = 1;
  // from all the ground both layers agree on, along the surface as far as it goes without a step
  const queue = new Int32Array(n); let head = 0, tail = 0; for (let o = 0; o < n; o++) if (foot[o] < 0 && !shut[o] && S[o] - G[o] < .25) { seen[o] = 1; queue[tail++] = o; }
  const step = .44 * C, near = (o, f) => { const i = o % N; if (i > 0) f(o - 1); if (i < N - 1) f(o + 1); if (o >= N) f(o - N); if (o < n - N) f(o + N); };
  while (head < tail) { const o = queue[head++]; near(o, q => { if (seen[q] || shut[q] || foot[q] >= 0 || Math.abs(S[q] - S[o]) > step) return; seen[q] = 2; queue[tail++] = q; }); }
  // the raised pieces, each on its own
  const part = new Int32Array(n), list = [null]; for (let o = 0; o < n; o++) { if (seen[o] !== 2 || part[o] || S[o] - G[o] < .5) continue; const id = list.length, cells = [o]; part[o] = id; for (let k = 0; k < cells.length; k++) near(cells[k], q => { if (seen[q] === 2 && !part[q] && S[q] - G[q] >= .5) { part[q] = id; cells.push(q); } }); list.push({ cells, smooth: 0, jump: 0 }); }
  // do the streets run onto it, or under it?
  for (const r of D.roads) { if (!CAR.test(r.t)) continue; let before = -1; for (let k = 1; k < r.p.length; k++) { const a = r.p[k - 1], b = r.p[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s < l; s += C) { const i = col(a[0] + (b[0] - a[0]) * s / l), j = col(a[1] + (b[1] - a[1]) * s / l); if (i < 0 || j < 0 || i >= N || j >= N) { before = -1; continue; } const o = j * N + i; if (before >= 0 && o !== before && part[o] !== part[before]) { const p = list[part[o] || part[before]]; if (Math.abs(S[o] - S[before]) > .8 && Math.abs(old[o] - old[before]) < .5) p.jump++; else p.smooth++; } before = o; } } }
  const raised = new Uint8Array(n); tail = head = 0; for (const p of list) { if (!p || p.cells.length * C * C < 30) continue; if (p.jump > p.smooth) { count.refused++; continue; } count.parts++; for (const o of p.cells) { G[o] = S[o]; raised[o] = 1; queue[tail++] = o; } }
  // Yards that no open ground leads to: one enters through an arch or a gate house. A mapped path tells how high they lie, because one walks from the street into the yard without a jump.
  // A path that goes below a roof or a tree is told apart by that jump.
  const yards = [null], yard = new Int32Array(n), flood = from => { const id = yards.length, cells = [from]; yard[from] = id; for (let k = 0; k < cells.length; k++) near(cells[k], q => { if (yard[q] || raised[q] || shut[q] || foot[q] >= 0 || S[q] - G[q] < .5 || Math.abs(S[q] - S[cells[k]]) > step) return; yard[q] = id; cells.push(q); }); yards.push({ cells, smooth: 0, jump: 0, done: false }); return id; };
  const ways = [...paths, ...D.roads.filter(r => CAR.test(r.t))].filter(r => !r.tunnel && r.p.length > 1), knots = new Map(), knot = q => `${Math.round(q[0] * 2)},${Math.round(q[1] * 2)}`; let news = ways.length > 0;
  for (let turn = 0; news && turn < 8; turn++) { news = false; for (const y of yards) if (y) y.smooth = y.jump = 0; for (const r of ways) for (const p of [r.p, [...r.p].reverse()]) {
    let z = knots.get(knot(p[0])) ?? null, gone = 0; for (let k = 1; k < p.length; k++) { const a = p[k - 1], b = p[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; for (let s = 0; s < l; s += C) { gone += C; const i = col(a[0] + (b[0] - a[0]) * s / l), j = col(a[1] + (b[1] - a[1]) * s / l); if (i < 0 || j < 0 || i >= N || j >= N) { z = null; continue; } const o = j * N + i; if (foot[o] >= 0 || shut[o]) continue;
      if (raised[o] || S[o] - G[o] < .5) { if (raised[o] || S[o] - G[o] < .25) { z = G[o]; gone = 0; } continue; } const y = yards[yard[o] || flood(o)]; if (y.done || z === null || y.cells.length * C * C < 30) continue; if (Math.abs(S[o] - z) < .7 + .1 * gone) y.smooth++; else y.jump++; } }
    if (z !== null && gone < 3 && !knots.has(knot(p.at(-1)))) { knots.set(knot(p.at(-1)), z); news = true; } }
    for (const y of yards) if (y && !y.done && y.smooth > 3 && y.smooth > 2 * y.jump) { y.done = true; news = true; count.yards = (count.yards || 0) + 1; for (const o of y.cells) { G[o] = S[o]; raised[o] = 1; queue[tail++] = o; } } }
  // cars, trees and people stand on it: the ground goes on below them, but not past an edge where the surface falls away
  const left = new Uint8Array(n); while (head < tail) { const o = queue[head++]; if (left[o] >= 6 / C) continue; near(o, q => { if (raised[q] || shut[q] || foot[q] >= 0 || G[q] > G[o] - .4 || S[q] < G[o] - .3) return; G[q] = G[o]; raised[q] = 1; left[q] = left[o] + 1; queue[tail++] = q; }); }
  for (let o = 0; o < n; o++) if (raised[o]) { count.area += C * C; const d = G[o] - old[o]; if (d > count.most) { count.most = d; count.at = [Math.round(mid(o % N)), Math.round(mid(o / N | 0))]; } } count.area = Math.round(count.area);
  // what stands there was measured from the lower ground
  // and what was as high as the ground is now was never a tree, but the ground itself
  count.trees = 0; if (count.area && D.trees) D.trees = D.trees.filter(t => { const i = clamp(col(t.x), 0, N - 1), j = clamp(col(t.y), 0, N - 1), d = G[j * N + i] - old[j * N + i]; if (d < 1.5 || t.map || t.k || t.h - d >= 2.8) return true; count.trees++; return false; });
  if (count.area) for (const t of D.trees || []) { const i = clamp(col(t.x), 0, N - 1), j = clamp(col(t.y), 0, N - 1), d = G[j * N + i] - old[j * N + i]; if (d > .4) { t.h = Math.max(2.5, t.h - d); if (t.b !== undefined) t.b = Math.max(.5, t.b - d); } }
  return count;
}

// How far each street is drawn from the measured ground, in places where the surface lies open. Bridges and tunnels are left out. at(x, y): the drawn height
export function compareStreets({ roads, G, S, N, C, HALF, foot, at }) {
  const out = { spots: 0, off: 0, worst: 0, list: [] }; for (const r of roads) { if (r.over || r.up || r.tunnel || !CAR.test(r.t)) continue; let off = 0, spots = 0, worst = 0, where = null; for (let k = 1; k < r.p.length; k++) { const a = r.p[k - 1], b = r.p[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s < l; s += 2) { const x = a[0] + (b[0] - a[0]) * s / l, y = a[1] + (b[1] - a[1]) * s / l, i = Math.floor((x + HALF) / C), j = Math.floor((y + HALF) / C); if (i < 1 || j < 1 || i >= N - 1 || j >= N - 1) continue; const o = j * N + i; if (foot[o] >= 0 || S[o] - G[o] > .3) continue; const z = at(x, y); if (!Number.isFinite(z)) continue; const d = Math.abs(z - S[o]); spots++; if (d > .5) off++; if (d > worst) { worst = d; where = [Math.round(x), Math.round(y)]; } } } out.spots += spots; out.off += off; if (off) out.list.push({ name: r.n || r.t, off: off * 2, worst: +worst.toFixed(1), at: where }); if (worst > out.worst) out.worst = worst; } out.list.sort((a, b) => b.worst - a.worst); return out;
}
