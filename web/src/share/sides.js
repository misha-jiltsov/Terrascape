// The lists of a place (buildings, trees, streets ...) in the metres of another one, and one set of lists laid over another.
import { between, boxOf, inside, squareRegion } from './frame.js';
import { cutBoxes, mergeAreas, mergeDetails, mergeFronts, mergeHouses, mergeLines, mergeSpots } from './lists.js';
import { movers } from './move.js';

const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const ROADS = { motorway: 22, trunk: 15, primary: 10, secondary: 8.5, tertiary: 7.5, residential: 6, unclassified: 6, living_street: 6, service: 4, busway: 6, track: 3, rail: 3.2, raceway: 10, pier: 4 };
export const cropLines = (l, region) => mergeLines([], l, region, false), NONE = { houses: [], trees: [], cars: [], roads: [], bridges: [], parks: [], water: [], rivers: [], scanned: [], details: null, air: null, fronts: null };
export const treeRow = t => [t.x, t.y, t.h, t.r, ...(t.c || [96, 112, 70])];

// w: an open place (world.js). kind: 'land' or 'laser', the form that the new place has. lift: see movers()
export function listsOf(w, to, kind, lift) {
  const t = between(w.frame, to), m = movers(t, lift), D = w.D, scan = !w.wide, trees = scan ? D.trees : (D.trees || []).map(([x, y, h, r, ...c]) => ({ x, y, h, r, c: c.length === 3 ? c : undefined })), H = w.frame.half, box = b => b.map((v, i) => r2(v * t.s + (i % 2 ? t.ty : t.tx))), all = (x, f) => Object.fromEntries(Object.entries(x || {}).map(([k, q]) => [k, f(q)]));
  let houses = D.houses.map(m.house); if (scan && kind === 'land') houses = houses.map(h => ({ ...h, h: h.h ?? r2((h.roof.z ?? h.roof.r) - h.g), how: 'laser', scanned: 1 })); // the form that withLaser() in pipeline/land.mjs gives them
  const roads = scan && kind === 'land' ? w.town ? cropLines(w.town.roads, squareRegion(H)) : D.roads.map(r => ({ t: r.t, w: r.w || ROADS[r.t] || 1.8, p: r.p })) : D.roads || [], bridges = scan ? w.town ? cropLines(w.town.bridges, squareRegion(H)) : [] : D.bridges || [];
  return { houses, trees: trees.map(m.thing), cars: (scan ? w.cars || [] : D.cars || []).map(m.thing), roads: roads.map(m.thing), bridges: bridges.map(m.thing), parks: (D.parks || []).map(m.thing), water: (D.water || []).map(m.rings), rivers: scan ? w.town?.land?.json.rivers || [] : D.rivers || [], scanned: scan ? [box([-H, -H, H, H])] : (D.scanned || []).map(box),
    details: w.details && Object.fromEntries(Object.entries(w.details).map(([k, v]) => [k, k === 'trees' ? v.map(m.row) : Array.isArray(v) ? v.map(m.thing) : v])), air: w.air && { ...w.air, fronts: all(w.air.fronts, m.front) }, fronts: w.fronts && { ...w.fronts, fronts: all(w.fronts.fronts, m.front) } };
}
const coveredBy = houses => { const c = new Map(), S = 20; for (const h of houses) { const b = boxOf(h.p); for (let y = Math.floor(b[1] / S); y <= Math.floor(b[3] / S); y++) for (let x = Math.floor(b[0] / S); x <= Math.floor(b[2] / S); x++) { const k = x * 100003 + y; (c.get(k) || c.set(k, []).get(k)).push(h); } } return (x, y) => (c.get(Math.floor(x / S) * 100003 + Math.floor(y / S)) || []).some(h => !(h.low > 2) && inside(x, y, h.p)); };
// What add has in the region takes the place of what old has there. only: just the buildings count
export function lay(old, add, region, only = false) {
  const r = mergeHouses(old.houses, add.houses, region, only), air = mergeFronts(old.air, add.air, r), fronts = mergeFronts(old.fronts, add.fronts, r); if (only) return { ...old, houses: r.houses, air, fronts, count: r.count };
  const taken = coveredBy(r.houses), details = mergeDetails(old.details, add.details, region, taken), b = region.box, pools = l => l.map(w => ({ p: w[0], w }));
  return { houses: r.houses, count: r.count, air, fronts, details, trees: mergeSpots(old.trees, add.trees, region, 1.5, taken), cars: mergeSpots(old.cars, add.cars, region, 2.2, taken), roads: mergeLines(old.roads, add.roads, region), bridges: mergeLines(old.bridges, add.bridges, region), parks: mergeAreas(old.parks, add.parks, region), water: mergeAreas(pools(old.water), pools(add.water), region).map(o => o.w), rivers: [...new Set([...old.rivers, ...add.rivers])].slice(0, 12), scanned: [...cutBoxes(old.scanned, b), ...add.scanned.map(q => [Math.max(q[0], b[0]), Math.max(q[1], b[1]), Math.min(q[2], b[2]), Math.min(q[3], b[3])]).filter(q => q[2] - q[0] > .5 && q[3] - q[1] > .5)] };
}

