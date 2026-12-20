// Japan publishes 3D models of its cities, surveyed from the air: PLATEAU (Ministry of Land, Infrastructure, Transport and Tourism, and each city). Open data, free to use with credit (CC BY 4.0 or PDL 1.0).
// Wherever a model covers a place, every building gets its surveyed outline, its roof as it is, the number of floors, its use and the year. Nothing here knows a city: the service says which files cover a region.
import { inside } from './region.mjs';

export const inJapan = (lat, lon) => lat > 24 && lat < 45.7 && lon > 122.9 && lon < 146 && !(lat > 33.9 && lat < 39 && lon < 129);
const API = 'https://api.plateauview.mlit.go.jp/datacatalog/citygml/r:', round = v => Math.round(v * 100) / 100, MOST = 16; // files of about 1 km each
// What a building is for, by the numbers in the model, in the words of the map
const USE = { 401: 'office', 402: 'retail', 403: 'hotel', 404: 'commercial', 411: 'house', 412: 'apartments', 413: 'shophouse', 414: 'shopflats', 415: 'workshop', 421: 'government', 422: 'public', 431: 'warehouse', 441: 'industrial', 451: 'farm_auxiliary', 452: 'utility' };
const MADE = { 601: 'wood', 602: 'concrete', 603: 'concrete', 604: 'steel', 605: 'steel', 606: 'brick' };
// Things that stand on or at a building
export const GEAR = { 1000: 'balcony', 1001: 'porch', 1003: 'porch', 1020: 'arcade', 1030: 'chimney', 1031: 'duct', 1032: 'vent', 1033: 'antenna', 1040: 'tower', 1041: 'penthouse', 1051: 'sign', 1060: 'stairs', 1061: 'railing', 1070: 'other' };

// ---------- reading the files. A piece cut from a text keeps the whole text in memory, so every word that is kept is copied
const copy = t => t === undefined ? t : Buffer.from(t).toString();
const all = (s, re) => [...s.matchAll(re)], one = (s, tag) => { const m = s.match(new RegExp(`<${tag}[^>]*>([^<]*)<`)); return m ? m[1] : ''; }, known = v => +v && +v !== 9999 ? +v : 0;
const ring = t => { const v = t.trim().split(/\s+/), o = []; for (let i = 0; i + 2 < v.length - 3; i += 3) o.push([+(+v[i + 1]).toFixed(7), +(+v[i]).toFixed(7), round(+v[i + 2])]); return o; }; // longitude, latitude, height. The last corner repeats the first
// The polygons of a piece of the file: the outer ring, the holes, and the names that textures go by
const polygons = s => all(s, /<gml:Polygon\b([^>]*)>([\s\S]*?)<\/gml:Polygon>/g).map(m => { const r = all(m[2], /<gml:LinearRing\b[^>]*>\s*<gml:posList[^>]*>([^<]*)</g).map(q => ({ p: ring(q[1]) })); return { id: copy((m[1].match(/id="([^"]*)/) || [])[1]), p: r[0]?.p || [], holes: r.slice(1).map(q => q.p) }; }).filter(q => q.p.length > 2);
const surfaces = (s, kind) => all(s, new RegExp(`<bldg:${kind}\\b[\\s\\S]*?</bldg:${kind}>`, 'g')).map(m => m[0]);

