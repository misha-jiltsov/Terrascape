// Turns mapped buildings into houses with a height, a roof and walls where no laser scan shows them. Every value keeps a note of how it is known:
// 'map' (somebody mapped it), 'laser', 'picture' (measured by others from pictures), 'floors' (mapped floors times a usual floor height), 'near' (like its mapped neighbours) or 'rule' (a usual value for this kind of building).
import { inside } from './region.mjs';

const round = v => +v.toFixed(2), FLOOR = 3.1;
const SHAPES = { gabled: 'gable', half_hipped: 'gable', gambrel: 'gable', saltbox: 'gable', round: 'gable', mansard: 'hip', hipped: 'hip', pyramidal: 'pyramid', dome: 'pyramid', onion: 'pyramid', skillion: 'flat', sawtooth: 'flat', flat: 'flat' };
const FLATTISH = /^(apartments|industrial|warehouse|commercial|retail|supermarket|office|parking|garages?|carport|hospital|school|university|college|hotel|factory|hangar|sports_centre|kiosk|bunker|storage_tank|silo|roof|greenhouse|transportation|train_station|data_center|manufacture|public|government|civic|service)$/;
const TOWNLY = /^(office|commercial|retail|hotel|apartments)$/; // these grow as high as their neighbourhood does
const USUAL = { church: 15, cathedral: 30, chapel: 9, mosque: 14, industrial: 8, warehouse: 8, factory: 9, hangar: 10, hospital: 14, hotel: 13, office: 14, commercial: 9, retail: 6, supermarket: 6, school: 9, university: 12, apartments: 13, barn: 7, garage: 2.8, garages: 2.8, carport: 2.6, shed: 2.6, hut: 2.8, greenhouse: 3.5, kiosk: 3, roof: 4, train_station: 9, castle: 15, stadium: 18, silo: 14, static_caravan: 2.8, cabin: 4 };
// Roofs are mostly flat in dry, hot countries, and steeper the farther from the equator
const dry = lat => Math.abs(lat) > 12 && Math.abs(lat) < 36, steep = lat => Math.abs(lat) > 50 ? .9 : Math.abs(lat) > 45 ? .62 : .48;
const ground4 = p => Math.abs(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0) / 2), middle = p => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];

// Length and width along the longest wall; (ux, uy) points along the length
function frameOf(p) {
  let L = 0, a = 0; p.forEach((q, i) => { const r = p[(i + 1) % p.length], l = Math.hypot(r[0] - q[0], r[1] - q[1]); if (l > L) { L = l; a = Math.atan2(r[1] - q[1], r[0] - q[0]); } });
  const ux = Math.cos(a), uy = Math.sin(a), U = p.map(q => q[0] * ux + q[1] * uy), V = p.map(q => -q[0] * uy + q[1] * ux), u0 = Math.min(...U), u1 = Math.max(...U), v0 = Math.min(...V), v1 = Math.max(...V);
  return u1 - u0 >= v1 - v0 ? { ux, uy, l: u1 - u0, w: v1 - v0, u: (u0 + u1) / 2, v: (v0 + v1) / 2 } : { ux: -uy, uy: ux, l: v1 - v0, w: u1 - u0, u: (v0 + v1) / 2, v: -(u0 + u1) / 2 };
}
// Things sorted into squares, to find the ones nearby quickly
function squares(size) {
  const m = new Map(), key = (x, y) => Math.floor(x / size) * 100003 + Math.floor(y / size);
  return { put(x, y, v) { const k = key(x, y); (m.get(k) || m.set(k, []).get(k)).push(v); }, around(x, y, r = 1) { const o = []; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const q = m.get(key(x + i * size, y + j * size)); if (q) for (const v of q) o.push(v); } return o; } };
}

