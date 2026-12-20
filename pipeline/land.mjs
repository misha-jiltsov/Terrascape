// Builds land from data that exists everywhere: heights, a picture from above, land cover, and the mapped water, roads and buildings. The result is cut into square tiles in
// several levels of detail, so that a viewer only needs the fine ones nearby. Used for whole places (without a laser scan) and for the land far around laser places.
import { inside, regionOf, tileLat, tileLon, tileX, tileY } from './region.mjs';
import { createNet, unlessOffline } from './net.mjs';
import { createJob } from './job.mjs';
import { NATIONAL, nationalPhoto, TILED, worldHeights } from './pictures.mjs';
import { readSections } from './sections.mjs';
import { bareGround, groundSources, humps, lay, underTowns } from './bareground.mjs';
import { mosaic, pixelAt } from './mosaic.mjs';
import { P, pack, REACH, spans } from './tiler.mjs';
import { cutTiles } from './threads.mjs';
import { fromTiles, tilesAround } from './map.mjs';
import { buildingsOf, copernicus, landCover } from './world.mjs';
import { addShops, addTags, housesOf, roadFinder, swapParts } from './houses.mjs';
import { averageHeights, AVERAGES } from './worldheights.mjs';
import { findModel, findStreets, findTrees, modelFronts, withModel } from './models.mjs';
import { MOST, streetDetails } from './details.mjs';
import { listedTrees } from './tree-lists.mjs';
import { landViews } from './views.mjs';

export const LAND_FORMAT = 1, T = 64; // cells of height along a tile
const US = [[24.4, 49.5, -125, -66.8], [18.8, 22.4, -160.5, -154.7], [17.8, 18.6, -67.4, -64.5]], inUS = (lat, lon) => US.some(([a, b, c, d]) => lat > a && lat < b && lon > c && lon < d);
// The boxes above also hold parts of Canada and Mexico. The American picture service knows better: it has no tiles there.
export async function settle(job, net, G) {
  if (job.imagery !== 'satellite' && G.HALF <= 8000) { const own = await nationalPhoto(net, G, G.HALF); if (own) job = { ...job, national: own }; }
  if (!inUS(G.lat, G.lon)) return { ...job, us: false }; const { folder, url } = TILED.basemap, z = 14, H = G.HALF; let us = true;
  await net.each([[0, 0], [-H, -H], [H, -H], [H, H], [-H, H]], 5, async ([x, y]) => { const [lon, lat] = G.geo(x, y), i = Math.floor(tileX(lon, z)), j = Math.floor(tileY(lat, z)), b = await net.get(`${folder}/${z}_${i}_${j}.jpg`, url(z, i, j)); if (!b) us = false; }); return { ...job, us };
}
// Where a country publishes the bare ground, the land is kept finer
export const levelsOf = (half, G, job) => Math.max(1, Math.ceil(Math.log2(2 * half / 940))) + (G && (!job?.heights || job.heights === 'auto') && groundSources(G, half).length ? half > 1700 ? 1 : 2 : 0);
// Where heights and pictures come from when nobody chose. In the United States the world height tiles hold bare ground every 10 m, which beats 30 m with treetops.
export const heightsFor = (job, G) => job.heights && job.heights !== 'auto' ? job.heights : job.us ? 'tiles' : 'copernicus';
export const pictureFor = (job, G) => job.imagery === 'satellite' ? 'satellite' : job.national && !job.far ? job.national : job.us ? 'basemap' : 'satellite';

const ROAD = { motorway: 22, trunk: 15, primary: 10, secondary: 8.5, tertiary: 7.5, minor: 6, service: 4, busway: 6, track: 3, path: 1.8, rail: 3.2, raceway: 10, pier: 4 }; // usual widths in metres
const STREAM = { river: 9, canal: 9, stream: 2.6, drain: 2, ditch: 1.6 }, INK = { water: 0, road: 1, path: 2, rail: 3 };
export const COVER = { 10: 'Tree cover', 20: 'Shrubs', 30: 'Grassland', 40: 'Cropland', 50: 'Built-up', 60: 'Bare or sparse', 70: 'Snow and ice', 80: 'Water', 90: 'Wetland', 95: 'Mangroves', 100: 'Moss and lichen' };

