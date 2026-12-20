// Where what is known about a building comes from, best first. The same ladder for every building anywhere; a step that has nothing for one building leaves it to the next:
//   1  an official 3D city model (below) or a laser scan (scan.mjs, sections.mjs)
//   2  photos: pictures from the air that come with a model (wall-pictures.mjs), street photos (photos/photo-fronts.mjs)
//   3  open data for the whole world: heights, floors, use, material and colour on the map (world.mjs, houses.mjs)
//   4  what is usual for the country and the kind of building (web/src/scene/regions.js), always marked as invented
// A new official model only needs an entry here: { id, name, fits(G, half), load(net, G, half, say, at) } with load answering { list, find, has, cities, year } or null.
import { cityModel, inJapan, modelHouses, modelStreets, modelTrees } from './plateau.mjs';
import { addTags } from './houses.mjs';
import { inside } from './region.mjs';
import { airFronts } from './wall-pictures.mjs';
import { bag3d, inSwitzerland, nrwBuildings, swissBuildings } from './roofmodels.mjs';
import { inNRW } from './germany.mjs';
import { inNetherlands } from './ahn.mjs';

export const MODELS = [
  { id: 'plateau', name: 'PLATEAU 3D city model', licence: 'Public Data License 1.0, compatible with CC BY 4.0', page: 'https://www.mlit.go.jp/plateau/', credit: '国土交通省 PLATEAU. Ministry of Land, Infrastructure, Transport and Tourism, Japan (Project PLATEAU)', fits: G => inJapan(G.lat, G.lon), load: cityModel, streets: modelStreets, trees: modelTrees },
  // Roof models (roofmodels.mjs): shapes of buildings and roofs only. roofs: they are also laid over places with a laser scan, where the laser has the last word
  { id: 'bag3d', name: '3DBAG roof model', roofs: true, licence: 'CC BY 4.0', page: 'https://3dbag.nl/', credit: '3DBAG by the 3D geoinformation research group (TU Delft) and 3DGI', fits: G => inNetherlands(G.lat, G.lon), load: bag3d },
  { id: 'swissbuildings3d', name: 'swissBUILDINGS3D 3.0 roof model', roofs: true, licence: 'Free to use with credit (Open Government Data of swisstopo)', page: 'https://www.swisstopo.admin.ch/en/landscape-model-swissbuildings3d-3-0-beta', credit: '© swisstopo, swissBUILDINGS3D 3.0 Beta', fits: G => inSwitzerland(G.lat, G.lon), load: swissBuildings },
  { id: 'nrw-lod2', name: 'LoD2 building model of North Rhine-Westphalia', roofs: true, licence: 'Data licence Germany – zero – 2.0', page: 'https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/', credit: 'Geobasis NRW, dl-de/zero-2-0', fits: G => inNRW(G.lat, G.lon), load: nrwBuildings },
];
export async function findModel(net, G, half, say, at, roofs = false) { for (const m of MODELS) if ((!roofs || m.roofs) && m.fits(G, half)) { const r = await m.load(net, G, half, say, at); if (r) return Object.assign(r, { from: m }); } return null; }

// The surveyed outlines of the streets, or null
export async function findStreets(net, G, half) { for (const m of MODELS) if (m.streets && m.fits(G, half)) { const r = await m.streets(net, G, half); if (r) return r; } return null; }
// The same for single trees
export async function findTrees(net, G, half) { for (const m of MODELS) if (m.trees && m.fits(G, half)) { const r = await m.trees(net, G, half); if (r) return r; } return null; }

// Surveyed buildings take the place of the mapped ones they cover. r: from housesOf. Answers how many pieces and things on roofs there are
export function withModel(r, model, list, { ground, toRoad }) {
  const tagged = modelHouses(model, { ground, toRoad, tags: whole => addTags(whole, list) }), covered = h => { let n = 0; for (const q of h.p) if (model.has(h.p.reduce((s, p) => s + p[0], 0) / h.p.length * .15 + q[0] * .85, h.p.reduce((s, p) => s + p[1], 0) / h.p.length * .15 + q[1] * .85)) n++; return n > h.p.length * .34; };
  const own = r.houses.filter(h => !covered(h)), n = model.list.length; r.houses = [...tagged.houses, ...own]; r.found = own.length + n; r.count.model = n; return tagged.count;
}
export async function modelFronts(net, model, houses, at) {
  const seen = new Set(), list = []; for (const h of houses) { const id = h.of ?? h.id; if (h.source?.walls.length && !seen.has(id)) { seen.add(id); list.push({ b: h.source, id, up: h.g - h.source.g }); } } if (!list.length) return null; return airFronts(net, list, { at, credit: model.from, pieces: houses.filter(h => h.piece?.uv) });
}

