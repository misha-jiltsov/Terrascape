// Cuts a part out of a place. The part is a complete place of its own, with the town and the land around it when there were any.
import { between, regionOf, squareAround, squareRegion } from './frame.js';
import { groupsOf, mergeHouses, shared } from './lists.js';
import { movers } from './move.js';
import { corners } from './rules.js';
import { clamp, gentle, heightOn, sheet, writeLand } from './sheets.js';
import { cropLines, lay, listsOf, NONE, treeRow, viewsFor } from './sides.js';
import { GOOD } from './tiles.js';
import { openWorld } from './world.js';

const toJson = v => new TextEncoder().encode(JSON.stringify(v)), bytes = a => new Uint8Array(a.buffer, a.byteOffset, a.byteLength), r2 = v => Math.round(v * 100) / 100;
export const infoOf = l => ({ heights: l.json.heights, spacing: l.json.spacing, picture: l.json.picture, pixel: l.json.pixel, levels: l.json.levels, rivers: l.json.rivers, edition: l.json.edition });
export const picLevelFor = (half, level, finest) => Math.min(level, Math.max(0, Math.ceil(Math.log2(2 * half / (512 * finest)) - .2)));
export const countsOf = (D, cars) => ({ houses: D.houses.length, trees: D.trees.length, cars: (cars || []).length, towers: 0 });
// The square that is cut out for a box: around its middle, but no further than the place reaches
export function squareFor([a, b, c, d], half) { const h = Math.min(half, Math.max(30, Math.ceil(Math.max(c - a, d - b) / 12 - .01) * 6)), hold = v => Math.max(-half + h, Math.min(half - h, v)); return { x: hold((a + c) / 2), y: hold((b + d) / 2), half: h }; }

// Only the nearest part of the far city: the place needs some ground to stand on
async function farAround(q, sky, R, files, out, pics) {
  const n = Math.min(q.n, Math.ceil(2 * R / q.c / 4) * 4), at = v => clamp(Math.round((-n * q.c / 2 - v) / q.c / 2) * 2, 0, q.n - n), i0 = at(q.x0), j0 = at(q.y0), b = files.get('far.bin'), Z = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), F = new Int16Array(n * n); for (let j = 0; j < n; j++) F.set(Z.subarray((j0 + j) * q.n + i0, (j0 + j) * q.n + i0 + n), j * n); out.set('far.bin', bytes(F)); out.set('built.bin', new Uint8Array(Math.ceil(n * n / 8))); /* only the ground around: the houses there were not exported */
  const p = await pics.decode(files.get('far.jpg')), s = p.w / q.n, W = Math.floor(n * s / 4) * 4, x0 = Math.round(i0 * s), y0 = Math.round((q.n - j0 - n) * s), T = new Uint8ClampedArray(W * W * 4); for (let y = 0; y < W; y++) { const o = ((y0 + y) * p.w + x0) * 4; T.set(p.data.subarray(o, o + W * 4), y * W * 4); } out.set('far.jpg', await pics.encode(T, W, W, .88));
  const f = { ...q, x0: r2(q.x0 + i0 * q.c), y0: r2(q.y0 + j0 * q.c), w: n * q.c, n }; out.set('far.json', toJson(f)); out.set('skyline.json', toJson(sky.filter(s => s.p.every(([x, y]) => x > f.x0 && y > f.y0 && x < f.x0 + f.w && y < f.y0 + f.w))));
}