// Good places to look from: those that were there, where they still are, and simple ones instead of the others. ground(x, y): height above the zero of the place
export function viewsFor(views, t, half, ground, lists) {
  const m = movers(t), ok = v => v && Math.abs(v.x) < half - 8 && Math.abs(v.y) < half - 8, tall = lists.houses.reduce((s, h) => Math.max(s, (h.roof.z ?? h.roof.r) - h.g), 8), mid = ground(0, 0), out = {}; for (const k of ['postcard', 'street', 'above', 'park']) { const v = views?.[k] && m.view(views[k]); if (ok(v)) out[k] = v; }
  const score = s => Math.min(s.l, 90) - Math.hypot(...s.a) / 3 + (s.car ? 500 : 0); let lane = null; for (const r of lists.roads) { if (!/^(primary|secondary|tertiary|residential|unclassified|living_street|service|path|footway)$/.test(r.t)) continue; for (let i = 1; i < r.p.length; i++) { const a = r.p[i - 1], b = r.p[i], s = { a, b, l: Math.hypot(b[0] - a[0], b[1] - a[1]), car: !/path|footway|service/.test(r.t) }; if (s.l > 8 && Math.max(...a.map(Math.abs), ...b.map(Math.abs)) < half - 4 && (!lane || score(s) > score(lane))) lane = s; } }
  const spot = lane ? { x: r3(lane.a[0] + (lane.b[0] - lane.a[0]) * .15), y: r3(lane.a[1] + (lane.b[1] - lane.a[1]) * .15), up: 1.7, yaw: r3(Math.atan2(lane.b[1] - lane.a[1], lane.b[0] - lane.a[0])), pitch: .03, fov: 62 } : { x: 0, y: r3(-half * .8), up: 1.7, yaw: 1.571, pitch: .03, fov: 62 }, high = Math.max(half * .62, Math.min(160, tall * 1.5 + 25));
  out.street ||= spot; out.postcard ||= { ...spot, up: 6, fov: 52 }; out.park ||= { ...spot, yaw: r3(spot.yaw + Math.PI) }; out.above ||= { x: r3(-half * .5), y: r3(-half * .72), z: r3(Math.max(ground(-half * .5, -half * .72), mid) + high * .75 + tall * .5), yaw: .95, pitch: -.42, fov: 52 };
  out.entry = { x: r3(-.157 * half), y: r3(-.94 * half), z: r3(Math.max(ground(0, -.9 * half), mid) + Math.max(.86 * half, tall + 40)), yaw: 1.4, pitch: -.72, fov: 50 }; return out; // as in pipeline/views.mjs
}
