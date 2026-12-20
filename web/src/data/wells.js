// Stairs that go down behind a railing: to a subway, toilets or a basement. The map has the railing and the stairs, but the laser's ground is filled in there, so without this
// the railing would stand around plain pavement. Where they are comes from the map; how deep they go is worked out from the length of the stairs and a usual step.
import { MEASURED, ESTIMATED, PREDICTED } from './provenance.js';
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), NEAR = 1.6, WIDEST = 14, SLOPE = .55, LEAST = 1.2, DEEPEST = 3.4;

// Railings and low walls that touch, taken together
function groups(fences) {
  const list = fences.filter(f => f.mapped && f.kind < 5 && !f.hold), used = new Set(), out = [];
  for (const f of list) { if (used.has(f)) continue; const g = [f]; used.add(f); for (let i = 0; i < g.length; i++) for (const q of list) if (!used.has(q) && [q.a, q.b].some(e => dist(e, g[i].a) < NEAR || dist(e, g[i].b) < NEAR)) { used.add(q); g.push(q); } out.push(g); }
  return out;
}

// steps: the stairs of the map. ground: height of a spot. covered: true where the ground can be opened.
// Answers { wells, left: stairs that are no well, count }. A well: p its four corners (p[0]–p[1] is the top step), u the way down, l, w, z, depth
export function findWells(fences, steps, { ground, covered, houseAt }) {
  const wells = [], taken = new Set(), count = { stairs: 0, unexplained: 0 };
  for (const g of groups(fences)) {
    const pts = g.flatMap(f => [f.a, f.b]), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; let found = false;
    for (const s of steps) {
      if (taken.has(s)) { continue; } const a = s.p[0], b = s.p.at(-1), L = dist(a, b); if (L < .8 || L > WIDEST || Math.abs(ground(...a) - ground(...b)) > .7) continue;
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], v = [-u[1], u[0]], at = p => [(p[0] - m[0]) * u[0] + (p[1] - m[1]) * u[1], (p[0] - m[0]) * v[0] + (p[1] - m[1]) * v[1]];
      if (m[0] < box[0] - 1 || m[0] > box[2] + 1 || m[1] < box[1] - 1 || m[1] > box[3] + 1) continue;
      // rails on both sides of the stairs, and one across the end: that end is the bottom
      const q = g.map(f => [at(f.a), at(f.b)]), along = side => Math.min(1e9, ...q.filter(([c, d]) => Math.abs(c[0] - d[0]) > Math.abs(c[1] - d[1]) && Math.min(c[0], d[0]) < L * .3 && Math.max(c[0], d[0]) > -L * .3 && Math.sign(c[1] + d[1]) === side).map(([c, d]) => Math.abs(c[1] + d[1]) / 2)), l = along(1), r = along(-1); if (l > 4 || r > 4 || l + r < .8) continue;
      const ends = side => Math.min(1e9, ...q.filter(([c, d]) => Math.abs(c[1] - d[1]) > Math.abs(c[0] - d[0]) && Math.min(c[1], d[1]) < l * .5 && Math.max(c[1], d[1]) > -r * .5 && (c[0] + d[0]) * side > 0).map(([c, d]) => Math.abs(c[0] + d[0]) / 2)), e1 = ends(1), e0 = ends(-1); if (Math.min(e0, e1) > WIDEST) continue;
      const way = e1 <= e0 ? 1 : -1, far = Math.max(L / 2, Math.min(e0, e1)) - .12, from = -L / 2, put = (t, side) => [m[0] + u[0] * way * t + v[0] * side, m[1] + u[1] * way * t + v[1] * side], p = [put(from, l - .12), put(from, -r + .12), put(far, -r + .12), put(far, l - .12)];
      const mid = put((from + far) / 2, (l - r) / 2); if (![...p, mid].every(c => covered(...c) && houseAt(...c) < 0)) continue;
      const run = Math.max(L, far - from - 1.1); // the railing goes round the whole flight, which the map often draws too short
      wells.push({ p, c: mid, u: [u[0] * way, u[1] * way], l: far - from, w: l + r - .24, run, z: ground(...put(from, 0)), depth: Math.max(LEAST, Math.min(DEEPEST, run * SLOPE)), v: [MEASURED, ESTIMATED], foot: [ESTIMATED, PREDICTED] }); taken.add(s); count.stairs++; found = true;
    }
    if (!found && g.reduce((s, f) => s + dist(f.a, f.b), 0) > 4 && Math.max(box[2] - box[0], box[3] - box[1]) < WIDEST && dist(g[0].a, g.at(-1).b) < 3) count.unexplained++;
  }
  return { wells, left: steps.filter(s => !taken.has(s)), count };
}
// Sunken areas before basements that the laser saw along a front (pipeline/gaps.mjs): a flat floor at the depth measured, opened the same way
export const laserWells = houses => houses.flatMap(h => (h.wells || []).map(({ p, top, depth }) => {
  const l = dist(p[0], p[1]) || .1, w = dist(p[1], p[2]) || .1, u = [(p[1][0] - p[0][0]) / l, (p[1][1] - p[0][1]) / l], c = [0, 1].map(d => p.reduce((s, q) => s + q[d], 0) / 4);
  return { p, c, u, l, w, run: .01, z: top, depth, laser: 1, v: [ESTIMATED, ESTIMATED], foot: [ESTIMATED, ESTIMATED] };
}));
// How far a spot is outside a well, below zero inside
export const wellEdge = (w, x, y) => { const dx = x - w.c[0], dy = y - w.c[1]; return Math.max(Math.abs(dx * w.u[0] + dy * w.u[1]) - w.l / 2, Math.abs(dy * w.u[0] - dx * w.u[1]) - w.w / 2); };
// Height of the stairs or the floor below at a spot inside
export const wellFloor = (w, x, y) => w.z - w.depth * Math.max(0, Math.min(1, ((x - w.c[0]) * w.u[0] + (y - w.c[1]) * w.u[1] + w.l / 2) / w.run));
// A grid of 128 by 128 squares over all wells, in the axes of the picture (x, -y): { box: [x, z, width and depth of a square], cells: four numbers for each square, the wells it may touch (counted from 1), 0 for none }.
// A spot of the ground looks at its own square only, however many wells a place has (0.9.42)
export const WELL_GRID = 128;
export function wellGrid(wells) {
  const M = WELL_GRID, round = wells.map(w => ({ x: w.c[0], z: -w.c[1], r: Math.hypot(w.l / 2 + .1, w.w / 2 + .1) + .05, w })), cells = new Uint8Array(M * M * 4); if (!round.length) return { box: [0, 0, 1, 1], cells }; const x0 = Math.min(...round.map(q => q.x - q.r)), z0 = Math.min(...round.map(q => q.z - q.r)), a = Math.max(.5, (Math.max(...round.map(q => q.x + q.r)) - x0) / M * 1.0001), b = Math.max(.5, (Math.max(...round.map(q => q.z + q.r)) - z0) / M * 1.0001), half = Math.hypot(a, b) / 2 + .15; let lost = 0;
  round.forEach((q, n) => { for (let j = Math.max(0, Math.floor((q.z - q.r - z0) / b)); j <= Math.min(M - 1, Math.floor((q.z + q.r - z0) / b)); j++) for (let i = Math.max(0, Math.floor((q.x - q.r - x0) / a)); i <= Math.min(M - 1, Math.floor((q.x + q.r - x0) / a)); i++) { if (wellEdge(q.w, x0 + (i + .5) * a, -(z0 + (j + .5) * b)) > half) continue; const o = (j * M + i) * 4; let k = 0; while (k < 4 && cells[o + k]) k++; if (k < 4) cells[o + k] = n + 1; else lost++; } }); return { box: [x0, z0, a, b], cells, lost };
}