// One building of the file in a short form, or null
export function readBuilding(s) {
  if (!s.includes('<bldg:Building ')) return null; const foot = polygons((s.match(/<bldg:lod0RoofEdge>[\s\S]*?<\/bldg:lod0RoofEdge>/) || s.match(/<bldg:lod0FootPrint>[\s\S]*?<\/bldg:lod0FootPrint>/) || [''])[0])[0], solid = polygons((s.match(/<bldg:lod1Solid>[\s\S]*?<\/bldg:lod1Solid>/) || [''])[0]), zs = solid.flatMap(q => q.p.map(p => p[2])); if (!foot && !solid.length) return null;
  // without its gear, whose surfaces would count as roofs
  const gear = all(s, /<bldg:BuildingInstallation\b[\s\S]*?<\/bldg:BuildingInstallation>/g).map(m => ({ k: GEAR[one(m[0], 'bldg:function')] || GEAR[(m[0].match(/BuildingInstallation_(\d{4})/) || [])[1]] || 'other', faces: polygons(m[0]).map(q => q.p) })).filter(g => g.faces.length), own = s.replace(/<bldg:outerBuildingInstallation>[\s\S]*?<\/bldg:outerBuildingInstallation>/g, '').replace(/<bldg:opening>[\s\S]*?<\/bldg:opening>/g, ''), lod2 = t => { const a = t.match(/<bldg:lod2MultiSurface>[\s\S]*?<\/bldg:lod2MultiSurface>/); return a ? polygons(a[0]) : []; };
  const b = { id: copy((s.match(/<bldg:Building gml:id="([^"]*)/) || [])[1] || ''), p: (foot || solid[0]).p, g: zs.length ? Math.min(...zs) : 0, top: zs.length ? Math.max(...zs) : 0, h: +one(s, 'bldg:measuredHeight') || 0, floors: known(one(s, 'bldg:storeysAboveGround')), use: USE[one(s, 'bldg:usage')], year: known(one(s, 'bldg:yearOfConstruction')), made: MADE[one(s, 'uro:buildingStructureType')], name: copy(one(s, 'gml:name')) || undefined };
  b.roofs = surfaces(own, 'RoofSurface').flatMap(lod2).map(q => ({ id: q.id, p: q.p, ...(q.holes.length ? { holes: q.holes } : {}) })); b.walls = surfaces(own, 'WallSurface').flatMap(lod2).map(q => ({ id: q.id, p: q.p })); if (gear.length) b.gear = gear; return b;
}
// One picture of the file: which surfaces it covers and where on it they lie
export function readTexture(s, into) {
  const file = copy(one(s, 'app:imageURI')); if (!file) return; for (const m of all(s, /<app:target uri="#([^"]*)">([\s\S]*?)<\/app:target>/g)) into.set(copy(m[1]), [file, (m[2].match(/<app:textureCoordinates[^>]*>([^<]*)/) || [, ''])[1].trim().split(/\s+/).map(v => +(+v).toFixed(4))]);
}
// Reads a whole file while it arrives, one object at a time, so that 100 MB never are in memory at once
export function buildingReader() {
  const list = [], pictures = new Map(); let rest = ''; const text = new TextDecoder(), ends = ['</core:cityObjectMember>', '</app:ParameterizedTexture>'];
  return { take(part) { rest += text.decode(part, { stream: true }); for (;;) { const at = ends.map(e => { const i = rest.indexOf(e); return i < 0 ? Infinity : i + e.length; }), to = Math.min(...at); if (to === Infinity) break; const s = rest.slice(0, to); rest = rest.slice(to); if (at[0] < at[1]) { const b = readBuilding(s); if (b) list.push(b); } else readTexture(s, pictures); } },
    end() { // the picture of each surface goes with it
      const files = [], no = new Map(); for (const b of list) for (const q of [...b.roofs, ...b.walls]) { const t = pictures.get(q.id); if (t) { if (!no.has(t[0])) { no.set(t[0], files.length); files.push(t[0]); } q.t = no.get(t[0]); q.uv = t[1].slice(0, q.p.length * 2); } delete q.id; } return { files, list }; } };
}

// Which files cover a region. kind: 'bldg', 'tran', 'veg', ... The newest one of each square, or of both when a city's border crosses it
export async function filesFor(net, G, half, kind) {
  const [w, s] = G.geo(-half, -half), [e, n] = G.geo(half, half), box = [w, s, e, n].map(v => v.toFixed(5)).join(','), d = await net.json(`plateau/list_${box.replaceAll(',', '_')}.json`, API + box, { days: 30, wait: 60000 }), out = [];
  for (const c of d?.cities || []) for (const f of c.files?.[kind] || []) { if (out.some(o => o.mesh === f.code && o.fileSize === f.fileSize)) continue; net.allow?.(f.url); out.push({ ...f, city: c.cityName, code: c.cityCode, year: c.year, mesh: f.code }); }
  return out.length > MOST ? out.sort((a, b) => a.fileSize - b.fileSize).slice(0, MOST) : out;
}

