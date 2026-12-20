// Roofs from the laser, tidied when a place opens, so places built before are put right too. Works the same anywhere: nothing here knows a place.
// laser(x, y) is the height of the highest thing the laser saw there.
const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const mid = l => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1]; }, pct = (s, f) => s[Math.min(s.length - 1, Math.floor(s.length * f))];
const planeAt = (r, q) => r.k === 'flat' ? r.z : r.z + r.gx * q[0] + r.gy * q[1];
// the laser heights inside an outline, every half metre, sorted
const heights = (h, laser) => { const xs = h.p.map(q => q[0]), ys = h.p.map(q => q[1]), L = []; for (let x = Math.min(...xs) + .25; x < Math.max(...xs); x += .5) for (let y = Math.min(...ys) + .25; y < Math.max(...ys); y += .5) if (inside(h.p, x, y)) { const v = laser(x, y); if (Number.isFinite(v)) L.push(v); } return L.sort((a, b) => a - b); };

// Roof pieces the laser fit got wrong, and laser dormers that stand in the air.
// - A sloping piece that reaches 1.5 m above or below what the laser saw inside it, or that is small (under 25 m²), steeper than 50 degrees and more than 2.5 m high in a building whose other pieces are mostly gentle (a steep
//   side of a mansard or a wall cut off as a piece of its own, which stands up as a spike with a tall wall under it) (a plane fitted to a few points runs away at its corners, and shows as a spike):
//   it becomes flat, at the middle of the laser heights inside it.
// - A piece too small to fit a slope to (under 4 square metres of laser) takes the roof of the piece of the same building it shares the longest edge with,
//   where that roof passes within 1.2 m of what the laser saw over it; otherwise it becomes flat at the laser's middle height.
// - A dormer found by the laser whose foot is 0.6 m or more off the roof under it, above or below, is left out.
// Each piece changed is marked h.tidied, with what it was in h.tidied.was. Answers the counts
export function tidyRoofs(houses, laser) {
  const count = { spikes: 0, small: 0, dormers: 0 }; if (!laser) return count; const by = new Map(), key = q => `${Math.round(q[0] * 10)},${Math.round(q[1] * 10)}`;
  for (const h of houses) { const k = String(h.of ?? h.id); (by.get(k) || by.set(k, []).get(k)).push(h); }
  const gentle = h => mid((by.get(String(h.of ?? h.id)) || [h]).map(o => o.roof?.k === 'plane' ? Math.hypot(o.roof.gx, o.roof.gy) : o.roof?.k === 'flat' ? 0 : 1)) < .6; /* most of its building is flat or gently sloped */
  for (const h of houses) {
    if (h.roof?.k !== 'plane' || h.fitted || h.p.length < 3) continue; const L = heights(h, laser); if (!L.length) continue; const zs = h.p.map(q => planeAt(h.roof, q)), m = mid(L);
    if (L.length < 16) { /* too small to fit a slope to */ const mine = new Set(h.p.map(key)); let best = null, run = 0; for (const o of by.get(String(h.of ?? h.id)) || []) { if (o === h || !/^(flat|plane)$/.test(o.roof?.k)) continue; const n = o.p.filter(q => mine.has(key(q))).length; if (n >= 2 && n > run) { run = n; best = o; } }
      const ok = best && Math.abs(mid(h.p.map(q => planeAt(best.roof, q))) - m) < 1.2; h.tidied = { was: h.roof, why: 'small' }; h.roof = ok ? { ...best.roof } : { k: 'flat', z: +m.toFixed(2), e: h.roof.e }; count.small++; continue; }
    if (Math.max(...zs) - pct(L, .95) > 1.5 || pct(L, .05) - Math.min(...zs) > 1.5 || Math.hypot(h.roof.gx, h.roof.gy) > 1.2 && Math.max(...zs) - Math.min(...zs) > 2.5 && L.length < 100 && gentle(h)) { h.tidied = { was: h.roof, why: 'spike' }; h.roof = { k: 'flat', z: +m.toFixed(2), e: h.roof.e }; count.spikes++; }
  }
  // which houses hold a point, by a 10 m grid
  const grid = new Map(), cellOf = (x, y) => `${Math.floor(x / 10)},${Math.floor(y / 10)}`; for (const h of houses) { const xs = h.p.map(q => q[0]), ys = h.p.map(q => q[1]); for (let i = Math.floor(Math.min(...xs) / 10); i <= Math.floor(Math.max(...xs) / 10); i++) for (let j = Math.floor(Math.min(...ys) / 10); j <= Math.floor(Math.max(...ys) / 10); j++) { const k = `${i},${j}`; (grid.get(k) || grid.set(k, []).get(k)).push(h); } }
  const holds = (x, y, z) => (grid.get(cellOf(x, y)) || []).some(o => inside(o.p, x, y) && (!/^(flat|plane)$/.test(o.roof?.k) || planeAt(o.roof, [x, y]) > z - 1));
  // a dormer or box from the laser must stand on a roof at four of its five points (corners and middle): one hanging out over a street, a courtyard or a lower roof
  // was measured across an edge, and is left out; so is a dormer wider than 3.5 m, or one whose window looks out over a drop of a metre or more just in front of it
  for (const h of houses) if (h.gear?.length) { const keep = h.gear.filter(q => { if (!/^(dormer|other|box)$/.test(q[0])) return true; const [, x, y, l, w, a, z0] = q, ux = Math.cos(a), uy = Math.sin(a); let n = 0; for (const [s, t] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) n += holds(x + ux * l * s - uy * w * t * .9, y + uy * l * s + ux * w * t * .9, z0) ? 1 : 0; return n >= 4 && (q[0] !== 'dormer' || w <= 1.75 && holds(x + ux * (l + .8), y + uy * (l + .8), z0)); }); count.hanging = (count.hanging || 0) + h.gear.length - keep.length; h.gear = keep; }
  for (const h of houses) if (h.gear?.length) { const keep = h.gear.filter(q => { if (q[0] !== 'dormer' || !/^(flat|plane)$/.test(h.roof?.k)) return true; const r = planeAt(h.roof, [q[1], q[2]]); return Math.abs(q[6] - r) < .6 || (q[6] < r && q[7] > r + .3); }); count.dormers += h.gear.length - keep.length; h.gear = keep; }
  Object.assign(count, evenRoofs(houses, by, key));
  return count;
}