// How far a point is from the nearest road, up to about 30 m
export function roadFinder(roads) {
  const lanes = squares(60); for (const r of roads) if (!/^(path|footway|steps|track|rail|bridge)$/.test(r.t)) for (let i = 1; i < r.p.length; i++) { const [a, b] = r.p[i - 1], [c, d] = r.p[i], n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / 30)); for (let k = 0; k < n; k++) lanes.put(a + (c - a) * (k + .5) / n, b + (d - b) * (k + .5) / n, [a, b, c, d]); }
  return (x, y) => { let m = 1e9; for (const [a, b, c, d] of lanes.around(x, y)) { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1))); m = Math.min(m, Math.hypot(x - a - t * u, y - b - t * v)); } return m; };
}

// list: from overture(). ground(x, y): height above the base of the place. roads: lines in local metres. most: the largest number of buildings
export function housesOf(list, { ground, lat, roads, half, contains, average = null, most = 30000 }) {
  let all = list.filter(b => Math.abs(b.mid[0]) < half - 4 && Math.abs(b.mid[1]) < half - 4 && (b.part ? b.size > 4 : b.size > 14 && b.low < 2) && contains(...b.mid)); const found = all.length, cells = squares(60), toRoad = roadFinder(roads);
  if (all.length > most) { const far = b => Math.hypot(...b.mid) / half - Math.min(1.2, b.size / 2500) - (b.h > 25 ? 1 : 0); all = all.map(b => [far(b), b]).sort((a, b) => a[0] - b[0]).slice(0, most).map(a => a[1]); }
  for (const b of all) if (!(b.low >= 2)) cells.put(...b.mid, b);
  const count = { map: 0, laser: 0, picture: 0, floors: 0, near: 0, area: 0, rule: 0, roofs: 0 };

  const houses = all.map((b, n) => {
    if (b.part) return partOf(b, n, ground, toRoad, count);
    const f = frameOf(b.p), known = SHAPES[b.roof], fill = b.size / (f.l * f.w || 1), flat = FLATTISH.test(b.use), tall = (b.h || b.floors * FLOOR) > 14;
    let k = known || (flat || tall || b.size > 600 || dry(lat) || f.w > 17 || f.w < 2.5 || fill < .62 ? 'flat' : f.l / f.w < 1.25 && b.size > 80 ? 'hip' : 'gable'); if (fill < .5) k = 'flat';
    // ---------- height, from the best thing that is known
    let rise = k === 'flat' ? 0 : b.roofHeight > .5 ? b.roofHeight : Math.min(k === 'pyramid' && /church|chapel|cathedral/.test(b.use) ? f.w * 1.4 : f.w / 2 * steep(lat), 9), h = 0, how = 'rule';
    if (b.h) { h = b.h; how = b.how; } else if (b.floors) { h = b.floors * (flat && b.use !== 'apartments' ? 3.6 : FLOOR) + .4 + rise; how = 'floors'; }
    else {
      const near = b.size > 30 && !USUAL[b.use] ? cells.around(...b.mid, 3).filter(q => q !== b && (q.floors || (q.h && q.how !== 'picture')) && q.size > 30 && q.size < b.size * 4 && q.size > b.size / 4).map(q => q.floors ? q.floors * FLOOR + .4 : q.h - 1.5).sort((a, c) => a - c) : [];
      if (near.length > 4) { h = near[near.length >> 1] + rise; how = 'near'; } else h = (USUAL[b.use] || (b.size < 32 ? 2.6 : b.size < 600 ? 2 * FLOOR + .2 : 8)) + rise;
      const around = how === 'rule' && average && (!USUAL[b.use] || TOWNLY.test(b.use)) && b.size >= 32 ? average(...b.mid) : NaN; if (around > 2) { h = Math.max(2.6, b.size > 60 && !USUAL[b.use] ? around : Math.sqrt(around * h)); how = 'area'; } // nobody knows this one: as high as the neighbourhood is on average
      if (!known && h > 14 && k !== 'flat') { h = Math.max(2.6, h - (how === 'area' ? 0 : rise)); k = 'flat'; rise = 0; } // as for known heights: nothing this tall gets a pitched roof without a source
    }
    if (rise > h * .45) rise = h * .45; if (h - rise < 2.2 && h > 2.6) rise = Math.max(0, h - 2.2); count[how]++; if (known) count.roofs++;
    const zs = b.p.map(q => ground(...q)), g = Math.min(...zs), z = zs.reduce((a, c) => a + c, 0) / zs.length + h;
    const roof = k === 'flat' || rise < .4 ? { k: 'flat', z: round(z) } : { k, r: round(z), s: +(rise / (f.w / 2)).toFixed(3), nx: +(-f.uy).toFixed(4), ny: +f.ux.toFixed(4), v0: round(f.v), ...(k === 'gable' ? {} : { u0: round(f.u), hl: k === 'pyramid' ? 0 : round(Math.max(0, f.l - f.w) / 2), su: +(rise / (k === 'pyramid' ? f.l / 2 : f.w / 2)).toFixed(3) }) };
    // ---------- walls. 0: against a neighbour, 1: open, 2: faces a street
    const beside = cells.around(...b.mid), walls = b.p.map((p, i) => { const q = b.p[(i + 1) % b.p.length], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); if (l < 1.2) return 0; const x = (p[0] + q[0]) / 2 + dy / l * .9, y = (p[1] + q[1]) / 2 - dx / l * .9; if (beside.some(o => o !== b && Math.abs(o.mid[0] - x) < 60 && inside(x, y, o.p))) return 0; return l > 2.4 && toRoad(x + dy / l * 6, y - dx / l * 6) < 11 ? 2 : 1; });
    return { id: b.osm ? +b.osm.slice(1) % 2147483647 : 900000000 + n, osm: b.osm || undefined, p: b.p.map(q => q.map(round)), g: round(g), roof, walls, h: +h.toFixed(1), how, shaped: known ? b.roof : undefined, floors: b.floors || undefined, use: b.use || b.kind || undefined, material: b.material || undefined, colour: b.colour, roofColour: b.roofColour, roofMaterial: b.roofMaterial || undefined, name: b.name || undefined, by: b.from && b.from !== 'OpenStreetMap' ? b.from : undefined };
  });
  return { houses, found, count };
}