// ---------- the buildings of a place, in local metres
const size = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2, number = t => { let n = 7; for (const c of t) n = (n * 31 + c.charCodeAt(0)) % 2147483629; return n; };
const tidy = p => { const o = p.filter((q, i) => { const r = p[(i + 1) % p.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > .03; }); return size(o) < 0 ? o.reverse() : o; };
// The plane through the corners: z = gx x + gy y + c
function plane(p) { let nx = 0, ny = 0, nz = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }); if (Math.abs(nz) < 1e-6) return null; const gx = -nx / nz, gy = -ny / nz, m = [0, 1, 2].map(k => p.reduce((s, q) => s + q[k], 0) / p.length); return { gx, gy, c: m[2] - gx * m[0] - gy * m[1] }; }
// A hole is joined to the outside by a cut of no width, because outlines here are one ring
function bridge(p, holes) { for (const h of holes) { const q = size(h) > 0 ? [...h].reverse() : h; let d = 1e9, a = 0, b = 0; p.forEach((s, i) => q.forEach((t, j) => { const e = Math.hypot(s[0] - t[0], s[1] - t[1]); if (e < d) { d = e; a = i; b = j; } })); p = [...p.slice(0, a + 1), ...q.slice(b), ...q.slice(0, b + 1), ...p.slice(a)]; } return p; }

export async function cityModel(net, G, half, say, at = () => {}) {
  if (!inJapan(G.lat, G.lon) || half > 2500) return null; const files = await filesFor(net, G, half, 'bldg'); if (!files.length) return null; const list = []; let done = 0;
  await net.each(files, 1, async f => { const d = await net.digest(`plateau/2_${f.code}_${f.mesh}_${f.year}_${number(f.url)}.json`, f.url, buildingReader); done++; at(done / files.length, `${done} of ${files.length} files`); if (!d) return; const base = f.url.replace(/[^/]*$/, '');
    for (const b of d.list) { const p = tidy(b.p.map(q => G.local(q))), mid = [0, 1].map(k => p.reduce((s, q) => s + q[k], 0) / p.length); if (p.length < 3 || !(Math.abs(mid[0]) < half - 4 && Math.abs(mid[1]) < half - 4) || !G.built(...mid) || size(p) < 8) continue; const lie = q => [...G.local(q), q[2]]; list.push({ ...b, p, mid, roofs: b.roofs.map(r => ({ ...r, p: r.p.map(lie), holes: r.holes?.map(h => h.map(lie)) })), walls: b.walls.map(w => ({ ...w, p: w.p.map(lie) })), gear: b.gear?.map(g => ({ k: g.k, faces: g.faces.map(f => f.map(lie)) })), files: d.files, base, code: f.code }); } });
  if (!list.length) return null; const seen = new Set(), own = list.filter(b => !seen.has(b.id) && seen.add(b.id)); say(`Japan's 3D city model covers this place: ${own.length.toLocaleString('en')} surveyed buildings, ${own.filter(b => b.floors).length.toLocaleString('en')} with their number of floors`);
  const cells = new Map(), S = 40, key = (x, y) => Math.floor(x / S) * 100003 + Math.floor(y / S); for (const b of own) { const xs = b.p.map(q => q[0]), ys = b.p.map(q => q[1]); for (let i = Math.floor(Math.min(...xs) / S); i <= Math.max(...xs) / S; i++) for (let j = Math.floor(Math.min(...ys) / S); j <= Math.max(...ys) / S; j++) { const k = i * 100003 + j; (cells.get(k) || cells.set(k, []).get(k)).push(b); } }
  const find = (x, y) => cells.get(key(x, y))?.find(b => inside(x, y, b.p));
  return { list: own, find, has: (x, y) => !!find(x, y), cities: [...new Set(files.map(f => f.city))], year: Math.max(...files.map(f => f.year)) };
}

