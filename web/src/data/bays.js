// Bays and other parts that stand out from a front, as the laser saw them. A map draws most buildings as a plain outline and leaves these out; from above, the roof of a bay
// reaches further out than the eaves beside it. Where the surface stays as high as the eaves for half a metre or more past the wall, between two places where it does not, the outline gets that shape.
// How far down a bay goes cannot be seen from above: it is drawn down to the ground.
// What stands over the road, or over more than half a metre of the pavement, is no bay but a tree, a sign or an outline that lies a little off: it goes again once the streets are known. Answers how many
export function clearBays(D, st) {
  const over = p => p.some(([x, y]) => { const q = st.at(x, y); return q.R < .4 || q.P < -.5 && q.F > -.1; }); let n = 0;
  for (const h of D.houses) if (h.bayAt) { for (const k of [...h.bayAt].reverse()) if (over(h.p.slice(k + 1, k + 3)) && !over([h.p[k], h.p[k + 3]].map(([x, y]) => [x, y]).filter(([x, y]) => st.at(x, y).R < 0))) { h.p.splice(k, 4); h.walls.splice(k, 4); h.bays--; n++; } delete h.bayAt; if (!h.bays) delete h.bays; }
  const before = D.houses.length; D.houses = D.houses.filter(h => !(h.bay && h.part && over(h.p.slice(1, 3)))); return n + before - D.houses.length;
}
const STEP = .25, FAR = 2.4, mid = l => [...l].sort((a, b) => a - b)[l.length >> 1];