// A roof model laid over a place with a laser scan. at(x, y): [surface, ground] of the laser, or null; ground(x, y): height of the ground there.
// The laser has the last word: a building of the model takes the place of the laser's houses only where its roof lies within LASER m of what the laser measured,
// so that buildings that were pulled down, raised or built after the model keep what the laser saw. Answers the houses and counts.
const LASER = 1.2;
export function laserWithModel(houses, model, { at, ground, toRoad, C }) {
  const centre = p => [0, 1].map(k => p.reduce((s, q) => s + q[k], 0) / p.length), mine = new Map(), count = { used: 0, differ: 0, unseen: 0, replaced: 0, pieces: 0, sloping: 0 }, took = [], errors = new Map();
  for (const h of houses) { const b = model.find(...centre(h.p)); if (b) (mine.get(b) || mine.set(b, []).get(b)).push(h); }
  const lie = (f, x, y) => { const [a, b, c] = f.p, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], nz = ux * vy - uy * vx; if (Math.abs(nz) < 1e-9) return a[2]; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz; return a[2] - (nx * (x - a[0]) + ny * (y - a[1])) / nz; };
  // The model's heights may stand on another datum than the laser's, and its ground is often the lowest point around the house. So one shift for the whole place
  // is taken from what both see, the middle of all roof differences; each building is then judged by how far its roof lies from the laser after that shift.
  const seen = new Map(); for (const b of model.list) {
    const xs = b.p.map(q => q[0]), ys = b.p.map(q => q[1]), step = Math.max(C, Math.sqrt((Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) / 300)), d = [];
    for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) { if (!inside(x, y, b.p)) continue; const v = at(x, y); if (!v || !(v[0] - v[1] > 1)) continue; let z = -1e9; for (const f of b.roofs) if (inside(x, y, f.p) && !f.holes?.some(h => inside(x, y, h))) z = Math.max(z, lie(f, x, y)); if (z > -1e9) d.push(v[0] - z); }
    seen.set(b, d);
  }
  const mids = [...seen.values()].filter(d => d.length >= 6).map(d => mid(d)), shift = mids.length >= 3 ? mid(mids) : null; count.shift = shift === null ? null : +shift.toFixed(2);
  for (const b of model.list) {
    const d = seen.get(b); if (d.length < 6 || shift === null) { count.unseen++; if (!mine.has(b)) continue; } else { const e = mid(d.map(v => Math.abs(v - shift))); if (e > LASER) { count.differ++; continue; } errors.set(b, +e.toFixed(2)); } took.push(b);
  }
  if (!took.length) return { houses, count };
  const gone = new Set(), facts = new Map(); for (const b of took) { const own = (mine.get(b) || []).filter(h => !gone.has(h)); own.forEach(h => gone.add(h)); count.replaced += own.length; const big = own.filter(h => !h.step && !h.low).sort((p, q) => Math.abs(size(q.p)) - Math.abs(size(p.p)))[0]; if (big) facts.set(b.id, big); }
  const made = modelHouses({ ...model, list: took }, { ground, toRoad, shift, tags: whole => { for (const w of whole) { const f = facts.get(w.b.id); if (f) Object.assign(w, { use: f.use, name: f.name, colour: f.colour, roofColour: f.roofColour, material: f.material, osm: f.osm, floors: f.floors, year: f.year }); } } });
  for (const q of made.houses) { const f = facts.get(q.source.id), e = errors.get(q.source); q.rm = model.from.id; if (e !== undefined) q.roof.e = e; if (f) { for (const k of ['rc', 'no', 'st', 'shops', 'photo', 'front']) if (f[k] !== undefined) q[k] = f[k]; } delete q.piece; delete q.source; delete q.city; }
  count.used = took.length; count.pieces = made.count.pieces; count.sloping = made.count.sloping;
  return { houses: [...houses.filter(h => !gone.has(h)), ...made.houses], count };
}
const mid = a => { const s = [...a].sort((p, q) => p - q); return s[s.length >> 1]; }, size = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
