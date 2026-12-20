// Streets, buildings and parks from OpenStreetMap, read from the map tiles of OpenFreeMap. Also reads an answer of the Overpass service, the form the first place was made from.
import { inside, signedArea, tileLat, tileLon, tilesOver } from './region.mjs';

const EXTENT = 4096, Z = 14;
// A map tile is a list of numbered fields (protocol buffers)
function* fields(b, at, end) {
  const int = () => { let v = 0, k = 1, c; do { c = b[at++]; v += (c & 127) * k; k *= 128; } while (c > 127); return v; };
  while (at < end) { const t = int(), kind = t & 7, n = Math.floor(t / 8); if (kind === 0) yield [n, int()]; else if (kind === 2) { const l = int(); yield [n, at, at + l]; at += l; } else if (kind === 5) { yield [n, at, at + 4, 'float']; at += 4; } else if (kind === 1) { yield [n, at, at + 8, 'double']; at += 8; } else throw new Error('A map tile could not be read.'); }
}
const numbers = (b, at, end) => { const out = []; while (at < end) { let v = 0, k = 1, c; do { c = b[at++]; v += (c & 127) * k; k *= 128; } while (c > 127); out.push(v); } return out; };
// Answers { layer: [{ id, kind, tags, rings }] } with points in 0 to 1 of the tile
export function readTile(b, wanted) {
  const text = new TextDecoder(), out = {};
  for (const [n, from, to] of fields(b, 0, b.length)) {
    if (n !== 3) continue; let name = '', extent = EXTENT; const items = [], keys = [], values = [];
    for (const [k, a, z] of fields(b, from, to)) if (k === 1) name = text.decode(b.subarray(a, z)); else if (k === 2) items.push([a, z]); else if (k === 3) keys.push(text.decode(b.subarray(a, z))); else if (k === 4) values.push([a, z]); else if (k === 5) extent = a;
    if (!wanted.includes(name)) continue; const view = new DataView(b.buffer, b.byteOffset), value = ([a, z]) => { for (const [k, p, q, w] of fields(b, a, z)) return k === 1 ? text.decode(b.subarray(p, q)) : w === 'float' ? view.getFloat32(p, true) : w === 'double' ? view.getFloat64(p, true) : k === 6 ? (p % 2 ? -(p + 1) / 2 : p / 2) : k === 7 ? !!p : p; };
    out[name] = items.map(([a, z]) => {
      let id = 0, kind = 0, tags = [], g = []; for (const [k, p, q] of fields(b, a, z)) if (k === 1) id = p; else if (k === 2) tags = numbers(b, p, q); else if (k === 3) kind = p; else if (k === 4) g = numbers(b, p, q);
      const rings = []; let x = 0, y = 0, i = 0; const un = v => v % 2 ? -(v + 1) / 2 : v / 2; while (i < g.length) { const c = g[i] & 7, r = g[i++] >> 3; if (c === 7) continue; for (let m = 0; m < r; m++) { x += un(g[i++]); y += un(g[i++]); if (c === 1) rings.push([]); rings.at(-1).push([x / extent, y / extent]); } }
      const t = {}; for (let m = 0; m < tags.length; m += 2) t[keys[tags[m]]] = value(values[tags[m + 1]]); return { id, kind, tags: t, rings };
    });
  }
  return out;
}