// ---------- everything on the map that is drawn on the ground, as lines and areas in local metres
function inkOf({ tiles, z = 14 }, G, half) {
  const areas = [], lines = [], rivers = new Map(), spans = [];
  const box = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of p) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); } return [a, b, c, d]; }, near = b => b[0] < half && b[2] > -half && b[1] < half && b[3] > -half;
  for (const t of tiles) {
    const at = p => G.local([tileLon(t.x + p[0], z), tileLat(t.y + p[1], z)]), L = t.layers;
    // Map tiles cut areas off a little outside their own edge. Those cuts are no shores: an edge that runs along them does not count for the distance to the shore.
    const isCut = (p, q) => (p[0] <= 0 && q[0] <= 0) || (p[0] >= 1 && q[0] >= 1) || (p[1] <= 0 && q[1] <= 0) || (p[1] >= 1 && q[1] >= 1);
    for (const f of L.water || []) {
      if (f.tags.brunnel === 'tunnel' || f.tags.class === 'swimming_pool') continue; const rings = f.rings.filter(r => r.length > 2).map(r => ({ p: r.map(at), cut: r.map((p, i) => isCut(p, r[(i + 1) % r.length])) })); if (!rings.length) continue;
      const b = box(rings.flatMap(r => r.p)); if (near(b)) areas.push({ rings, box: b, kind: f.tags.class === 'ocean' ? 1 : f.tags.class === 'river' ? 3 : 2, dry: f.tags.intermittent === 1 });
    }
    const add = (ring, w, ink, kind) => { const p = ring.map(at), b = box(p); if (p.length > 1 && near(b)) lines.push({ p, w: w / 2, ink, kind, box: b }); };
    for (const f of L.waterway || []) { const c = f.tags.class, name = f.tags['name:latin'] || f.tags.name; if (f.kind !== 2 || !STREAM[c] || f.tags.brunnel === 'tunnel') continue; for (const r of f.rings) add(r, STREAM[c], INK.water, c); if (name && c === 'river') rivers.set(name, 1); }
    for (const f of L.transportation || []) if (f.kind === 2 && ROAD[f.tags.class] && f.tags.brunnel === 'bridge') for (const r of f.rings) for (const q of cutTo(r)) { const p = q.map(at); if (near(box(p))) spans.push({ p, w: ROAD[f.tags.class], k: f.tags.class }); }
    for (const f of L.transportation || []) { const c = f.tags.class; if (f.kind === 2 && ROAD[c] && f.tags.brunnel !== 'tunnel') for (const r of f.rings) add(r, ROAD[c], c === 'rail' ? INK.rail : c === 'path' || c === 'track' ? INK.path : INK.road, c); }
  }
  return { areas, lines, bridges: joinSpans(spans), rivers: [...rivers.keys()].slice(0, 12) };
}
// The part of a line that lies inside its own map tile, 0 to 1. Tiles overlap a little, and a bridge on the border would otherwise be there twice.
function cutTo(r) {
  const out = []; let run = []; for (let i = 1; i < r.length; i++) { const [a, b] = r[i - 1], u = r[i][0] - a, v = r[i][1] - b; let t0 = 0, t1 = 1; for (const [p, q] of [[-u, a], [u, 1 - a], [-v, b], [v, 1 - b]]) if (p) { const t = q / p; if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t); } else if (q < 0) t1 = -1; if (t0 >= t1) { if (run.length > 1) out.push(run); run = []; continue; } if (!run.length || t0 > 0) { if (run.length > 1) out.push(run); run = [[a + u * t0, b + v * t0]]; } run.push([a + u * t1, b + v * t1]); } if (run.length > 1) out.push(run); return out;
}
// Pieces of one bridge, put together again end to end
function joinSpans(list) {
  const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), way = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]), bend = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))); let again = true; while (again) { again = false; for (let i = 0; i < list.length && !again; i++) for (let j = 0; j < list.length && !again; j++) if (i !== j && list[i].k === list[j].k) for (const q of [list[j].p, [...list[j].p].reverse()]) { const p = list[i].p; if (apart(p.at(-1), q[0]) < 1.5 && bend(way(p.at(-2), p.at(-1)), way(q[0], q[1])) < .6) { list[i] = { ...list[i], p: [...p, ...q.slice(1)] }; list.splice(j, 1); again = true; break; } } }
  return list.map(b => ({ w: b.w, k: b.k, p: b.p.map(q => q.map(v => +v.toFixed(1))) }));
}
// ---------- heights
function blur(a, w, r) {
  const line = new Float32Array(w); for (const [s, t] of [[1, w], [w, 1]]) for (let j = 0; j < w; j++) { let m = 0, c = 0; for (let i = -r; i < w; i++) { if (i + r < w) { m += a[j * t + (i + r) * s]; c++; } if (i - r - 1 >= 0) { m -= a[j * t + (i - r - 1) * s]; c--; } if (i >= 0) line[i] = m / c; } for (let i = 0; i < w; i++) a[j * t + i * s] = line[i]; } return a;
}
// Still water is level. Every lake gets one height; rivers are smoothed along themselves so that they only follow the valley.
function calm(H, wet, NN) {
  const seen = new Uint8Array(H.length), levels = { lakes: 0, rivers: 0, sea: 0 }, SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let s = 0; s < H.length; s++) {
    if (!wet[s] || seen[s]) continue; const kind = wet[s], part = [], stack = [s]; seen[s] = 1;
    while (stack.length) { const o = stack.pop(), i = o % NN, j = o / NN | 0; part.push(o); for (const [a, b] of SIDES) { const x = i + a, y = j + b, q = y * NN + x; if (x < 0 || y < 0 || x >= NN || y >= NN || seen[q] || wet[q] !== kind) continue; seen[q] = 1; stack.push(q); } }
    const z = Float32Array.from(part, o => H[o]).sort(), spread = z[z.length * .9 | 0] - z[z.length * .1 | 0]; if (kind !== 3 || spread < 1) { const v = kind === 1 ? Math.min(.2, Math.max(-1, z[z.length >> 1])) : z[z.length * .2 | 0]; for (const o of part) H[o] = v; levels[kind === 1 ? 'sea' : 'lakes']++; continue; }
    levels.rivers++; const index = new Int32Array(H.length === 0 ? 0 : part.length * 9).fill(-1), place = new Map(part.map((o, i) => [o, i])); part.forEach((o, k) => { const i = o % NN, j = o / NN | 0; let q = k * 9; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++, q++) if (i + a >= 0 && i + a < NN) index[q] = place.get((j + b) * NN + i + a) ?? -1; });
    let a = Float32Array.from(part, o => H[o]); for (let k = 0; k < 14; k++) { const b = new Float32Array(a.length); for (let i = 0; i < a.length; i++) { let m = 1e9, t = 0, c = 0; for (let q = i * 9; q < i * 9 + 9; q++) if (index[q] >= 0) { const v = a[index[q]]; m = Math.min(m, v); t += v; c++; } b[i] = k < 3 ? m : t / c; } a = b; } part.forEach((o, i) => { H[o] = a[i]; });
  }
  // The shore itself lies somewhere between a wet point and its dry neighbour, so that neighbour stands just above the water: otherwise the water would climb up the bank
  for (let o = 0; o < H.length; o++) if (!wet[o]) { const i = o % NN, j = o / NN | 0; let v = -1e9; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < NN && y < NN && wet[y * NN + x]) v = Math.max(v, H[y * NN + x]); } if (v > -1e8) H[o] = v + .6; } return levels;
}
// Neighbouring heights are alike, so their differences pack much smaller
function delta(a, w) { const o = new Uint16Array(a.length), b = Buffer.alloc(a.length * 2); for (let i = 0; i < a.length; i++) { o[i] = a[i] - (i % w ? a[i - 1] : i ? a[i - w] : 0); b[i] = o[i] & 255; b[a.length + i] = o[i] >> 8; } return b; }