// The surveyed buildings as houses in pieces, one for each face of the roof, like those that are cut from a laser scan (faces.mjs). ground(x, y): height above the base; tags: what the map knows, see addTags
export function modelHouses(model, { ground, toRoad, tags, shift = null }) { // shift: metres to add to the model's heights, when the laser tells; otherwise its ground is set on the ground here
  const whole = model.list.map(b => ({ id: number(b.id) % 2147480000, p: b.p, b })); tags?.(whole); const out = [], count = { pieces: 0, sloping: 0, gear: 0 };
  for (const w of whole) {
    const { b } = w, g = round(Math.min(...b.p.map(q => ground(...q)))), up = shift ?? g - b.g, common = { id: w.id, osm: w.osm, g, use: w.use && w.use !== 'yes' && w.use !== 'building' ? w.use : b.use, kindOf: b.use, floors: b.floors || w.floors || undefined, year: b.year || w.year || undefined, material: w.material || b.made || undefined, colour: w.colour, roofColour: w.roofColour, name: w.name || b.name, how: 'model', city: 1 };
    let parts = b.roofs.map(r => { const f = plane(r.p), p = tidy(r.holes?.length ? bridge(tidy(r.p), r.holes) : r.p); return { r, f, p: p.map(q => [round(q[0]), round(q[1])]), area: size(p) }; }).filter(o => o.f && o.p.length > 2 && o.area > .8); if (!parts.length) parts = [{ f: { gx: 0, gy: 0, c: b.top || b.g + (b.h || 6) }, p: b.p.map(q => [round(q[0]), round(q[1])]), area: size(b.p) }];
    const top = (o, x, y) => o.f.gx * x + o.f.gy * y + o.f.c + up, all = round(parts.reduce((s, o) => s + o.area, 0)), sure = [...parts].sort((a, c) => top(a, ...a.p[0]) - top(c, ...c.p[0])); let sum = 0, eaves = 0; for (const o of sure) { sum += o.area; eaves = top(o, ...o.p[0]); if (sum > all / 2) break; }
    const from = out.length; parts.forEach((o, k) => {
      const zs = o.p.map(q => top(o, ...q)), flat = Math.hypot(o.f.gx, o.f.gy) < .04 || Math.hypot(o.f.gx, o.f.gy) > 6, r = round(Math.max(...zs)), roof = flat ? { k: 'flat', z: round(zs.reduce((s, v) => s + v, 0) / zs.length) } : { k: 'plane', gx: +o.f.gx.toFixed(4), gy: +o.f.gy.toFixed(4), z: round(o.f.c + up), r }; if (!flat) count.sloping++;
      const walls = o.p.map((a, i) => { const c = o.p[(i + 1) % o.p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < .05 || o.p.some((s, j) => { const t = o.p[(j + 1) % o.p.length]; return Math.hypot(s[0] - c[0], s[1] - c[1]) < .02 && Math.hypot(t[0] - a[0], t[1] - a[1]) < .02; })) return 0; const nx = (c[1] - a[1]) / l, ny = -(c[0] - a[0]) / l, x = (a[0] + c[0]) / 2, y = (a[1] + c[1]) / 2, beside = parts.find(q => q !== o && inside(x + nx * .25, y + ny * .25, q.p));
        if (beside) return l > 1.2 && top(o, x, y) - top(beside, x, y) > 2.6 ? 1 : 0; const next = model.find(x + nx * .8, y + ny * .8); return next && next !== b || l < 1.2 ? 0 : toRoad(x + nx * 6, y + ny * 6) < 11 ? 2 : 1; });
      count.pieces++; out.push({ ...common, id: k ? (w.id + k * 7919) % 2147483647 : w.id, p: o.p, roof, walls, h: round((flat ? roof.z : r) - g), ...(parts.length > 1 ? { wing: 1, of: w.id, all, eaves: round(Math.max(2.2, eaves - g)) } : {}), piece: o.r, source: b });
    });
    if (b.gear) { const list = b.gear.map(q => gearOf(q, up)).filter(Boolean); if (list.length) { out[from].gear = list; count.gear += list.length; } }
    let door = null, long = 0; if (parts.length > 1) { for (const q of out.slice(from)) q.walls.forEach((t, i) => { const a = q.p[i], c = q.p[(i + 1) % q.p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]) * (t === 2 ? 3 : t); if (l > long) { long = l; door = q; } }); if (door) door.door = 1; }
  }
  return { houses: out, count };
}
// A thing on a building as a turned box: [kind, middle x, y, half length, half width, direction, bottom, top]
function gearOf({ k, faces }, up) {
  const pts = faces.flat(); let L = 0, a = 0; for (const f of faces) f.forEach((p, i) => { const q = f[(i + 1) % f.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > L) { L = l; a = Math.atan2(q[1] - p[1], q[0] - p[0]); } }); if (!L) return null;
  const c = Math.cos(a), s = Math.sin(a), U = pts.map(p => p[0] * c + p[1] * s), V = pts.map(p => -p[0] * s + p[1] * c), u0 = Math.min(...U), u1 = Math.max(...U), v0 = Math.min(...V), v1 = Math.max(...V), u = (u0 + u1) / 2, v = (v0 + v1) / 2, zs = pts.map(p => p[2]);
  return [k, round(u * c - v * s), round(u * s + v * c), round((u1 - u0) / 2), round((v1 - v0) / 2), +a.toFixed(3), round(Math.min(...zs) + up), round(Math.max(...zs) + up)];
}