export const tileFile = (edition, url, Z, x, y) => [`map/${edition}_${Z}_${x}_${y}.pbf`, url.replace('{z}', Z).replace('{x}', x).replace('{y}', y)];
export async function mapEdition(net) {
  const about = await net.json('map/edition.json', 'https://tiles.openfreemap.org/planet', { days: 1 }), url = about.tiles[0], edition = url.match(/planet\/([\w-]+)\//)?.[1] || 'planet'; if (!url.startsWith('https://tiles.openfreemap.org/')) throw new Error('The map service gave an unexpected address.');
  return { url, edition };
}
export async function tilesAround(net, G, half, Z = 14) {
  const { url, edition } = await mapEdition(net);
  const out = []; await net.each(tilesOver(G, half, Z), 4, async ([x, y]) => { const b = await net.get(...tileFile(edition, url, Z, x, y)); if (b) out.push({ x, y, layers: readTile(b, ['building', 'transportation', 'transportation_name', 'landuse', 'landcover', 'housenumber', 'water', 'waterway', 'poi']) }); });
  return { tiles: out, edition, z: Z };
}
// Places with a shop window
const SHOP = /^(shop|grocery|clothing_store|alcohol_shop|bakery|butcher|restaurant|cafe|fast_food|bar|beer|ice_cream|laundry|hairdresser|bank|pharmacy|furniture|music)$/, CAR = { motorway: 'primary', trunk: 'primary', primary: 'primary', secondary: 'secondary', tertiary: 'tertiary', minor: 'residential', busway: 'service', service: 'service' }, GREEN = ['park', 'garden', 'grass', 'recreation_ground', 'village_green', 'golf_course', 'grassland', 'meadow'];

// Things with one point each, in squares of 50 m, so that a search looks only nearby. Answers those in a box, in the order they came.
function pointIndex(list, of) {
  const cells = new Map(), c = v => Math.floor(v / 50); list.forEach((q, i) => { const [x, y] = of(q), k = `${c(x)},${c(y)}`; (cells.get(k) || cells.set(k, []).get(k)).push(i); });
  return ([a, b, e, d], room = 0) => { const out = []; for (let y = c(b - room); y <= c(d + room); y++) for (let x = c(a - room); x <= c(e + room); x++) out.push(...cells.get(`${x},${y}`) || []); return out.sort((p, q) => p - q).map(i => list[i]); };
}
const boxOf = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of p) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); } return [a, b, c, d]; };

// Lines { p: points }, in squares of 100 m. Answers those that may come within `room` metres (at most 100) of a point, in the order they came.
function lineIndex(list) {
  const cells = new Map(), c = v => Math.floor(v / 100), boxes = list.map(q => boxOf(q.p)); boxes.forEach(([a, b, e, d], i) => { for (let y = c(b); y <= c(d); y++) for (let x = c(a); x <= c(e); x++) { const k = `${x},${y}`; (cells.get(k) || cells.set(k, []).get(k)).push(i); } });
  return (x, y, room) => { const out = new Set(); for (let j = c(y - room); j <= c(y + room); j++) for (let i = c(x - room); i <= c(x + room); i++) for (const k of cells.get(`${i},${j}`) || []) { const [a, b, e, d] = boxes[k]; if (x > a - room && x < e + room && y > b - room && y < d + room) out.add(k); } return [...out].sort((p, q) => p - q).map(k => list[k]); };
}

