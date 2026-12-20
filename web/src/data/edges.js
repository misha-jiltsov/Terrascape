// Walls where the ground falls straight down: around a sunken yard, along a quay or a terrace. A grid of heights turns such an edge into a row of saw teeth.
// Here the edge is followed from cell to cell and pulled straight; where the map has a wall along it, that line is better than any grid and is used. Answered as stretches of wall in the form that grade.js uses for the walls along streets.
const DROP = 1.2, LEAST = 5, NEAR = 1.7, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), mid = l => l.sort((a, b) => a - b)[l.length >> 1];

// Leaves out the points that lie within far of a straight line through the others
function straight(p, far) {
  if (p.length < 3) return p; const [a, b] = [p[0], p.at(-1)], l = dist(a, b); let most = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = l < .01 ? dist(p[i], a) : Math.abs((p[i][0] - a[0]) * (b[1] - a[1]) - (p[i][1] - a[1]) * (b[0] - a[0])) / l; if (d > most) { most = d; at = i; } }
  return most <= far ? [a, b] : [...straight(p.slice(0, at + 1), far).slice(0, -1), ...straight(p.slice(at), far)];
}

// G: heights. inHouse, wet: (x, y) => boolean. walls: those that stand already. mapped: walls of the map as [a, b]
export function edgeWalls({ G, N, C, HALF, inHouse, wet = () => false, walls = [], mapped = [] }) {
  const open = new Map(), W = N + 1, mids = i => (i + .5) * C - HALF, spot = k => [(k % W) * C - HALF, (k / W | 0) * C - HALF], free = o => { const x = mids(o % N), y = mids(o / N | 0); return !inHouse(x, y) && !wet(x, y); };
  // an edge runs so that the high side lies to its left
  const add = (from, to, high, low) => { const e = { from, to, top: G[high], low: G[low], used: false }; (open.get(from) || open.set(from, []).get(from)).push(e); };
  for (let j = 4; j < N - 4; j++) for (let i = 4; i < N - 4; i++) { const o = j * N + i;
    for (const [q, a, b] of [[o + 1, j * W + i + 1, (j + 1) * W + i + 1], [o + N, (j + 1) * W + i + 1, (j + 1) * W + i]]) { const d = G[o] - G[q]; if (Math.abs(d) < DROP || Math.abs(d) > 16 || !free(o) || !free(q)) continue; if (d > 0) add(a, b, o, q); else add(b, a, q, o); } }
  const ends = new Set(); for (const l of open.values()) for (const e of l) ends.add(e.to); const starts = [...open.values()].flat().sort((a, b) => ends.has(a.from) - ends.has(b.from)), out = [], snaps = mapped.map(([a, b]) => ({ a, b, l: dist(a, b), on: [] })).filter(m => m.l > .3);
  for (const s of starts) { if (s.used) continue; const run = [s]; s.used = true; for (let e = s; ;) { e = (open.get(e.to) || []).find(q => !q.used); if (!e) break; e.used = true; run.push(e); }
    if (run.length * C < LEAST) continue; const pts = [spot(run[0].from), ...run.map(e => spot(e.to))]; pts.forEach((p, i) => { p.i = i; });
    // what lies along a wall of the map goes to that wall
    run.forEach(e => { const a = spot(e.from), b = spot(e.to), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let best = NEAR; for (const w of snaps) { const u = (w.b[0] - w.a[0]) / w.l, v = (w.b[1] - w.a[1]) / w.l, t = (m[0] - w.a[0]) * u + (m[1] - w.a[1]) * v, c = Math.max(0, Math.min(w.l, t)), d = Math.hypot(m[0] - w.a[0] - c * u, m[1] - w.a[1] - c * v); if (d < best) { best = d; e.snap = w; e.t = c; } } if (e.snap) e.snap.on.push(e); });
    const far = Math.max(1.1, C * 1.3), loop = dist(pts[0], pts.at(-1)) < .01, half = pts.length >> 1, line = loop ? [...straight(pts.slice(0, half + 1), far).slice(0, -1), ...straight(pts.slice(half), far)] : straight(pts, far);
    for (let k = 1; k < line.length; k++) { const a = line[k - 1], b = line[k], own = run.slice(a.i, b.i), l = dist(a, b); if (l < .4 || !own.length || own.filter(e => e.snap).length > own.length * .5) continue; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (walls.some(w => { const u = w.b[0] - w.a[0], v = w.b[1] - w.a[1], t = Math.max(0, Math.min(1, ((m[0] - w.a[0]) * u + (m[1] - w.a[1]) * v) / (u * u + v * v || 1))); return Math.hypot(m[0] - w.a[0] - t * u, m[1] - w.a[1] - t * v) < 1.4; })) continue;
      out.push({ a: [a[0], a[1]], b: [b[0], b[1]], top: mid(own.map(e => e.top)), low: Math.min(...own.map(e => e.low)), n: own.length, thick: C * 1.3 + .35, high: 1 }); } }
  // the stretches of each wall of the map that hold ground; short gaps in between are closed
  for (const w of snaps) { w.on.sort((p, q) => p.t - q.t); const at = t => [w.a[0] + (w.b[0] - w.a[0]) * t / w.l, w.a[1] + (w.b[1] - w.a[1]) * t / w.l]; let run = []; const end = () => { if (run.length > 1 || (run.length && w.l < 1.5)) { const t0 = Math.max(0, run[0].t - 1), t1 = Math.min(w.l, run.at(-1).t + 1); out.push({ a: at(t0), b: at(t1), top: mid(run.map(e => e.top)), low: Math.min(...run.map(e => e.low)), n: run.length, thick: C * 1.3 + .35, map: true, high: Math.sign(run.reduce((s, e) => { const a = spot(e.from), b = spot(e.to); return s + (b[0] - a[0]) * (w.b[0] - w.a[0]) + (b[1] - a[1]) * (w.b[1] - w.a[1]); }, 0)) || 1 }); } run = []; };
    for (const e of w.on) { if (run.length && e.t - run.at(-1).t > 2.5) end(); run.push(e); } end(); }
  return out;
}