// G: region. half: half width in metres. Writes ground.bin, cover.bin, wet.bin, land.json and tiles/ below prefix. hole: half width of a square in the middle that another scene fills.
// ringOf: how far the coarse land around a place reaches. It is the horizon, so that no place ends in nothing.
export const ringOf = half => ({ half: Math.max(12000, Math.min(45000, half * 4.5)), level: 4 });
export async function makeLand({ G, half, level = null, job, step, say, out, hole = 0, prefix = '', tag = '', tiles: given, detail = {}, buildings = null, laser = null, bare = !prefix }) {
  level ??= laser ? Math.max(2, Math.round(Math.log2(half / T))) : levelsOf(half, prefix ? null : G, job); const n = T * 2 ** level, C = 2 * half / n, NN = n + 1, from = heightsFor(job, G), colours = pictureFor(job, G), missing = []; let dem, cover, pic, map, laid = null, patched = false;
  await Promise.all([
    !bare || (job.heights && job.heights !== 'auto' && !laser) || job.us && !laser ? null : step(tag + 'bare', 'Download bare-ground heights', async (at, net) => { const scan = laser && await laser; /* the sections of a scan seldom end where the land ends: the strip beyond them was filled with satellite heights, roofs and all, and the ground there bulged by metres (0.9.37) */ const open = scan && Array.from({ length: 961 }, (_, k) => isNaN(scan.height((k % 31 / 15 - 1) * half, ((k / 31 | 0) / 15 - 1) * half))).filter(Boolean).length; laid = !scan || scan.bare || open ? await bareGround(net, G, half, C, say) : null; if (open) say(`${Math.round(open / 9.61)}% of the land lies beyond the laser sections and gets its ground ${laid ? 'from the bare-ground heights of the country' : 'from the world-wide heights'}`); patched = !!open && !laid; if (scan) { const beyond = laid; laid = { height: (x, y) => { const h = scan.height(x, y); return isNaN(h) && beyond ? beyond.height(x, y) : h; }, source: 'laser-scan', spacing: 1 }; } return { note: laid ? '' : 'none are published here' }; }),
    step(tag + 'dem', 'Download heights', async (at, net) => {
      const tiles = () => worldHeights(net, G, half + 200, half > 16000 ? 12 : half > 5100 ? 13 : 14).then(height => ({ height, spacing: 10, source: 'terrain-tiles', used: {} })); if (from === 'tiles') { dem = await tiles(); return; }
      try { dem = await copernicus(net, G, half); if (!dem.used[30] && !dem.used[90]) { const t = await tiles(); let land = 0; for (let k = 0; k < 400; k++) if (t.height((k % 20 / 10 - .95) * half, ((k / 20 | 0) / 10 - .95) * half) > 3) land++; if (land > 20) { dem = t; say('The Copernicus heights have no file here; the world height tiles are used', 'warning'); } } } catch (e) { if (e.offline) throw e; say(`The Copernicus heights could not be had. ${e.message} The world height tiles are used instead.`, 'warning'); dem = await tiles(); }
      if (dem.source === 'copernicus-90') missing.push('Heights are published only every 90 m here, so small hills and valleys are missing.');
    }),
    step(tag + 'cover', 'Download land cover', async (at, net) => { cover = await landCover(net, G, half, C).catch(e => { if (e.offline) throw e; say(`Land cover could not be had. ${e.message}`, 'warning'); missing.push('Land cover could not be downloaded, so no forests are drawn.'); return Object.assign(() => 0, { files: -1 }); }); if (!cover.files) missing.push('No land cover is published here, so no forests are drawn.'); }),
    step(tag + 'picture', 'Download the picture from above', async (at, net) => { pic = await mosaic(net, G, half + 20, colours, detail.z, at); }),
    given ? null : step(tag + 'map', 'Download the street map', async (at, net) => { map = await tilesAround(net, G, half + 20, detail.coarse ? (half > 20000 ? 10 : 11) : 14); }),
  ]);
  map ||= given; const ink = inkOf(map, G, half + REACH + 5);

  // ---------- heights, land cover and water on the finest grid
  const H = new Float32Array(NN * NN), cls = new Uint8Array(n * n), wet = new Uint8Array(NN * NN);
  const { seen, levels } = await step(tag + 'land', 'Shape the land', async at => {
    for (let j = 0; j < NN; j++) { for (let i = 0; i < NN; i++) H[j * NN + i] = dem.height(i * C - half, j * C - half); if (j % 64 === 0) { at(.5 * j / NN, ''); await null; } }
    const seen = {}; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = cover((i + .5) * C - half, (j + .5) * C - half); cls[j * n + i] = k; seen[k] = (seen[k] || 0) + 1; }
    const from = v => Math.max(0, Math.ceil((v + half) / C)), to = v => Math.min(n, Math.floor((v + half) / C));
    for (const a of ink.areas) if (!a.dry) for (let j = from(a.box[1]); j <= to(a.box[3]); j++) { const xs = spans(a, j * C - half + 1e-4); for (let q = 0; q + 1 < xs.length; q += 2) for (let i = from(xs[q]); i <= to(xs[q + 1]); i++) if (wet[j * NN + i] !== 1) wet[j * NN + i] = a.kind; }
    at(.7, ''); const homes = buildings ? await buildings : []; if (patched && dem.source !== 'terrain-tiles') underTowns(H, cls, NN, C, half, homes); if (laid) { const share = lay(H, NN, C, half, laid); if (laser) even(H, NN); dem = { ...dem, source: laid.source, spacing: laid.spacing }; say(`The bare ground is measured on ${Math.round(share * 100)}% of this land; gaps are closed from their edges`); } else if (dem.source !== 'terrain-tiles') { const most = underTowns(H, cls, NN, C, half, homes); if (most > 1) say(`Roofs were taken out of the satellite heights: up to ${most.toFixed(0)} m`); } if (!prefix && !laid) { const b = humps(H, cls, NN, C); say(`Check for humps between houses: ${(b.share * 100).toFixed(1)}% of the built-up ground stands more than 2.5 m above its surroundings, the highest by ${b.high.toFixed(1)} m`, b.share > .03 ? 'warning' : 'info'); } at(.85, ''); return { seen, levels: calm(H, wet, NN) };
  });
  const low = H.reduce((a, b) => Math.min(a, b), 1e9), high = H.reduce((a, b) => Math.max(a, b), -1e9), base = Math.floor(low), unit = Math.max(.02, (high - base) / 65000), packed = Uint16Array.from(H, v => Math.round((v - base) / unit));

  // ---------- tiles: from the finest up, each coarser one made from its four children
  const finest = pixelAt(G, pic.z), picLevel = Math.min(level, Math.max(0, Math.ceil(Math.log2(2 * half / (P * finest)) - .2))), index = {};
  await step(tag + 'tiles', 'Cut tiles', async at => {
    await cutTiles({ ink, level, picLevel, half, hole, picture: pic.parts, out: (f, d) => out(prefix + 'tiles/' + f, d), index, at: (n, all) => at(n / all, `${n} of ${all}`) }); return { note: `${Object.keys(index).length} tiles` };
  });
  const json = { format: LAND_FORMAT, half, level, picLevel, cell: C, n, base, unit, low, high, hole, heights: dem.source, spacing: dem.spacing, picture: colours, pixel: +finest.toFixed(2), cover: cover.files > 0, seen, levels, rivers: ink.rivers, tiles: index, edition: map.edition };
  await out(prefix + 'ground.bin', pack(delta(packed, NN))); await out(prefix + 'cover.bin', pack(cls)); await out(prefix + 'wet.bin', pack(wet)); await out(prefix + 'land.json', JSON.stringify(json));
  return { json, H, cls, wet, NN, n, C, map, ink, missing, pic };
}