// Everything on the map in the local metres of the region. Only whole things that touch the square of the given half width are kept.
export function fromTiles(tiles, G, half) {
  const buildings = [], torn = [], roads = [], parks = [], names = [], numbersAt = [], shops = [], water = [];
  for (const t of tiles) {
    const at = p => G.local([tileLon(t.x + p[0], Z), tileLat(t.y + p[1], Z)]), touches = p => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of p) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); } return a < half && b > -half && c < half && d > -half; }, L = t.layers;
    for (const f of L.building || []) for (const r of f.rings) {
      // Outer rings turn one way and holes the other. A thing on the border of two tiles is in both, so only the tile that holds its middle counts.
      if (r.length < 3 || signedArea(r) <= 0) continue; const mx = r.reduce((s, p) => s + p[0], 0) / r.length, my = r.reduce((s, p) => s + p[1], 0) / r.length; const p = r.map(at).reverse(); if (!touches(p)) continue; if (mx < 0 || my < 0 || mx >= 1 || my >= 1) { torn.push({ p, f }); continue; }
      buildings.push({ id: 0, p: signedArea(p) < 0 ? p.reverse() : p, h: +f.tags.render_height || 0, low: +f.tags.render_min_height || 0, whole: !!f.tags.hide_3d, colour: f.tags.colour });
    }
    for (const f of L.transportation || []) { const c = f.tags.class, bridge = f.tags.brunnel === 'bridge' || f.tags.brunnel === 'tunnel', type = CAR[c] || (c === 'path' ? f.tags.subclass || 'path' : ''); if (!type) continue; for (const r of f.rings) { const p = r.map(at); if (p.length > 1 && touches(p)) roads.push({ t: bridge ? 'bridge' : type === 'footway' || type === 'steps' ? type : CAR[c] ? type : 'path', p, w: 0, l: 0 }); } }
    for (const f of L.transportation_name || []) if (f.tags.name || f.tags.name_en || f.tags['name:latin']) for (const r of f.rings) names.push({ n: f.tags['name:latin'] || f.tags.name || f.tags.name_en, p: r.map(at), foot: f.tags.class === 'path' });
    for (const [layer, test] of [['landuse', f => ({ playground: 'playground', pitch: 'pitch' })[f.tags.class]], ['landcover', f => GREEN.includes(f.tags.subclass) ? 'park' : '']]) for (const f of L[layer] || []) { const k = test(f); if (k) for (const r of f.rings) if (signedArea(r) > 0) { const p = r.map(at); if (touches(p)) parks.push({ t: k, p }); } }
    for (const f of L.water || []) if (f.tags.brunnel !== 'tunnel' && f.tags.class !== 'swimming_pool' && f.tags.intermittent !== 1) { const rings = f.rings.filter(r => r.length > 2).map(r => r.map(at)); if (rings.some(touches)) water.push(rings.map(r => r.map(p => p.map(v => +v.toFixed(1))))); }
    for (const f of L.poi || []) if (SHOP.test(f.tags.class)) { const p = at(f.rings[0][0]); if (Math.abs(p[0]) < half && Math.abs(p[1]) < half) shops.push(p.map(v => +v.toFixed(1))); }
    for (const f of L.housenumber || []) { const p = at(f.rings[0][0]); if (Math.abs(p[0]) < half && Math.abs(p[1]) < half) numbersAt.push({ no: String(f.tags.housenumber), p }); }
  }
  // Tiles cut large buildings off at their edges, and then each tile may put the middle in the other one. What no tile kept is added here.
  { const held = buildings.map(b => boxOf(b.p)); for (const { p, f } of torn) { const b = boxOf(p), w = (b[2] - b[0]) * (b[3] - b[1]); if (held.some(h => Math.max(0, Math.min(h[2], b[2]) - Math.max(h[0], b[0])) * Math.max(0, Math.min(h[3], b[3]) - Math.max(h[1], b[1])) > .6 * w)) continue; held.push(b); buildings.push({ id: 0, p: signedArea(p) < 0 ? p.reverse() : p, h: +f.tags.render_height || 0, low: +f.tags.render_min_height || 0, whole: !!f.tags.hide_3d, colour: f.tags.colour }); } }
  // Where a building is mapped as a whole and also in parts, the parts are used when they cover it, because each part then gets its own measured height
  const size = b => Math.abs(signedArea(b.p)), box = b => [Math.min(...b.p.map(p => p[0])), Math.min(...b.p.map(p => p[1])), Math.max(...b.p.map(p => p[0])), Math.max(...b.p.map(p => p[1]))]; for (const b of buildings) { b.box = box(b); b.size = size(b); b.mid = [b.p.reduce((s, p) => s + p[0], 0) / b.p.length, b.p.reduce((s, p) => s + p[1], 0) / b.p.length]; }
  const drop = new Set(), middles = pointIndex(buildings, b => b.mid); for (const b of buildings) if (b.whole) { const parts = middles(b.box).filter(q => q !== b && !q.whole && q.mid[0] > b.box[0] && q.mid[0] < b.box[2] && q.mid[1] > b.box[1] && q.mid[1] < b.box[3] && q.size < b.size * 1.02 && inside(...q.mid, b.p)), ground = parts.filter(q => !q.low).reduce((s, q) => s + q.size, 0); if (ground > .6 * b.size) drop.add(b); else for (const q of parts) drop.add(q); }
  let list = buildings.filter(b => !drop.has(b) && b.size > 12); list.sort((a, b) => a.h - b.h || b.size - a.size); // the tallest part is drawn last and wins its ground
  const numbers = pointIndex(numbersAt, q => q.p);
  // House numbers are points; the street is the nearest one with a name
  const along = (x, y, q) => { let m = 1e9; for (let i = 1; i < q.length; i++) { const [a, b] = q[i - 1], u = q[i][0] - a, v = q[i][1] - b, s = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1))); m = Math.min(m, Math.hypot(x - a - s * u, y - b - s * v)); } return m; };
  const named = lineIndex(names.filter(s => !s.foot)), street = (x, y) => { let m = 90, n = ''; for (const s of named(x, y, 90)) { const d = along(x, y, s.p); if (d < m) { m = d; n = s.n; } } return n; };
  for (const b of list) { const no = numbers(b.box, 1).filter(q => q.p[0] > b.box[0] - 1 && q.p[0] < b.box[2] + 1 && q.p[1] > b.box[1] - 1 && q.p[1] < b.box[3] + 1 && inside(...q.p, b.p)).map(q => q.no); const tags = {}; if (no.length) { tags['addr:housenumber'] = [...new Set(no)].sort((a, c) => parseInt(a) - parseInt(c)).slice(0, 6).join(';'); tags['addr:street'] = street(...b.mid); } if (b.colour) tags['building:colour'] = b.colour; b.tags = tags; b.id = Math.round(Math.abs(b.mid[0] + 5000) * 10) * 100000 + Math.round(Math.abs(b.mid[1] + 5000) * 10); }
  // The tiles do not say which footways are pavements or crossings, so that is worked out from the streets
  const cars = roads.filter(r => /^(primary|secondary|tertiary|residential)$/.test(r.t)), carsAt = lineIndex(cars), toRoad = (x, y) => { let m = 1e9; for (const r of carsAt(x, y, 20)) m = Math.min(m, along(x, y, r.p)); return m; }; // further than 20 m away makes no difference below
  for (const r of roads) if (r.t === 'footway') { const near = r.p.map(p => toRoad(...p)), long = r.p.reduce((s, p, i) => i ? s + Math.hypot(p[0] - r.p[i - 1][0], p[1] - r.p[i - 1][1]) : 0, 0), mid = r.p.length > 2 ? Math.min(...near) : toRoad((r.p[0][0] + r.p[1][0]) / 2, (r.p[0][1] + r.p[1][1]) / 2); if (long < 32 && mid < 3.5 && Math.max(...near) < 17) r.f = 'crossing'; else if (near.filter(d => d < 12).length > .75 * near.length) r.f = 'sidewalk'; }
  for (const r of roads) if (r.t !== 'footway' && r.t !== 'path' && r.t !== 'steps') { const m = r.p[r.p.length >> 1], n = named(...m, 4).find(s => along(...m, s.p) < 4); if (n) r.n = n.n; }
  return { buildings: list, roads, parks, trees: [], shops, water };
}