// A part of a building (see parts.mjs): mapped height and lower edge, and the roofs that only parts have: one slope, a dome, a cone
function partOf(b, n, ground, toRoad, count) {
  const zs = b.p.map(q => ground(...q)), g = Math.min(...zs), top = g + Math.max(b.h || 4, b.low + .5), f = frameOf(b.p), kind = b.roof, c = middle(b.p), tall = Math.min(b.h - b.low, b.roofHeight > .5 ? b.roofHeight : /dome|onion|round/.test(kind) ? f.w / 2 : /pyramidal|cone/.test(kind) ? f.w * (f.w < 9 || /church|cathedral|chapel|tower/.test(b.use || '') ? .8 : .24) : 0); count[b.how === 'laser' || b.how === 'picture' ? b.how : b.h ? 'map' : 'rule']++; if (kind) count.roofs++;
  let roof = { k: 'flat', z: round(top) };
  if (kind === 'skillion' && tall > .5 && b.turn !== null) { const nx = Math.sin(b.turn * Math.PI / 180), ny = Math.cos(b.turn * Math.PI / 180), v = b.p.map(q => q[0] * nx + q[1] * ny), v0 = Math.min(...v), v1 = Math.max(...v); if (v1 - v0 > .3) roof = { k: 'slope', r: round(top), s: +(tall / (v1 - v0)).toFixed(4), nx: +nx.toFixed(5), ny: +ny.toFixed(5), v0: round(v0) }; }
  else if (/dome|onion|cone|pyramidal/.test(kind) && tall > .5) { const z0 = top - tall, N = /dome|onion/.test(kind) ? 7 : 1; roof = { k: 'rings', r: round(top), c: c.map(round), rings: Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return N === 1 ? [round(z0 + tall * t), 1 - t] : kind === 'onion' ? [round(z0 + tall * t), +(t < .35 ? 1 + .18 * Math.sin(t / .35 * Math.PI) : Math.pow(1 - (t - .35) / .65, 1.5)).toFixed(3)] : [round(z0 + tall * Math.sin(t * Math.PI / 2)), +Math.cos(t * Math.PI / 2).toFixed(3)]; }) }; }
  else if (/gabled|hipped|mansard|gambrel|half_hipped/.test(kind) && tall > .5) roof = { k: /gab/.test(kind) ? 'gable' : 'hip', r: round(top), s: +(tall / (f.w / 2)).toFixed(3), nx: +(-f.uy).toFixed(4), ny: +f.ux.toFixed(4), v0: round(f.v), ...(/gab/.test(kind) ? {} : { u0: round(f.u), hl: round(Math.max(0, f.l - f.w) / 2), su: +(tall / (f.w / 2)).toFixed(3) }) };
  const walls = b.p.map((p, i) => { const q = b.p[(i + 1) % b.p.length], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); return l < .6 ? 0 : b.low < 2 && l > 2.4 && toRoad((p[0] + q[0]) / 2 + dy / l * 7, (p[1] + q[1]) / 2 - dx / l * 7) < 11 ? 2 : 1; });
  return { id: b.osm ? (+b.osm.slice(1) * 8 + n % 8) % 2147483647 : 800000000 + n, osm: b.osm || undefined, p: b.p.map(q => q.map(round)), g: round(g), low: b.low > .5 ? +b.low.toFixed(1) : undefined, part: 1, of: b.of, roof, walls, h: +(top - g).toFixed(1), how: b.how, shaped: kind || undefined, floors: b.floors || undefined, use: b.use || b.kind || undefined, material: b.material || undefined, colour: b.colour, roofColour: b.roofColour, roofMaterial: b.roofMaterial || undefined, name: b.name || undefined };
}