// Neighbouring roof pieces of one building that the laser fit gave slightly different slopes: along a terrace each house got a plane of its own, so the
// roof went up and down in a saw-tooth with wall triangles poking out between. Pieces whose slopes differ by less than 8 degrees in each direction and
// whose roofs meet within 0.5 m along the edge they share become one plane (the area-weighted mean slope, at the mean height of their corners), if no corner
// moves more than 0.6 m. Then pieces that slope the other way and meet at a ridge or valley a little apart (under 1 m) are both moved half way, so they meet.
// A sliver (under 0.8 m wide on average) takes the roof of the neighbour it shares the longest edge with. Answers the counts
export function evenRoofs(houses, by, key) {
  const count = { evened: 0, ridges: 0, slivers: 0 }, area = P => Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2), round = r => ({ ...r, gx: +r.gx.toFixed(4), gy: +r.gy.toFixed(4), z: +r.z.toFixed(4) });
  const plane = h => h.roof?.k === 'plane' && !h.band && !h.fitted, shared = (a, b) => { const m = new Set(a.p.map(key)); return b.p.filter(q => m.has(key(q))); };
  for (const list of by.values()) {
    if (list.length < 2) continue; const P = list.filter(plane); if (P.length < 2) continue; const pairs = []; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const e = shared(P[i], P[j]); if (e.length >= 2) pairs.push([P[i], P[j], e]); }
    // slivers first: a piece a metre or less wide is a seam of the fit, not a roof of its own
    for (const h of P) { const A = area(h.p), L = h.p.reduce((s, p, i) => { const q = h.p[(i + 1) % h.p.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0); if (A / L * 2 >= .8 || A > 40) continue; let best = null, run = 0; for (const [a, b, e] of pairs) { const o = a === h ? b : b === h ? a : null; if (o && e.length > run) { run = e.length; best = o; } } if (best && Math.abs(mid(h.p.map(q => planeAt(best.roof, q))) - mid(h.p.map(q => planeAt(h.roof, q)))) < 1.2) { h.tidied ||= { was: h.roof, why: 'sliver' }; h.roof = { ...best.roof }; count.slivers++; } }
    // the same slope: one plane
    const up = new Map(P.map(h => [h, h])), root = h => { while (up.get(h) !== h) h = up.get(h); return h; };
    for (const [a, b, e] of pairs) { const ra = a.roof, rb = b.roof; if (Math.abs(ra.gx - rb.gx) > .14 || Math.abs(ra.gy - rb.gy) > .14 || Math.hypot(ra.gx, ra.gy) < .05) continue; if (Math.max(...e.map(q => Math.abs(planeAt(ra, q) - planeAt(rb, q)))) > .5) continue; up.set(root(a), root(b)); }
    const groups = new Map(); for (const h of P) { const r = root(h); (groups.get(r) || groups.set(r, []).get(r)).push(h); }
    for (const g of groups.values()) { if (g.length < 2) continue; let W = 0, gx = 0, gy = 0; for (const h of g) { const A = area(h.p); W += A; gx += h.roof.gx * A; gy += h.roof.gy * A; } gx /= W; gy /= W; const C = g.flatMap(h => h.p.map(q => [q, planeAt(h.roof, q)])), z = C.reduce((s, [q, v]) => s + v - gx * q[0] - gy * q[1], 0) / C.length, r = round({ ...g[0].roof, gx, gy, z }); if (C.some(([q, v]) => Math.abs(planeAt(r, q) - v) > .6)) continue; for (const h of g) { h.tidied ||= { was: h.roof, why: 'evened' }; h.roof = r; count.evened++; } } /* one roof object: the pieces stay one plane below */
    // a ridge or a valley: two pieces that slope away from (or towards) each other meet along their shared edge
    const met = new Set(); for (const [a, b, e] of pairs) { if (met.has(a.roof) || met.has(b.roof) || a.roof === b.roof) continue; if (a.roof.gx * b.roof.gx + a.roof.gy * b.roof.gy >= 0 || Math.hypot(a.roof.gx, a.roof.gy) < .1 || Math.hypot(b.roof.gx, b.roof.gy) < .1) continue; const d = e.reduce((s, q) => s + planeAt(a.roof, q) - planeAt(b.roof, q), 0) / e.length; if (Math.abs(d) < .05 || Math.abs(d) > 1) continue; const A = list.filter(o => o.roof === a.roof), B = list.filter(o => o.roof === b.roof), ra = round({ ...a.roof, z: a.roof.z - d / 2 }), rb = round({ ...b.roof, z: b.roof.z + d / 2 }); for (const h of A.length ? A : [a]) { h.tidied ||= { was: h.roof, why: 'ridge' }; h.roof = ra; } for (const h of B.length ? B : [b]) { h.tidied ||= { was: h.roof, why: 'ridge' }; h.roof = rb; } met.add(ra); met.add(rb); count.ridges++; }
  }
  return count;
}