// Coarse land around a place. A place can do without it, so a failure here only leaves a note.
export const ringZoom = (half, colours) => colours === 'satellite' ? Math.min(13, 12 + (half < 20000 ? 1 : 0)) : half > 25000 ? 13 : 14;
// The scan has small bumps where cars and bushes stood. Two passes over the direct neighbours take them out; slopes and banks stay.
function even(H, N) { for (let k = 0; k < 2; k++) { const A = H.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const o = j * N + i, l = [A[o], A[o - 1], A[o + 1], A[o - N], A[o + N]].sort((a, b) => a - b); H[o] = (l[1] + l[2] + l[3]) / 3; } } }
// Houses that a laser scan measured, in the form of those from world-wide data. count: how many heights are known from what
function withLaser(r, scan, mapped, base, o) {
  const list = mapped.list, found = scan.houses.map(h => { const f = { ...h.roof }; for (const z of ['z', 'r']) if (f[z] !== undefined) f[z] = +(f[z] - base).toFixed(2); if (f.rings) f.rings = f.rings.map(([z, k]) => [+(z - base).toFixed(2), k]); const top = f.z ?? f.r, g = +(h.g - base).toFixed(2); return { ...h, g, roof: f, h: +(top - g).toFixed(1), how: 'laser', scanned: 1 }; }).filter(h => h.h > 1.5); addTags(found, list); { const by = new Map(found.map(h => [h.id, h])); for (const t of found) { const h = t.tower && by.get(t.of); if (h) for (const k of ['use', 'name', 'material', 'colour', 'osm']) t[k] ??= h[k]; } } // a steeple is a church as well
  const own = swapParts(found, { list, gone: mapped.gone?.filter(b => scan.has(...b.mid)) }, o);
  r.houses = [...own, ...r.houses]; r.found += own.length; r.count.laser += own.length;
}
const boxesOf = (sections, G) => sections.map(s => { const [x, y] = s.split('/').map(Number), a = G.local([tileLon(x, 16), tileLat(y + 1, 16)]), b = G.local([tileLon(x + 1, 16), tileLat(y, 16)]); return [...a, ...b].map(v => +v.toFixed(1)); });
export async function makeRing({ G, half, level, hole, job, step, say, out }) {
  try { return await makeLand({ G, half, level, hole, job: { ...job, far: true, heights: half > 16000 ? 'tiles' : job.heights }, say, out, prefix: 'land/', tag: 'ring-', step: (id, name, work) => step(id, `${name}, far around`, work), detail: { z: ringZoom(half, pictureFor({ ...job, far: true }, G)), coarse: true } }); }
  catch (e) { if (e.offline) throw e; say(`The land far around could not be had, so the place ends at its edge. ${e.message}`, 'warning'); return null; }
}