// S: the surface. eaves(h, x, y): height of the roof above a point. least: the smallest depth this scan can show, in metres. Changes h.p and h.walls; answers what was found
export function findBays(houses, { S, N, C, HALF, houseAt, eaves, least = .5 }) {
  const count = { houses: 0, bays: 0, lower: 0, depth: 0 }, extra = [], at = (x, y) => { const i = (x + HALF) / C | 0, j = (y + HALF) / C | 0; return i < 1 || j < 1 || i >= N - 1 || j >= N - 1 ? NaN : S[j * N + i]; };
  houses.forEach((h, index) => {
    if (h.low || h.photo || h.boat || h.found || !/^(flat|gable|hip)$/.test(h.roof.k)) return; const P = [], T = []; let n = 0;
    h.p.forEach((a, i) => {
      P.push(a); T.push(h.walls[i]); const b = h.p[(i + 1) % h.p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!h.walls[i] || L < 4) return; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], v = [u[1], -u[0]], m = Math.floor(L / STEP), raw = [];
      for (let k = 0; k < m; k++) { const s = (k + .5) * L / m, x = a[0] + u[0] * s, y = a[1] + u[1] * s, e = eaves(h, x - v[0] * .3, y - v[1] * .3); let d = 0; if (e - h.g < 5) { raw.push(0); continue; } for (let t = .1; t <= FAR; t += .1) { const z = at(x + v[0] * t, y + v[1] * t), o = houseAt(x + v[0] * t, y + v[1] * t); if (!(Math.abs(z - e) < 1.1) || (o >= 0 && o !== index)) break; d = t; } raw.push(d); }
      lower(h, index, a, L, u, v, m, i);
      const reach = raw.map((_, k) => mid(raw.slice(Math.max(0, k - 2), k + 3))); if (reach.filter(d => d > FAR - .15).length > m * .3) return; // the outline itself is off, or the neighbour's roof goes on
      const base = [...reach].sort((p, q) => p - q)[m * .2 | 0], cut = base + Math.max(least, .45) * .7, runs = []; for (let k = 0; k < m;) { if (reach[k] < cut) { k++; continue; } let e = k; while (e < m && reach[e] >= cut) e++; runs.push([k, e]); k = e; }
      const good = runs.map(([k, e]) => { const top = [...reach.slice(k, e)].sort((p, q) => q - p), deep = top[top.length * .3 | 0] - base, full = []; for (let i = k; i < e; i++) if (reach[i] >= base + deep * .8) full.push(i); return { s0: k * L / m, s1: e * L / m, t0: full[0] * L / m, t1: (full.at(-1) + 1) * L / m, deep }; }).filter(r => r.s1 - r.s0 > 1.3 && r.s1 - r.s0 < 7 && r.deep >= least && r.deep < 2 && r.t1 - r.t0 > .7 && (r.s0 > .3 || r.s1 < L - .3));
      if (!good.length || good.reduce((s, r) => s + r.s1 - r.s0, 0) > L * .8) return;
      for (const r of good) { const out = (s, d) => [a[0] + u[0] * s + v[0] * d, a[1] + u[1] * s + v[1] * d].map(q => Math.round(q * 1000) / 1000), s0 = Math.max(.12, r.s0), s1 = Math.min(L - .12, r.s1), room = (s1 - s0) * .3, t0 = Math.min(s0 + room, Math.max(s0 + .02, r.t0)), t1 = Math.max(s1 - room, Math.min(s1 - .02, r.t1)); (h.bayAt ||= []).push(P.length); P.push(out(s0, 0), out(t0, r.deep), out(t1, r.deep), out(s1, 0)); T.push(h.walls[i], h.walls[i], h.walls[i], h.walls[i]); n++; count.depth += r.deep; } });
    if (n) { h.bays = n; h.outline = h.p; h.p = P; h.walls = T; count.houses++; count.bays += n; } });
  // A bay that ends below the eaves or under a gable has a roof of its own: it becomes a part of the house. A tree is told apart by its uneven top
  // On a high block that nobody lives in, and where one stands alone on a long wall, it is nearly always a tree or a thing on the roof edge (0.9.36)
  function lower(h, index, a, L, u, v, m, i) {
    const high = eaves(h, a[0], a[1]) - h.g, size = Math.abs(h.p.reduce((s, q, k) => { const r = h.p[(k + 1) % h.p.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2, found = []; if (high > 13 && !/^(residential|apartments|house|terrace|terraced|semidetached_house|detached|dormitory)?$/.test(h.use || '') || high > 22 || size > 1500) return;
    const raw = [], tops = []; for (let k = 0; k < m; k++) { const s = (k + .5) * L / m, x = a[0] + u[0] * s, y = a[1] + u[1] * s, e = eaves(h, x - v[0] * .3, y - v[1] * .3); let d = 0, last = NaN; const zs = []; for (let t = .3; t <= FAR; t += .1) { const z = at(x + v[0] * t, y + v[1] * t), o = houseAt(x + v[0] * t, y + v[1] * t); if (!(z > h.g + 3.4 && z < e - 1.1) || (last === last && Math.abs(z - last) > .7) || (o >= 0 && o !== index)) { if (t < .85 && !zs.length && !(z < h.g + 3.4)) continue; break; /* the edge of the roof above reaches out a little itself */ } last = z; zs.push(z); d = t; } raw.push(zs.length > 1 ? d : 0); tops.push(zs.length ? mid(zs) : NaN); }
    const reach = raw.map((_, k) => mid(raw.slice(Math.max(0, k - 2), k + 3))), runs = []; for (let k = 0; k < m;) { if (reach[k] < Math.max(least, .5)) { k++; continue; } let e = k; while (e < m && reach[e] >= Math.max(least, .5)) e++; runs.push([k, e]); k = e; }
    for (const [k, e] of runs) { const s0 = Math.max(.12, k * L / m), s1 = Math.min(L - .12, e * L / m), z = mid(tops.slice(k, e).filter(q => q === q)), same = tops.slice(k, e).filter(q => Math.abs(q - z) < .45).length / (e - k), deep = mid(reach.slice(k, e)); if (s1 - s0 < 1.4 || s1 - s0 > 6 || deep > 1.9 || same < .75 || !(z === z)) continue;
      const out = (s, d) => [a[0] + u[0] * s + v[0] * d, a[1] + u[1] * s + v[1] * d].map(q => Math.round(q * 1000) / 1000), slant = Math.min(deep * .6, (s1 - s0) * .28); found.push({ id: h.id + 1000003 * (i + 1) + k, p: [out(s0, -.05), out(s0 + slant, deep), out(s1 - slant, deep), out(s1, -.05)], walls: [2, 2, 2, 0], g: h.g, part: 1, bay: 1, body: { area: size, tall: high }, of: h.of ?? h.id, roof: { k: 'flat', z: +z.toFixed(2), e: h.roof.e }, rc: h.rc, use: h.use, colour: h.colour, colourWord: h.colourWord, material: h.material, front: h.front, wallAs: h.wallAs, near: h.near, usual: h.usual, floors: h.floors && Math.max(1, Math.round(h.floors * (z - h.g) / (eaves(h, ...out(s0, -.3)) - h.g))) }); }
    if (found.length === 1 && L > 24) return; extra.push(...found); count.lower += found.length;
  }
  houses.push(...extra); count.depth = count.bays ? +(count.depth / count.bays).toFixed(2) : 0; return count;
}