// A mansard band from the laser alone, for street walls that no photo shows. From the street the laser profile in from such a wall is: the street, the wall, then
// a steep part (1.5 to 3.5 m up, over 1 to 1.5 m in), then a roof that keeps rising gently (between 0.15 and 0.9 m up for each metre in) for at least 2 m and 0.4 m up;
// a roof that only rises gently from the wall is a plain pitched roof, not a mansard; where the roof piece
// drawn there is flat or one plane that stays 1.5 m or more above the laser at the wall, the fit missed that slope. The band is drawn as the laser saw it: from the
// height at the wall up the measured slopes to the top (a steep part narrower than the laser can see is not drawn). Marked from: 'laser'.
// Walls that a photo band already covers are left alone. Answers the counts
export function laserBands(houses, laser) {
  const count = { bands: 0, pieces: 0, why: {} }, no = w => { count.why[w] = (count.why[w] || 0) + 1; }; if (!laser) return count; const by = new Map(); for (const h of houses) { const k = String(h.of ?? h.id); (by.get(k) || by.set(k, []).get(k)).push(h); }
  for (const [, pieces] of by) {
    const flat = pieces.filter(h => /^(flat|plane)$/.test(h.roof?.k) && !h.fitted); if (!flat.length) continue;
    for (const h of flat) h.p.forEach((a, i) => {
      const b = h.p[(i + 1) % h.p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 4 || !h.walls?.[i]) return; let ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      let o = a; if (!inside(h.p, m[0] + uy * .6, m[1] - ux * .6)) { o = b; ux = -ux; uy = -uy; } /* so that d = (p - o) x u grows into the house */
      if (pieces.some(p => p.band?.some(x => x.segs.some(s => Math.hypot((s[0] + s[2]) / 2 - m[0], (s[1] + s[3]) / 2 - m[1]) < Math.max(2, L / 2))))) return; /* a photo band is here */
      const zAt = d => mid([.2, .35, .5, .65, .8].map(t => laser(o[0] + ux * L * t + uy * d, o[1] + uy * L * t - ux * d)).filter(Number.isFinite)), P = []; for (let d = -1.25; d <= 9.5; d += .5) P.push([d, zAt(d)]);
      const street = P[0][1], e = P.findIndex(q => q[0] >= .25), we = P[e][1]; if (!(we - street > 5)) return no('no wall over a street'); /* no wall standing over a street here */
      let k = e; while (k < e + 3 && k + 1 < P.length && P[k + 1][1] - P[k][1] >= .45) k++; /* a steep part the laser can just see, up to 1.5 m in */ if (P[k][1] - we > 3.5) return no('a higher part, not a mansard'); if (k - e < 2 || P[k][1] - we < 1.5) return no('no steep part: a plain pitched roof'); /* steep over two laser steps at least, so one blurred edge does not count */ let j = k; while (j + 1 < P.length && P[j + 1][1] - P[j][1] > .07 && P[j + 1][1] - P[j][1] < .45) j++; const run = P[j][0] - P[k][0], rise = P[j][1] - P[k][1]; if (run < 2 || rise < .4) return no('no gentle rise'); /* no gentle rise in from the wall */
      if (j + 1 < P.length && P[j + 1][1] - P[j][1] > .45) return no('climbs on steeply'); /* it keeps climbing steeply: a higher part behind, not a roof */
      const c = [o[0] + ux * L * .5 + uy * .25, o[1] + uy * L * .5 - ux * .25], roofHere = Math.min(...flat.filter(p => inside(p.p, ...c)).map(p => planeAt(p.roof, c))); if (!(roofHere - we > 1.5)) return no('roof already follows'); /* the roof drawn there already follows the laser */
      const band = { p: [o[0], o[1]], ux, uy, segs: [[a[0], a[1], b[0], b[1]]], prof: [[0, +we.toFixed(2)], ...(k > e ? [[+(P[k][0] - P[e][0] + .25).toFixed(2), +P[k][1].toFixed(2)]] : []), [+(P[j][0] - P[e][0] + .25).toFixed(2), +P[j][1].toFixed(2)]], of: h.of ?? h.id, from: 'laser' }; let used = 0;
      for (const p of flat) { if (!p.p.some(q => { const u = (q[0] - o[0]) * ux + (q[1] - o[1]) * uy, d = (q[0] - o[0]) * uy - (q[1] - o[1]) * ux; return u > -1 && u < L + 1 && d > -1 && d < band.prof.at(-1)[0] + .3; })) continue; (p.band ||= []).push(band); p.laserRoof = 1; used++; }
      if (used) { count.bands++; count.pieces += used; }
    });
  }
  return count;
}