// The city around a place from a laser scan, 5 km across: the same land and the same kind of houses as in a place from world-wide data, saved as a place of its own in town/.
// given: the map tiles. buildings: promise of buildingsOf. inner: promise of { base, houses }, the finished middle. hole: half width of the middle
export async function makeTown({ G, half, hole, job, step, say, out, given, buildings, inner }) {
  try {
    const sharp = job.national ? 16 : undefined, land = await makeLand({ G, half, level: 3, hole, job: { ...job, heights: 'auto' }, step: (id, name, work) => step(id, `${name}, around`, work), say, out, tiles: given, prefix: 'town/', tag: 'town-', bare: true, buildings: buildings.then(b => b?.list || []), detail: { z: sharp } }), all = await buildings, { base, houses: mine } = await inner; if (!all) return null;
    return await step('town-houses', 'Raise the buildings around', async () => {
      const { NN, C, ink, json } = land, ground = (x, y) => { const u = Math.max(0, Math.min(NN - 1.001, (x + half) / C)), v = Math.max(0, Math.min(NN - 1.001, (y + half) / C)), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * NN + i; return (land.H[o] * (1 - a) + land.H[o + 1] * a) * (1 - b) + (land.H[o + NN] * (1 - a) + land.H[o + NN + 1] * a) * b - base; };
      const roads = ink.lines.filter(l => l.ink).map(l => ({ t: { motorway: 'primary', trunk: 'primary', minor: 'residential' }[l.kind] || l.kind, w: +(l.w * 2).toFixed(1), p: l.p.map(p => p.map(v => +v.toFixed(1))) })), edge = mine.filter(h => h.p.some(p => Math.abs(p[0]) > hole - 30 || Math.abs(p[1]) > hole - 30));
      const { houses, found } = housesOf(all.list, { ground, lat: G.lat, roads, half, most: 40000, contains: (x, y) => !(Math.abs(x) < hole && Math.abs(y) < hole) && !edge.some(h => inside(x, y, h.p)) });
      for (const h of houses) { h.rc = [...land.pic.at(h.p.reduce((s, p) => s + p[0], 0) / h.p.length, h.p.reduce((s, p) => s + p[1], 0) / h.p.length)].map(Math.round); h.p = h.p.map(p => p.map(v => +v.toFixed(1))); delete h.by; delete h.osm; delete h.of; }
      addShops(houses, fromTiles(given.tiles, G, half).shops); await out('town/place.json', JSON.stringify({ half, houses, trees: [], roads, bridges: ink.bridges, parks: [], views: {} })); if (found > houses.length) say(`${(found - houses.length).toLocaleString('en')} of the ${found.toLocaleString('en')} buildings around are left out, the smallest and farthest first`); return { houses: houses.length, imagery: json.picture, note: `${houses.length.toLocaleString('en')} buildings` };
    });
  } catch (e) { if (e.offline) throw e; say(`The city around could not be built, so simple blocks stand there. ${e.message}`, 'warning'); return null; }
}

