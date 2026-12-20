// Puts the lists of two places together: what stands in the region comes from the new one, everything else stays. Nothing may be there twice, nothing may be cut in half, and no street may end at the border.
import { area, boxOf, cutLine, inside, middle } from './frame.js';

const near = (a, b, d) => Math.abs(a[0] - b[0]) <= d && Math.abs(a[1] - b[1]) <= d && Math.hypot(a[0] - b[0], a[1] - b[1]) <= d, r2 = v => Math.round(v * 100) / 100, spot = o => Array.isArray(o) ? o : o.p ? o.p : [o.x, o.y];
class Cells { constructor(s) { this.s = s; this.m = new Map(); } k(x, y) { return Math.floor(x / this.s) * 1000003 + Math.floor(y / this.s); } add(x, y, o) { const k = this.k(x, y); (this.m.get(k) || this.m.set(k, []).get(k)).push(o); } *at(x, y, r = 1) { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const l = this.m.get(this.k(x + i * this.s, y + j * this.s)); if (l) yield* l; } } }

// Buildings of several parts stay together: wings, towers and upper storeys name the building they belong to
export function groupsOf(houses) {
  const by = new Map(); for (const h of houses) { const k = String(h.of ?? h.id); (by.get(k) || by.set(k, []).get(k)).push(h); }
  return [...by].map(([id, list]) => { const low = list.filter(h => !h.low && !h.part), body = low.length ? low : list; let A = 0, x = 0, y = 0; for (const h of body) { const a = area(h.p) + .01, m = middle(h.p); A += a; x += m[0] * a; y += m[1] * a; } return { id, list, body, A, m: [x / A, y / A], box: boxOf(list.flatMap(h => h.p)), osm: list.map(h => h.osm).find(Boolean) }; });
}
// How much of the smaller one of two buildings stands on the other, 0 to 1
export function shared(a, b) {
  if (a.box[0] >= b.box[2] || b.box[0] >= a.box[2] || a.box[1] >= b.box[3] || b.box[1] >= a.box[3]) return 0; const [s, l] = a.A <= b.A ? [a, b] : [b, a]; let n = 0, hit = 0; const [x0, y0, x1, y1] = s.box, Q = 12;
  for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const x = x0 + (i + .5) / Q * (x1 - x0), y = y0 + (j + .5) / Q * (y1 - y0); if (!s.body.some(h => inside(x, y, h.p))) continue; n++; if (l.body.some(h => inside(x, y, h.p))) hit++; } return n ? hit / n : 0;
}
const gridOf = list => { const c = new Cells(40); for (const g of list) for (let y = Math.floor(g.box[1] / 40); y <= Math.floor(g.box[3] / 40); y++) for (let x = Math.floor(g.box[0] / 40); x <= Math.floor(g.box[2] / 40); x++) c.add(x * 40 + 1, y * 40 + 1, g); return c; };
const touching = function* (c, g) { const seen = new Set(); for (let y = Math.floor(g.box[1] / 40); y <= Math.floor(g.box[3] / 40); y++) for (let x = Math.floor(g.box[0] / 40); x <= Math.floor(g.box[2] / 40); x++) for (const o of c.at(x * 40 + 1, y * 40 + 1, 0)) if (!seen.has(o)) { seen.add(o); yield o; } };
const LAP = .2;
// old, add: lists of houses in the same metres. region: where the new ones count. only: just these buildings are new, everything else stays.
// Answers the houses, and which group came from where
export function mergeHouses(old, add, region, only = false) {
  const O = groupsOf(old), N = groupsOf(add), names = new Set(), count = { kept: 0, replaced: 0, added: 0 }; let take, keep; const clash = (grid, g) => { for (const o of touching(grid, g)) if ((g.osm && g.osm === o.osm && shared(g, o) > .02) || shared(g, o) > LAP) return true; return false; };
  if (only) { // the same building in an older form goes. What else stood on the same spot before, such as a hall over a kiosk, stays; only a building nobody knew pushes others away
    take = N; const grid = gridOf(O), gone = new Set(), alike = (g, o) => (g.osm && g.osm === o.osm) || (shared(g, o) > .6 && Math.max(g.A, o.A) < 1.7 * Math.min(g.A, o.A)); for (const g of N) { const on = [...touching(grid, g)].filter(o => (g.osm && g.osm === o.osm && shared(g, o) > .02) || shared(g, o) > LAP), twin = on.filter(o => shared(g, o) > .9 && Math.max(g.A, o.A) < 1.1 * Math.min(g.A, o.A)), same = twin.length ? [twin.find(o => o.id === g.id) || twin[0]] : on.filter(o => alike(g, o)); for (const o of same.length ? same : on) gone.add(o); } keep = O.filter(g => !gone.has(g));
  } else {
    take = N.filter(g => region.has(...g.m)); keep = O.filter(g => !region.has(...g.m)); // a building on the border belongs to the side its middle is on
    { const grid = gridOf(take); keep = keep.filter(g => !clash(grid, g)); } // both sides claim it, because their outlines differ: the new one stays
    const crosses = g => region.far(...g.m) > -80 && g.list.some(h => h.p.some(p => region.has(...p))) && g.list.some(h => h.p.some(p => !region.has(...p))), here = gridOf([...take, ...keep]), mine = new Set(take), fresh = new Set(N); // neither side claims it: whoever has it gives it
    for (const g of [...N.filter(g => !mine.has(g) && crosses(g)), ...O.filter(g => region.has(...g.m) && crosses(g))]) if (!clash(here, g)) { (fresh.has(g) ? take : keep).push(g); for (let y = Math.floor(g.box[1] / 40); y <= Math.floor(g.box[3] / 40); y++) for (let x = Math.floor(g.box[0] / 40); x <= Math.floor(g.box[2] / 40); x++) here.add(x * 40 + 1, y * 40 + 1, g); }
  }
  count.kept = keep.length; count.added = take.length; count.replaced = O.length - keep.length; const ids = new Set(keep.flatMap(g => g.list.map(h => h.id))), oldNames = new Set(keep.map(g => g.id)), moved = new Map(), out = keep.flatMap(g => g.list);
  for (const g of take) { // two different buildings may carry the same number
    const map = new Map(); for (const h of g.list) { let id = h.id; while (ids.has(id)) id = typeof id === 'number' ? (id + 7919) % 9007199254740881 : id + 'x'; ids.add(id); map.set(h.id, id); } let of = null; if (oldNames.has(g.id) || names.has(g.id)) { of = g.list.find(h => h.of === undefined)?.id; of = of !== undefined && of !== null ? map.get(of) : g.list[0].of + 7919; while (oldNames.has(String(of)) || names.has(String(of))) of += 7919; }
    names.add(String(of ?? g.id)); if (of !== null) moved.set(g.id, of); for (const h of g.list) { const id = map.get(h.id); out.push(id === h.id && (of === null || h.of === undefined) ? h : { ...h, id, ...(h.of !== undefined && of !== null ? { of } : {}) }); }
  } return { houses: out, count, kept: oldNames, taken: new Set(take.map(g => g.id)), moved };
}
// Windows read from pictures, kept by the number of their building
export function mergeFronts(old, add, r) {
  if (!old && !add) return null; const fronts = {}; if (old) for (const [k, f] of Object.entries(old.fronts || {})) if (r.kept.has(String(f.of))) fronts[k] = f; if (add) for (const [k, f] of Object.entries(add.fronts || {})) { if (!r.taken.has(String(f.of))) continue; const of = r.moved.get(String(f.of)) ?? f.of; let n = r.moved.has(String(f.of)) ? k.replace(String(f.of), of) : k; while (n in fronts) n += 'n'; fronts[n] = of === f.of ? f : { ...f, of }; }
  const both = (a, b) => a && b && a !== b && !a.includes(b) ? `${a}; ${b}` : a || b; return Object.keys(fronts).length ? { ...(add || {}), ...(old || {}), licence: both(old?.licence, add?.licence), source: both(old?.source, add?.source), ...(old?.people || add?.people ? { people: [...new Set([...(old?.people || []), ...(add?.people || [])])] } : {}), fronts } : null;
}
// Trees, cars, lamps: single spots. room: closer than this it is the same thing. taken: is this spot inside a building now?
export function mergeSpots(old, add, region, room, taken = null, same = () => true) {
  const ok = o => !taken || !taken(...spot(o)), keep = (old || []).filter(o => !region.has(...spot(o))), c = new Cells(Math.max(1, room)), out = [...keep.filter(o => region.far(...spot(o)) < -40 || ok(o))]; for (const o of keep) if (region.far(...spot(o)) > -room - 1) c.add(...spot(o), o);
  for (const o of add || []) { const p = spot(o); if (!region.has(...p) || (region.far(...p) < 40 && !ok(o))) continue; if (region.far(...p) < room + 1 && [...c.at(...p)].some(q => near(p, spot(q), room) && same(o, q))) continue; out.push(o); } return out;
}
const way = (p, end) => { const a = end ? p.at(-2) : p[1], b = end ? p.at(-1) : p[0], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }; // where a line is heading at its end
// Streets and paths are cut at the border, and the halves are joined where they go on on the other side
export function mergeLines(old, add, region, join = true) {
  const part = (l, want) => (l || []).flatMap(r => { const b = boxOf(r.p), B = region.box; if (b[2] < B[0] || b[0] > B[2] || b[3] < B[1] || b[1] > B[3]) return want ? [] : [{ r, p: r.p, cut: [false, false] }]; const q = cutLine(r.p, region, want); return q.length === 1 && q[0].p.length === r.p.length && !q[0].cut[0] && !q[0].cut[1] ? [{ r, p: r.p, cut: q[0].cut }] : q.map(x => ({ r, ...x })); });
  const A = part(old, false), B = part(add, true); if (join) {
    const ends = []; for (const a of A) for (const e of [0, 1]) if (a.cut[e]) ends.push([a, e]);
    for (const b of B) for (const e of [0, 1]) { if (b.gone || !b.cut[e]) continue; let best = null; const q = b.p.at(e ? -1 : 0), w = way(b.p, e); for (const x of ends) { const [a, f] = x; if (a.gone || !a.cut[f] || a.r.t !== b.r.t || a.r.f !== b.r.f || !!a.r.over !== !!b.r.over || (a.r.n && b.r.n && a.r.n !== b.r.n)) continue; const p = a.p.at(f ? -1 : 0), d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d > 2.5) continue; const v = way(a.p, f), turn = v[0] * w[0] + v[1] * w[1]; if (turn > -.7) continue; if (!best || d < best.d) best = { d, a, f }; }
      if (!best) continue; const { a, f } = best, one = f ? a.p : [...a.p].reverse(), two = e ? [...b.p].reverse() : b.p, m = [r2((one.at(-1)[0] + two[0][0]) / 2), r2((one.at(-1)[1] + two[0][1]) / 2)], u = one.at(-2), v = two[1], t = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1, off = Math.abs((m[0] - u[0]) * (v[1] - u[1]) - (m[1] - u[1]) * (v[0] - u[0])) / t, p = [...one.slice(0, -1), ...(off > .15 ? [m] : []), ...two.slice(1)];
      // the joined line keeps the direction of the old half, since lanes and one-way streets depend on it
      const other = a.cut[f ? 0 : 1], own = b.cut[e ? 0 : 1]; a.gone = true; const whole = { r: { ...b.r, ...a.r }, p: f ? p : [...p].reverse(), cut: f ? [other, own] : [own, other] }; b.gone = true; B.push(whole); for (const g of [0, 1]) if (whole.cut[g]) ends.push([whole, g]);
    }
  } return [...A, ...B].filter(x => !x.gone).map(x => x.p === x.r.p ? x.r : { ...x.r, p: x.p.map(q => [r2(q[0]), r2(q[1])]) });
}
// Parks, courts, pieces of paving: one that both have is taken from the new place, and one that only one side has stays whole where its middle is
export function mergeAreas(old, add, region, same = (a, b) => a.k === b.k && a.t === b.t) {
  const wrap = l => (l || []).map(o => ({ o, A: area(o.p), m: middle(o.p), box: boxOf(o.p), body: [o], list: [o] })), O = wrap(old), N = wrap(add), cross = g => { let i = false, u = false; for (const p of g.o.p) region.has(...p) ? i = true : u = true; return i && u; };
  const take = N.filter(g => region.has(...g.m)), keep = O.filter(g => !region.has(...g.m)), grid = gridOf(take), kept = keep.filter(g => { if (region.far(...g.m) < -400 || !(g.box[0] < region.box[2] && g.box[2] > region.box[0] && g.box[1] < region.box[3] && g.box[3] > region.box[1])) return true; for (const q of touching(grid, g)) if (same(g.o, q.o) && shared(g, q) > .5) return false; return true; });
  const here = gridOf([...take, ...kept]), extra = [...N.filter(g => !region.has(...g.m) && cross(g)), ...O.filter(g => region.has(...g.m) && cross(g))].filter(g => { for (const q of touching(here, g)) if (same(g.o, q.o) && shared(g, q) > .5) return false; here.add(...g.m, g); return true; }); return [...kept, ...take, ...extra].map(g => g.o);
}
// Where streets meet. Both places know their own crossings by number of street and corner; those numbers are new now, so every crossing looks for its corners again
export function mergeJoints(old, add, region, roads) {
  const spots = [...(old || []).filter(j => !region.has(...j.p)), ...(add || []).filter(j => region.has(...j.p))], c = new Cells(4); roads.forEach((r, i) => r.p.forEach((p, k) => c.add(p[0], p[1], [i, k, p]))); const out = [];
  for (const j of spots) { const a = []; for (const [i, k, p] of c.at(...j.p)) if (near(p, j.p, .12) && !a.some(q => q[0] === i && Math.abs(q[1] - k) < 2)) a.push([i, k]); if (a.length) out.push({ ...j, a: a.sort((p, q) => p[0] - q[0] || p[1] - q[1]) }); } return out;
}
// Boxes that were scanned by laser, without the part another place covers now
export function cutBoxes(boxes, [a, b, c, d]) { return (boxes || []).flatMap(([x0, y0, x1, y1]) => x1 <= a || x0 >= c || y1 <= b || y0 >= d ? [[x0, y0, x1, y1]] : [[x0, y0, x1, Math.min(y1, b)], [x0, Math.max(y0, d), x1, y1], [x0, Math.max(y0, b), Math.min(x1, a), Math.min(y1, d)], [Math.max(x0, c), Math.max(y0, b), x1, Math.min(y1, d)]].filter(q => q[2] - q[0] > .5 && q[3] - q[1] > .5)); }
export function mergeDetails(old, add, region, taken) {
  if (!old && !add) return null; const a = old || {}, b = add || {}, roads = mergeLines(a.roads, b.roads, region), out = { ...b, ...a, roads, foot: mergeLines(a.foot, b.foot, region), joints: mergeJoints(a.joints, b.joints, region, roads), lines: mergeLines(a.lines, b.lines, region), areas: mergeAreas(a.areas, b.areas, region), points: mergeSpots(a.points, b.points, region, .6, null, (x, y) => x.k === y.k), trees: mergeSpots(a.trees, b.trees, region, 1.2, taken) };
  for (const k of ['shops', 'play', 'towers', 'doors', 'listed']) if (a[k] || b[k]) out[k] = mergeSpots(a[k], b[k], region, .5, null, (x, y) => x.k === y.k && x.n === y.n);
  // Surveyed paving fits its neighbours exactly, so each piece stays whole. Where only one of two places has it, all streets are drawn from their widths
  if ((a.shapes || !old) && (b.shapes || !add)) out.shapes = mergeAreas(a.shapes, b.shapes, region); else delete out.shapes;
  return out;
}