// ---------- the streets: what is carriageway, pavement and island, as surveyed outlines
const PART = { 1: 'R', 2: 'P', 3: 'I', 5: 'I' }; // the first digit of the function of a part of a street
function streetReader() {
  const list = []; let rest = ''; const text = new TextDecoder(), end = '</core:cityObjectMember>';
  return { take(part) { rest += text.decode(part, { stream: true }); for (;;) { const i = rest.indexOf(end); if (i < 0) break; const s = rest.slice(0, i); rest = rest.slice(i + end.length); for (const m of all(s, /<tran:(TrafficArea|AuxiliaryTrafficArea)\b[\s\S]*?<\/tran:\1>/g)) { const k = PART[one(m[0], 'tran:function')[0]]; if (!k || /^(1040|1050)$/.test(one(m[0], 'tran:function'))) continue; const g = m[0].match(/<tran:lod2MultiSurface>[\s\S]*?<\/tran:lod2MultiSurface>/) || m[0].match(/<tran:lod3MultiSurface>[\s\S]*?<\/tran:lod3MultiSurface>/); if (g) for (const q of polygons(g[0])) list.push([k, q.p.map(p => [p[0], p[1]]), q.holes.map(h => h.map(p => [p[0], p[1]]))]); } } }, end: () => list };
}
// Answers [{ k: 'R' carriageway, 'P' pavement or 'I' island, p, holes, in }] or null. in: the numbers of those sides of p that only divide one surface from another piece of the same, so that nothing shows there
export async function modelStreets(net, G, half) {
  if (!inJapan(G.lat, G.lon) || half > 1500) return null; const files = await filesFor(net, G, half, 'tran'), out = [], lim = half + 30, seen = new Set();
  await net.each(files, 1, async f => { const l = await net.digest(`plateau/tran1_${f.code}_${f.mesh}_${f.year}_${number(f.url)}.json`, f.url, streetReader); for (const [k, p, holes] of l || []) { const q = p.map(v => G.local(v).map(round)); if (!q.some(v => Math.abs(v[0]) < lim && Math.abs(v[1]) < lim)) continue; const t = tidy(q), key = k + t[0] + t.length; if (t.length < 3 || size(t) < .5 || seen.has(key)) continue; seen.add(key); out.push({ k, p: t, holes: holes.map(h => h.map(v => G.local(v).map(round))), box: [Math.min(...t.map(v => v[0])), Math.min(...t.map(v => v[1])), Math.max(...t.map(v => v[0])), Math.max(...t.map(v => v[1]))] }); } });
  if (out.length < 5) return null; const cells = new Map(), S = 24; out.forEach((o, n) => { for (let i = Math.floor(o.box[0] / S); i <= Math.floor(o.box[2] / S); i++) for (let j = Math.floor(o.box[1] / S); j <= Math.floor(o.box[3] / S); j++) { const k = i * 100003 + j; (cells.get(k) || cells.set(k, []).get(k)).push(n); } });
  const held = (x, y, kinds, not) => (cells.get(Math.floor(x / S) * 100003 + Math.floor(y / S)) || []).some(n => { const o = out[n]; return n !== not && kinds.includes(o.k) && x > o.box[0] && x < o.box[2] && y > o.box[1] && y < o.box[3] && inside(x, y, o.p) && !o.holes.some(h => inside(x, y, h)); });
  out.forEach((o, n) => { o.in = []; o.at = []; o.p.forEach((a, i) => { const b = o.p[(i + 1) % o.p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (a[0] + b[0]) / 2 + (b[1] - a[1]) / l * .12, y = (a[1] + b[1]) / 2 - (b[0] - a[0]) / l * .12; if (held(x, y, o.k, n)) o.in.push(i); if (o.k !== 'I' && held(x, y, 'RP', n)) o.at.push(i); }); }); // at: the same for the outer edge of the pavement, which only counts where neither pavement nor carriageway goes on
  return out.map(({ k, p, holes, in: i, at }) => ({ k, p, ...(holes.length ? { holes } : {}), ...(i.length ? { in: i } : {}), ...(at.length ? { at } : {}) }));
}

// ---------- single trees: where each one stands, how high it is and how wide its crown
function treeReader() {
  const list = []; let rest = ''; const text = new TextDecoder(), end = '</core:cityObjectMember>';
  return { take(part) { rest += text.decode(part, { stream: true }); for (;;) { const i = rest.indexOf(end); if (i < 0) break; const s = rest.slice(0, i); rest = rest.slice(i + end.length); if (!s.includes('<veg:SolitaryVegetationObject')) continue; let a = 1e9, b = 1e9, c = -1e9, d = -1e9, lo = 1e9, hi = -1e9; for (const m of all(s, /<gml:posList[^>]*>([^<]*)</g)) { const v = m[1].trim().split(/\s+/); for (let k = 0; k + 2 < v.length; k += 3) { const y = +v[k], x = +v[k + 1], z = +v[k + 2]; a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); lo = Math.min(lo, z); hi = Math.max(hi, z); } } if (c >= a) list.push([(a + c) / 2, (b + d) / 2, known(one(s, 'veg:height')) || +(hi - lo).toFixed(1), +((d - b) * 111320).toFixed(1)]); } }, end: () => list };
}
// Answers [x, y, height, width of the crown] for every surveyed tree, or null. Only a few quarters of the large cities have them
export async function modelTrees(net, G, half) {
  if (!inJapan(G.lat, G.lon) || half > 1500) return null; const files = await filesFor(net, G, half, 'veg'), out = [], seen = new Set();
  await net.each(files, 1, async f => { for (const [lon, lat, h, r] of await net.digest(`plateau/veg1_${f.code}_${f.mesh}_${f.year}_${number(f.url)}.json`, f.url, treeReader) || []) { const p = G.local([lon, lat]).map(round), k = p.map(Math.round).join(); if (Math.abs(p[0]) > half || Math.abs(p[1]) > half || h < 1.5 || h > 45 || r > 30 || seen.has(k)) continue; seen.add(k); out.push([...p, h, r]); } }); return out.length ? out : null;
}