// ---------- a whole place without a laser scan
// index: the list of laser scans, when the place is to have laser detail (job.kind 'laser')
export async function buildLand(job, { cache, places, tell, index = null }) {
  const G = regionOf(job.outline, 0, job.outlines), H = G.HALF, net = createNet(cache), J = createJob({ job, net, places, tell }), { step, say, out } = J, km = (2 * H / 1000).toFixed(1); await J.begin();
  try {
    say(`Building ${job.name}: ${km} × ${km} km around ${G.lat.toFixed(5)}, ${G.lon.toFixed(5)}${index ? ', with laser detail' : ', from world-wide data'}`); job = await settle(job, net, G); let mapped = { list: [] }, homesKnown; const homes = new Promise(r => { homesKnown = r; }); if (job.buildings === false) homesKnown([]); if (job.national) say(`Photo from above: ${NATIONAL.find(s => s.id === job.national).name}, ${NATIONAL.find(s => s.id === job.national).short}`);
    let scan = null; const laser = index ? step('sections', 'Read the laser scan, section by section', async (at, net) => { scan = await readSections({ net, G, job, index, say, at }); if (!scan) throw new Error('No laser scan covers this region.'); return Object.assign(scan, { note: `${scan.houses.length} buildings, ${scan.trees.length} trees` }); }) : null; laser?.catch(() => {});
    let details = null, model = null, shapes = null, grown = null; const wide = job.ring === false ? null : ringOf(H), [land, , ring] = await Promise.all([makeLand({ G, half: H, job, step, say, out, buildings: homes, laser }), job.buildings === false ? null : step('buildings', 'Download buildings', async (at, net) => { mapped = await buildingsOf(net, G, H, say).catch(e => { if (e.offline) throw e; say(`The list of buildings could not be had. ${e.message}`, 'warning'); return { list: [], failed: true }; }); homesKnown(mapped.list); }), wide && makeRing({ G, hole: H, job, step, say, out, ...wide }), job.buildings === false || index ? null : step('model', 'Look for an official 3D city model', async (at, net) => { if (H <= MOST && job.details !== false) { shapes = await findStreets(net, G, H).catch(unlessOffline(() => null)); grown = await findTrees(net, G, H).catch(unlessOffline(() => null)); } model = await findModel(net, G, H, say, at).catch(e => { if (e.offline) throw e; say(`The 3D city model could not be had, so buildings come from the map. ${e.message}`, 'warning'); return null; }); return { note: model ? `${model.list.length.toLocaleString('en')} surveyed buildings` : 'none is published here' }; }), H > MOST || job.details === false ? null : step('details', 'Download street details', async (at, net) => { details = await streetDetails(net, G, H, say); })]);
    let treeList; if (details && job.trees !== false) { const l = await step('trees', 'Look for a list of street trees', async (at, net) => ({ l: await listedTrees(net, G, H).catch(unlessOffline(() => null)) })); if (l.l?.list.length) { const near = new Set(), key = (x, y) => `${Math.round(x / 3)},${Math.round(y / 3)}`; for (const t of l.l.list) near.add(key(t.x, t.y)); details.trees = [...l.l.list.filter(t => G.built(t.x, t.y)).map(t => [t.x, t.y, t.h || t.usual, t.r * 2, t.k === 'cone' ? 1 : 0]), ...details.trees.filter(t => !near.has(key(t[0], t[1])))]; treeList = { id: l.l.id, known: 0, added: l.l.list.length }; say(`The city's list adds ${l.l.list.length.toLocaleString('en')} trees`); } }
    if (grown && details) { const old = details.trees, far = grown.filter(t => !old.some(o => Math.hypot(o[0] - t[0], o[1] - t[1]) < 3)); details.trees = [...old, ...far.map(t => [...t, 0])]; details.counts.trees = { ...(details.counts.trees || { estimated: 0 }), mapped: (details.counts.trees?.mapped || 0) + far.length }; say(`${far.length} surveyed trees of the 3D city model were added`); }
    if (shapes && details) { details.shapes = shapes; say(`The streets are surveyed as well: ${shapes.length.toLocaleString('en')} pieces of carriageway, pavement and islands`); }
    const { json, NN, C, missing, ink } = land, number = v => v.toLocaleString('en'); if (mapped.failed) missing.push('The list of buildings could not be downloaded, so none are drawn. Building this place again may help.');
    const ground = (x, y) => { const u = Math.max(0, Math.min(NN - 1.001, (x + H) / C)), v = Math.max(0, Math.min(NN - 1.001, (y + H) / C)), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * NN + i; return (land.H[o] * (1 - a) + land.H[o + 1] * a) * (1 - b) + (land.H[o + NN] * (1 - a) + land.H[o + NN + 1] * a) * b - json.base; };
    const roads = ink.lines.filter(l => l.ink).map(l => ({ t: { motorway: 'primary', trunk: 'primary', minor: 'residential' }[l.kind] || l.kind, w: +(l.w * 2).toFixed(1), p: l.p.map(p => p.map(v => +v.toFixed(1))) }));
    const { houses, found, count } = await step('houses', 'Raise the buildings', async (at, net) => { const unknown = scan ? 0 : mapped.list.filter(b => !b.h && !b.floors && !b.part && !model?.has(...b.mid)).length, average = unknown > 4 ? await averageHeights(net, G, H).catch(unlessOffline(e => (say(`The average heights could not be had. ${e.message}`, 'warning'), null))) : null, r = housesOf(mapped.list, { average, ground, lat: G.lat, roads, half: H, contains: scan ? (x, y) => G.built(x, y) && !scan.has(x, y) : model ? (x, y) => G.built(x, y) && !model.has(x, y) : G.built }); if (model) withModel(r, model, mapped.list, { ground, toRoad: roadFinder(roads) }); if (scan) { withLaser(r, scan, mapped, json.base, { ground, contains: G.built, half: H, roads }); const ponds = [...ink.areas.filter(a => !a.dry), ...(details?.areas || []).filter(a => a.k === 'water').map(a => ({ rings: [a], box: [Math.min(...a.p.map(p => p[0])), Math.min(...a.p.map(p => p[1])), Math.max(...a.p.map(p => p[0])), Math.max(...a.p.map(p => p[1]))] }))], wetAt = (x, y) => ponds.some(a => x > a.box[0] && y > a.box[1] && x < a.box[2] && y < a.box[3] && a.rings.reduce((n, r) => n ^ inside(x, y, r.p), 0)); scan.cars = scan.cars.filter(c => !wetAt(c.x, c.y)); scan.trees = scan.trees.map(t => { if (!wetAt(t.x, t.y)) return t; for (let d = 1; d <= 5; d++) for (let a = 0; a < 8; a++) { const x = +(t.x + Math.cos(a * .785) * d).toFixed(2), y = +(t.y + Math.sin(a * .785) * d).toFixed(2); if (!wetAt(x, y)) return { ...t, x, y }; } return null; }).filter(Boolean); } return { ...r, note: `${number(r.houses.length)} buildings` }; });
    const air = model && await step('walls', 'Read walls and windows from pictures taken from the air', async (at, net) => { const f = await modelFronts(net, model, houses, at); return Object.assign(f || {}, { note: f ? `${f.count.windows.toLocaleString('en')} windows on ${f.count.rows.toLocaleString('en')} walls` : 'no pictures' }); }); if (air?.fronts) { await out('air-fronts.json', JSON.stringify({ licence: air.licence, source: air.source, fronts: air.fronts })); delete air.fronts; } for (const h of houses) { delete h.piece; delete h.source; }
    for (const h of houses) if (!h.scanned && !h.roofSeen) h.rc = [...land.pic.at(h.p.reduce((s, p) => s + p[0], 0) / h.p.length, h.p.reduce((s, p) => s + p[1], 0) / h.p.length)].map(Math.round);

    if (scan) missing.push(`${scan.bare ? `${scan.bare} of ${scan.sections.length} sections have no laser scan. ` : ''}Most heights and roofs are measured by laser from the air. Windows, doors and most wall colours are invented.`);
    // ---------- what is not known, in plain words. The Build panel and the place itself show these sentences.
    if (!model && found > houses.length) missing.push(`${number(found - houses.length)} of the ${number(found)} mapped buildings are left out, the smallest and farthest first.`);
    if (houses.length) missing.push(`The height is known for ${number(count.map + count.laser + count.floors + (count.model || 0))} of ${number(found)} buildings${count.area ? `, and ${number(count.area)} are as high as their neighbourhood is on average` : ''}${count.picture ? `, and was worked out from pictures by others for ${number(count.picture)}` : ''}. The rest have a usual height for their kind.`, `The roof shape is mapped for ${number(count.roofs)} buildings. The rest have a usual one for the region.`); else if (!mapped.failed && job.buildings !== false) missing.push('No buildings are mapped here.');
    if (json.heights.startsWith('copernicus')) missing.push(`Heights are measured every ${json.heights.endsWith('90') ? 90 : 30} m and include treetops and roofs. In towns the ground under the houses is worked out from its surroundings.`);
    if (!scan) missing.push('Single trees are not known. Forests stand where satellites saw trees, but the position, size and kind of each tree is made up.'); missing.push(`The picture has pixels of ${json.picture === 'satellite' ? '10 m' : `about ${json.pixel.toFixed(1)} m`}. Finer detail on the ground is made up from the land cover.`); if (ink.areas.length || ink.lines.some(l => !l.ink)) missing.push('The depth of water is not known. Rivers and streams that are mapped only as a line have a usual width.');
    const cover = Object.fromEntries(Object.entries(json.seen).filter(([k]) => +k).map(([k, v]) => [k, +(100 * v / json.n ** 2).toFixed(1)])), views = landViews({ ...land, base: json.base, half: H, houses, roads, ground });
    const about = await step('save', 'Save the place', async () => {
      const meta = { id: job.id, kind: 'land', name: job.name, where: job.where, lat: G.lat, lon: G.lon, sea: json.base, half: H, outline: job.outline, outlines: job.outlines, square: !!G.square, entry: views.entry, made: new Date().toISOString(), format: 2, imagery: json.picture, heights: json.heights, model: model ? { id: model.from.id, name: model.from.name, licence: model.from.licence, credit: model.from.credit, page: model.from.page, cities: model.cities, year: model.year, buildings: model.list.length, walls: air?.count } : undefined, averages: count.area ? AVERAGES : undefined, treeList, scans: scan?.scans || [], laser: scan ? { sections: scan.sections, bare: scan.bare, roofError: scan.roofError, right: scan.right, points: scan.points } : undefined, map: json.edition, buildings: mapped.release, ring: ring ? wide.half : 0, options: { buildings: job.buildings !== false, trees: job.trees !== false, heights: job.heights || 'auto', imagery: json.picture }, counts: { houses: houses.length, trees: scan?.trees.length || 0, cars: scan?.cars.length || 0, towers: 0 }, heightsOf: count, cover, range: [Math.round(json.low), Math.round(json.high)], missing, estimate: job.estimate || null };
      if (details) await out('details.json', JSON.stringify(details)); await out('place.json', JSON.stringify({ half: H, ...Object.fromEntries(['lat', 'lon', 'sea', 'id', 'name', 'where', 'square'].map(k => [k, meta[k]])), shape: G.square || G.shapes ? null : G.shape.map(p => p.map(v => +v.toFixed(1))), views, houses, trees: scan ? scan.trees.map(t => [t.x, t.y, t.h, t.r, ...t.c]) : [], cars: scan?.cars, scanned: scan ? boxesOf(scan.sections, G) : undefined, roads, bridges: ink.bridges, parks: [], rivers: json.rivers })); return J.finish(meta);
    });
    say(`${job.name} is ready after ${Math.round(about.measured.seconds)} seconds`); return about;
  } catch (e) { await J.abandon(); throw e; }
}