// Houses found by laser give way to the parts of the same building. joined: from joinParts. Answers a new list.
export function swapParts(houses, joined, { ground, contains, half, roads = [] }) {
  if (!joined?.gone?.length) return houses; const cells = squares(60); for (const b of joined.gone) cells.put(...b.mid, b);
  const swapped = new Set(joined.gone.map(o => o.osm || o.gid)), parts = joined.list.filter(b => b.part && swapped.has(b.of)), r = housesOf(parts, { ground, lat: 0, roads, half: half + 4, contains }), there = new Set(r.houses.map(h => h.of));
  const own = houses.filter(h => { const m = middle(h.p); return !cells.around(...m, 4).some(b => there.has(b.osm || b.gid) && inside(...m, b.p)); }); return [...own, ...r.houses]; // where none of the parts could be built, the building stays
}

// Gives each shop on the map to the building it is in, or to one at most 4 m away
export function addShops(houses, shops = []) {
  const cells = squares(60); for (const h of houses) if (!h.low) cells.put(...middle(h.p), h); for (const s of shops) { let best = null, m = 4; for (const h of cells.around(...s, 3)) { if (inside(...s, h.p)) { best = h; break; } h.p.forEach((a, i) => { const b = h.p[(i + 1) % h.p.length], u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((s[0] - a[0]) * u + (s[1] - a[1]) * v) / (u * u + v * v || 1))), d = Math.hypot(s[0] - a[0] - u * t, s[1] - a[1] - v * t); if (d < m) { m = d; best = h; } }); } if (best) (best.shops ||= []).push(s); } return houses;
}

// Adds what the map knows about the buildings of a laser place: their use, floors, material and name. Both lists come from the same map, so the outlines nearly coincide.
export function addTags(houses, list) {
  const cells = squares(40); for (const b of list) cells.put(...b.mid, b); let n = 0;
  for (const h of houses) {
    if (h.part) continue; const [x, y] = middle(h.p), size = ground4(h.p); let best = null, d = 9; for (const b of cells.around(x, y)) { const e = Math.hypot(b.mid[0] - x, b.mid[1] - y) + 6 * Math.abs(Math.log(b.size / size)); if (e < d) { d = e; best = b; } }
    if (!best) continue; n++; Object.assign(h, { use: best.use || best.kind || undefined, floors: best.floors || undefined, material: best.material || undefined, name: h.name || best.name || undefined, colour: h.colour || best.colour, roofColour: h.roofColour || best.roofColour, mapHeight: best.h && best.how === 'map' ? best.h : undefined, osm: best.osm || undefined });
  }
  return n;
}