// want: { box: [x0, y0, x1, y1] in the metres of the place, only: numbers of buildings (then nothing else is taken along but the bare ground) }. around: false leaves out the town and the land around
export async function cropPlace(files, want, pics, { around = true, name = null, lean = false, tell = async () => {} } = {}) {
  const w = await openWorld(files, pics), f = w.frame, q = squareFor(want.box, f.half), to = squareAround([f.geo(q.x - q.half, q.y - q.half), f.geo(q.x + q.half, q.y + q.half)], f.sea), back = between(to, f), t = between(f, to), whole = squareRegion(to.half), out = new Map(), { half } = to, shape = f.half;
  let L = lay(NONE, listsOf(w, to, w.wide ? 'land' : 'laser'), whole);
  if (want.only) { const only = new Set(want.only.map(String)), list = L.houses.filter(h => only.has(String(h.id)) || only.has(String(h.of ?? h.id))), kept = new Set(list.map(h => String(h.of ?? h.id))), pick = x => x && { ...x, fronts: Object.fromEntries(Object.entries(x.fronts).filter(([, q]) => kept.has(String(q.of)))) }; if (!list.length) throw new Error('This building is not in the place'); L = { ...L, houses: list, air: pick(L.air), fronts: pick(L.fronts), trees: [], cars: [], details: null }; }
  const sheets = [...(w.ring ? [sheet(w.ring, back)] : []), ...(w.town?.land ? [sheet(w.town.land, back)] : []), sheet(w.main, back)], ground = (x, y) => { const z = heightOn(sheets, clamp(x, -half, half), clamp(y, -half, half)); return (z === z ? z : f.sea) - f.sea; };
  const D = { half, lat: to.lat, lon: to.lon, sea: f.sea, id: w.about.id, name: name || w.about.name, where: w.about.where, square: true, shape: null, views: viewsFor(w.D.views, t, half, ground, L), houses: L.houses, roads: L.roads, parks: L.parks };
  if (w.wide) {
    Object.assign(D, { trees: L.scanned.length ? L.trees.map(treeRow) : [], bridges: L.bridges, rivers: L.rivers, ...(L.scanned.length ? { cars: L.cars, scanned: L.scanned } : {}) }); const j = w.main.json, level = clamp(Math.ceil(Math.log2(half / shape) + j.level - .01), 1, 8);
    await writeLand({ lean, at: '', half, level, picLevel: picLevelFor(half, level, j.pixel || w.main.res), base: j.base, unit: j.unit, info: infoOf(w.main) }, sheets, out, pics, tell);
  } else {
    const C = w.D.cell, n = Math.round(2 * half / C), G = new Float32Array(n * n), S = new Float32Array(n * n), hold = v => clamp(v, -shape, shape); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const p = back.to((x + .5) * C - half, (y + .5) * C - half); G[y * n + x] = w.main.z(hold(p[0]), hold(p[1])) - f.sea; S[y * n + x] = w.main.top(hold(p[0]), hold(p[1])) - f.sea; }
    Object.assign(D, { cell: C, n, trees: L.trees, ...(w.D.water ? { water: L.water } : {}) }); out.set('ground.bin', bytes(G)); out.set('surface.bin', bytes(S)); out.set('cars.json', toJson(L.cars)); await w.main.load();
    for (const [n0, ask] of [['aerial.jpg', 'rgb'], ['light.jpg', 'dark']]) { if (!files.has(n0)) continue; const p = clamp(Math.round(2 * half / w.main.res / 4) * 4, 64, 4096), /* graphics chips pack pictures in squares of 4 pixels */ T = new Uint8ClampedArray(p * p * 4).fill(255), o = [0, 0, 0]; for (let j = 0; j < p; j++) for (let i = 0; i < p; i++) { const q = back.to((i + .5) / p * 2 * half - half, half - (j + .5) / p * 2 * half); w.main[ask](hold(q[0]), hold(q[1]), o); const s = (j * p + i) * 4; T[s] = o[0]; T[s + 1] = o[1]; T[s + 2] = o[2]; } out.set(n0, await pics.encode(T, p, p, lean ? GOOD[n0] : .88)); await tell('picture', 0); }
    // the far city keeps its own squares; only its corner has moved
    const far = JSON.parse(new TextDecoder().decode(files.get('far.json'))), q = { ...far, x0: r2(far.x0 + t.tx), y0: r2(far.y0 + t.ty) }, sky = (w.sky || []).map(movers(t).thing);
    if (around) { out.set('far.json', toJson(q)); for (const n0 of ['far.bin', 'far.jpg', 'built.bin']) if (files.has(n0)) out.set(n0, files.get(n0)); if (w.sky) out.set('skyline.json', toJson(sky)); } else await farAround(q, sky, half + 200, files, out, pics);
  }
  let town, ring = 0; const blurry = r => sheets.map(s => ({ ...s, src: gentle(s.src, r) }));
  if (around && w.ring) { const j = w.ring.json; await writeLand({ lean, at: 'land/', half: j.half, level: j.level, picLevel: j.picLevel, hole: w.town?.land ? Math.min(j.hole, w.town.land.half - 10) : half, base: j.base, unit: j.unit, n: j.n, info: infoOf(w.ring) }, blurry(w.ring.res / 3), out, pics, tell); ring = j.half; }
  if (around && w.town?.land) { // what stood beside the part is the town around it now
    const j = w.town.land.json, big = squareRegion(j.half), m = listsOf({ ...w, wide: true, D: { houses: w.town.houses, trees: [], roads: w.town.roads, bridges: w.town.bridges, parks: [] }, details: null, air: null, fronts: null }, to, 'land'), mine = listsOf(w, to, 'land'), all = mergeHouses(m.houses, mine.houses, regionOf([corners(f).map(to.local)])).houses, taken = new Set(L.houses.map(h => String(h.of ?? h.id))), edge = groupsOf(L.houses);
    const keep = groupsOf(all).filter(g => big.has(...g.m) && !whole.has(...g.m) && !taken.has(g.id) && !edge.some(e => shared(e, g) > .2)).flatMap(g => g.list);
    await writeLand({ lean, at: 'town/', half: j.half, level: j.level, picLevel: j.picLevel, hole: half, base: j.base, unit: j.unit, n: j.n, info: infoOf(w.town.land) }, blurry(w.town.land.res / 3), out, pics, tell); out.set('town/place.json', toJson({ half: j.half, houses: keep, trees: [], roads: cropLines(m.roads, big), bridges: cropLines(m.bridges, big), parks: [], views: {} })); town = w.about.town;
  }
  if (L.details) out.set('details.json', toJson({ ...L.details, half })); if (L.air) out.set('air-fronts.json', toJson(L.air)); if (L.fronts) out.set('fronts.json', toJson(L.fronts)); out.set('place.json', toJson(D));
  const a = w.about; out.set('about.json', toJson({ ...a, half, lat: to.lat, lon: to.lon, outline: corners(to), outlines: undefined, square: true, entry: D.views.entry, name: D.name, ring, town, only: want.only ? true : undefined, counts: countsOf(D, w.wide ? D.cars : L.cars), from: a.from || { made: a.made, lat: a.lat, lon: a.lon } })); return out;
}