export function fromOverpass(j, G) {
  const loc = g => [(g.lon - G.lon) * 111320 * G.k, (g.lat - G.lat) * 110540], E = j.elements;
  return {
    buildings: E.filter(e => e.tags?.building && e.geometry).map(e => { const p = e.geometry.map(loc); p.pop(); if (signedArea(p) < 0) p.reverse(); return { id: e.id, tags: e.tags, p, h: 0, low: 0 }; }).filter(b => b.p.length > 2 && Math.abs(signedArea(b.p)) > 12),
    roads: E.filter(e => e.tags?.highway && e.geometry).map(e => ({ t: e.tags.highway, n: e.tags.name, f: e.tags.footway, s: e.tags.service, w: +e.tags.width || 0, l: +e.tags.lanes || 0, p: e.geometry.map(loc) })),
    parks: E.filter(e => e.tags?.leisure && e.geometry).map(e => ({ t: e.tags.leisure, n: e.tags.name, p: e.geometry.map(loc) })), trees: E.filter(e => e.type === 'node' && e.tags?.natural === 'tree').map(loc),
  };
}
// Tall buildings around the region, for the horizon
export const skyline = (buildings, inner, least = 50) => buildings.filter(b => b.h >= least && b.h < 900 && !b.low && !(Math.abs(b.mid[0]) < inner + 10 && Math.abs(b.mid[1]) < inner + 10)).map(b => ({ h: b.h, p: b.p.map(p => p.map(v => +v.toFixed(1))) }));