// Brings the ground right up to both faces of such a wall, so that no teeth of the grid stick out. grids: the heights to change, the first one is read
export function trimEdges(walls, grids, { N, C, HALF, inHouse }) {
  const G = grids[0], REACH = 1.8, col = x => Math.floor((x + HALF) / C); let n = 0;
  for (const w of walls) { const l = dist(w.a, w.b), u = (w.b[0] - w.a[0]) / l, v = (w.b[1] - w.a[1]) / l; if (l < .4) continue;
    for (let j = Math.max(1, col(Math.min(w.a[1], w.b[1]) - REACH)); j <= Math.min(N - 2, col(Math.max(w.a[1], w.b[1]) + REACH)); j++) for (let i = Math.max(1, col(Math.min(w.a[0], w.b[0]) - REACH)); i <= Math.min(N - 2, col(Math.max(w.a[0], w.b[0]) + REACH)); i++) {
      const x = (i + .5) * C - HALF, y = (j + .5) * C - HALF, t = (x - w.a[0]) * u + (y - w.a[1]) * v, side = ((y - w.a[1]) * u - (x - w.a[0]) * v) * w.high, o = j * N + i; if (t < 0 || t > l || Math.abs(side) > REACH || inHouse(x, y)) continue;
      const z = G[o], to = side > -C * 1.3 ? w.top : w.low; /* the drawn ground averages neighbours: it may only fall behind the wall, down in the yard, where nobody looks */ if (z < w.low - .3 || z > w.top + .3 || Math.abs(z - to) < .35) continue; for (const g of grids) g[o] += to - z; n++; } }
  return n;
}
