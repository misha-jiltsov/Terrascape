// Loads land that pipeline/land.mjs made: heights, land cover and water on one grid, and the list of its tiles. Also makes a whole place out of it when no laser scan exists.
import { giveFronts } from './fronts.js';
import { readColours } from './colours.js';
import { settleWalls } from '../scene/walls.js';
import { clamp } from '../core/util.js';
import { coverOf } from './cover.js';
import { outlinesOf } from './outlines.js';
import { FROM, treeEvidence } from './evidence.js';
import { joinStreets } from './layout.js';
import { oneGround } from './oneGround.js';
import { mendHouses } from './sound.js';
import { settleChurches } from './churches.js';
import { settleUses } from './uses.js';
import { leafyRoofs, levelRoofs, seatSteps } from './level.js';
import { oneRoof } from './oneRoof.js';
import { deckOf, joinDecks } from './river.js';
import { digBrooks } from './brook.js';

const HOME = new URL('../../', import.meta.url); // also right inside a worker, whose own address is another one
export const fetchOk = async u => { const r = await fetch(new URL(u, HOME), { cache: 'no-cache' }); if (!r.ok) throw new Error(`${u} could not be loaded (${r.status})`); return r; };
export const unpack = async u => new Uint8Array(await new Response((await fetchOk(u)).body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
const insideOf = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
// Which way the nearest street runs, for squares of 4 m: 1 to 255 for 0 to 180 degrees, spread up to 60 m from the street and 0 beyond. Paved yards and forecourts are laid along it
function waysOf(st, HALF) {
  const n = Math.ceil(HALF / 2), of = new Uint8Array(n * n), c = 2 * HALF / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = st.at((i + .5) * c - HALF, (j + .5) * c - HALF); if (q.ux || q.uy) of[j * n + i] = 1 + Math.round((Math.atan2(q.uy, q.ux) / Math.PI + 2) % 1 * 254); }
  let edge = []; for (let o = 0; o < n * n; o++) if (of[o]) edge.push(o); for (let k = 0; k < 15 && edge.length; k++) { const next = []; for (const o of edge) { const i = o % n; for (const q of [i ? o - 1 : -1, i < n - 1 ? o + 1 : -1, o - n, o + n]) if (q >= 0 && q < n * n && !of[q]) { of[q] = of[o]; next.push(q); } } edge = next; } return { n, of };
}
const toLine = (x, y, [a, b], [c, d]) => { const u = c - a, v = d - b, t = clamp(((x - a) * u + (y - b) * v) / (u * u + v * v || 1)); return Math.hypot(x - a - t * u, y - b - t * v); };

// Only the heights, as the whole numbers they were stored in: half the memory of loadLand. For the workers that shape tiles.
// bed: what digBrooks changed
export async function loadHeights(path, sea, bed = null) {
  const j = await (await fetchOk(path + 'land.json')).json(), gz = await unpack(path + 'ground.bin'), N = j.n + 1, raw = new Uint16Array(N * N);
  for (let i = 0; i < raw.length; i++) raw[i] = (gz[i] | gz[raw.length + i] << 8) + (i % N ? raw[i - 1] : i ? raw[i - N] : 0); let brook = null; if (bed) { bed.at.forEach((o, i) => { raw[o] = bed.raw[i]; }); brook = new Uint8Array(N * N); for (const o of bed.wet) brook[o] = 1; for (const o of bed.pipe) brook[o] = 2; } return { raw, brook, unit: j.unit, lift: j.base - sea, N, C: j.cell, HALF: j.half, level: j.level };
}
// sea: height of the zero of the place it belongs to. All heights come back relative to that.
export async function loadLand(path, sea) {
  const json = await (await fetchOk(path + 'land.json')).json(), [gz, cover, wet] = await Promise.all(['ground.bin', 'cover.bin', 'wet.bin'].map(f => unpack(path + f))), { n, half: HALF, cell: C } = json, N = n + 1, G = new Float32Array(N * N), raw = new Uint16Array(N * N), lift = json.base - sea;
  for (let i = 0; i < raw.length; i++) { raw[i] = (gz[i] | gz[raw.length + i] << 8) + (i % N ? raw[i - 1] : i ? raw[i - N] : 0); G[i] = raw[i] * json.unit + lift; }
  const ground = (x, y) => { const u = clamp((x + HALF) / C, 0, N - 1.001), v = clamp((y + HALF) / C, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * N + i; return (G[o] * (1 - a) + G[o + 1] * a) * (1 - b) + (G[o + N] * (1 - a) + G[o + N + 1] * a) * b; };
  const cellOf = (x, y) => clamp((y + HALF) / C | 0, 0, n - 1) * n + clamp((x + HALF) / C | 0, 0, n - 1);
  return { ...json, path, sea, G, N, C, HALF, coverage: cover, wet, ground, wetOrBrook(x, y) { const o = clamp(Math.round((y + HALF) / C), 0, N - 1) * N + clamp(Math.round((x + HALF) / C), 0, N - 1); return wet[o] > 0 || this.brook?.[o] === 1; }, coverAt: (x, y) => cover[cellOf(x, y)], wetAt: (x, y) => wet[clamp(Math.round((y + HALF) / C), 0, N - 1) * N + clamp(Math.round((x + HALF) / C), 0, N - 1)] };
}
// Puts the coarse pictures of the tiles together into one, for the maps and for the colours of trees
async function overview(land, most = 2048) {
  let l = Math.min(land.picLevel, Math.log2(most / 512)); const k = 2 ** l, c = new OffscreenCanvas(512 * k, 512 * k), g = c.getContext('2d'); g.fillStyle = '#6a706a'; g.fillRect(0, 0, c.width, c.height);
  await Promise.all(Array.from({ length: k * k }, async (_, i) => { const x = i % k, y = i / k | 0; if (!(land.tiles[`${l}-${x}-${y}`] & 2)) return; g.drawImage(await createImageBitmap(await (await fetchOk(`${land.path}tiles/${l}-${x}-${y}.jpg`)).blob()), x * 512, (k - 1 - y) * 512); })); return c;
}
export async function pixelsOf(land, size) { const c = new OffscreenCanvas(size, size), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(land.photo, 0, 0, size, size); return { size, data: g.getImageData(0, 0, size, size).data }; }
export async function tint(land, size = 1024) { const c = new OffscreenCanvas(size, size), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(land.photo ||= await overview(land), 0, 0, size, size); const d = g.getImageData(0, 0, size, size).data; return (x, y) => { const i = clamp((x / land.HALF + 1) / 2 * size | 0, 0, size - 1), j = clamp((1 - y / land.HALF) / 2 * size | 0, 0, size - 1), o = (j * size + i) * 4; return [d[o], d[o + 1], d[o + 2]]; }; }

// Some mapped outlines name the same corner twice. A wall without length has no direction, so such a corner is left out together with its wall.
const tidy = h => { const same = (a, b) => Math.abs(a[0] - b[0]) < .005 && Math.abs(a[1] - b[1]) < .005, n = h.p.length, keep = h.p.map((p, i) => !same(p, h.p[(i + 1) % n])); if (keep.every(Boolean) || keep.filter(Boolean).length < 3) return; h.p = h.p.filter((_, i) => keep[i]); h.walls = h.walls.filter((_, i) => keep[i]); };
// The bridges of such a place, each as one deck
export function decksOf(place) { const { D, land, ground } = place, list = (D.bridges || []).map(b => deckOf(b, ground, (x, y) => land.wetAt(x, y) ? ground(x, y) : -1e9)).filter(Boolean); place.joined = joinDecks(list); return list; }
// The land takes over the levelled heights of the streets and gardens. What changed goes to the workers: `raw` to those that draw the land, `even` to the one that builds houses on it
function levelLand(land, place) {
  const { base, N, C } = place.streetGround, lift = land.base - land.sea, r = oneGround(land, { base, top: place.streetTop, N, C }, (x, y) => land.wetOrBrook(x, y)), old = land.bed, whole = z => Uint16Array.from(z, v => clamp(Math.round((v - lift) / land.unit), 0, 65535)), join = (a, b) => { const o = new a.constructor(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
  const bed = { at: r.at, raw: whole(r.z), even: whole(r.even), wet: old?.wet || [], pipe: old?.pipe || [] }; land.bed = old ? { ...bed, at: join(old.at, bed.at), raw: join(old.raw, bed.raw), even: join(old.raw, bed.even) } : bed; place.check.land = r.count;
}
// A place that is land only. Answers the same questions as a place from a laser scan (see place.js).
// light: in a background worker, which needs neither maps nor the land far around
export async function loadLandPlace(id, about, light = false) {
  const path = `places/${id}/`, around = about.town && !light ? loadLandPlace(id + '/town', { ...about, ring: null, town: null, scans: [], imagery: about.town.imagery }).catch(() => null) : null, [D, land, ring] = await Promise.all([fetchOk(path + 'place.json').then(r => r.json()), loadLand(path, about.sea), about.ring && !light ? loadLand(path + 'land/', about.sea) : null]), details = await fetchOk(path + 'details.json').then(r => r.json()).catch(() => null), sharp = !/^(satellite|basemap)$/.test(about.imagery) && land.half <= 1600, { HALF, C, N, G, ground } = land; for (const h of D.houses) tidy(h); const shown = await giveFronts(path, D.houses); const mended = mendHouses(D.houses, { wet: land.wetAt }), uses = settleUses(D.houses, details), holy = settleChurches(D.houses, details); // scan: what a laser scan saw in the squares of D.scanned: every tree and car, each at its measured spot
  const scan = D.scanned?.length ? { boxes: D.scanned, trees: D.trees.map(([x, y, h, r]) => ({ x, y, h, r, from: FROM.mapped })), in: (x, y) => D.scanned.some(b => x >= b[0] && y >= b[1] && x <= b[2] && y <= b[3]), whole: !about.laser?.bare } : null, cars = scan && D.cars || []; D.trees = [];
  land.photo = await overview(land, light && !sharp ? 1024 : 2048); land.tint = await tint(land);
  const S = 50, key = (x, y) => Math.floor(x / S) * 100003 + Math.floor(y / S), houses = new Map(), lanes = new Map(), put = (m, k, v) => { (m.get(k) || m.set(k, []).get(k)).push(v); };
  readColours(D.houses); const seated = seatSteps(D.houses), same = oneRoof(D.houses), levelled = Object.assign(levelRoofs(D.houses), { same, seated }); levelled.leafy = leafyRoofs(D.houses); settleWalls(D.houses); D.houses.forEach((h, k) => { h.lone = true; const xs = h.p.map(p => p[0]), ys = h.p.map(p => p[1]); h.box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; for (let y = Math.floor(h.box[1] / S); y <= Math.floor(h.box[3] / S); y++) for (let x = Math.floor(h.box[0] / S); x <= Math.floor(h.box[2] / S); x++) put(houses, x * 100003 + y, k); });
  for (const r of D.roads) for (let i = 1; i < r.p.length; i++) { const [a, b] = r.p[i - 1], [c, d] = r.p[i], n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / 25)), seen = new Set(); for (let q = 0; q <= n; q++) { const k = key(a + (c - a) * q / n, b + (d - b) * q / n); if (!seen.has(k)) { seen.add(k); put(lanes, k, [r, r.p[i - 1], r.p[i]]); } } }
  const near = function* (x, y) { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const l = lanes.get(key(x + i * S, y + j * S)); if (l) yield* l; } }, isCar = r => !/^(path|track|rail|pier)$/.test(r.t);
  const houseAt = (x, y, room = 0) => { for (const k of houses.get(key(x, y)) || []) { const h = D.houses[k], b = h.box; if (x < b[0] - room || y < b[1] - room || x > b[2] + room || y > b[3] + room) continue; if (insideOf(x, y, h.p) || (room && h.p.some((p, i) => toLine(x, y, p, h.p[(i + 1) % h.p.length]) < room))) return k; } return -1; };
  const roadAt = (x, y) => { let m = 1e9; for (const [r, a, b] of near(x, y)) if (isCar(r)) m = Math.min(m, toLine(x, y, a, b)); return m; }, roadType = (x, y) => { let m = 1e9, t = ''; for (const [r, a, b] of near(x, y)) if (isCar(r)) { const d = toLine(x, y, a, b); if (d < m) { m = d; t = r.t; } } return t; };
  const onRoad = (x, y, room) => { for (const [r, a, b] of near(x, y)) if (toLine(x, y, a, b) < r.w / 2 + room) return true; return false; }, blocked = (x, y) => houseAt(x, y, .5) >= 0, lim = HALF - 5, freeSpot = (x, y) => { for (let d = 0; d < 80; d += .5) for (let a = 0; a < 6.28; a += .4) { const u = clamp(x + Math.cos(a) * d, -lim, lim), v = clamp(y + Math.sin(a) * d, -lim, lim); if (!blocked(u, v)) return [u, v]; } return [x, y]; };
  await digBrooks(land, (l, x, y) => unpack(`${land.path}tiles/${l}-${x}-${y}.bin`).catch(() => null), (x, y) => onRoad(x, y, 1.5) || houseAt(x, y, 1) >= 0);
  // the flat maps do not need every point
  const f = Math.max(1, Math.ceil(N / 1025)), W = Math.floor((N - 1) / f), small = new Float32Array(W * W); for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) small[j * W + i] = G[j * f * N + i * f]; const { entry, ...views } = D.views;
  D.cell = C; D.n = N; const town = await around, place = { id, kind: 'land', mended, uses, churches: holy, levelled, path, about, land, ring, town, views, entry: about.entry, D, G, S: G, cars, scan, sky: [], photo: land.photo, fronts: { fronts: {}, credits: [] }, shown, N, C, HALF, SEA: about.sea, maps: { G: small, S: small, N: W, C: C * f, HALF }, ground, carRoads: D.roads.filter(isCar), roadAt, roadType, houseAt, onRoad, blocked, freeSpot };
  if (light) { if (details || sharp || scan) { const guess = scan?.whole ? null : treeEvidence({ HALF, details, pixels: await pixelsOf(land, sharp ? 2048 : 1024), sharp, seen: land.coverAt, bare: (x, y, r) => houseAt(x, y, r) >= 0 || onRoad(x, y, 0) || land.wetOrBrook(x, y) }); place.trees = scan ? { list: [...scan.trees, ...(guess?.list || []).filter(t => !scan.in(t.x, t.y))], may: (x, y, ...a) => !guess || scan.in(x, y) ? -1 : guess.may(x, y, ...a) } : guess; } return place; }
  if (details) {
    place.decks = decksOf(place); joinStreets(place, details); levelLand(land, place); const { N: n, C: c } = place.fine, foot = new Int8Array(n * n).fill(-1), m = place.mask = { n, cell: c, of: new Uint8Array(n * n) }; // what the ground shader and the grass have to know: land cover, and where streets are built on top
    for (const h of D.houses) { const [a, b, e, f] = h.box; for (let j = Math.max(0, (b + HALF) / c | 0); j <= Math.min(n - 1, (f + HALF) / c | 0); j++) for (let i = Math.max(0, (a + HALF) / c | 0); i <= Math.min(n - 1, (e + HALF) / c | 0); i++) if (insideOf((i + .5) * c - HALF, (j + .5) * c - HALF, h.p)) foot[j * n + i] = 0; }
    const cover = coverOf({ ...place, houseAt: (x, y) => houseAt(x, y), foot, N: n, C: c }, await pixelsOf(land, 1024), HALF > 500 ? 2 : 1), shapes = m.shapes = outlinesOf(cover, place); for (let o = 0; o < n * n; o++) m.of[o] = place.streetDeep[o] ? 128 : 0;
    for (const f of place.streetPlan.flats) { const xs = f.p.map(p => p[0]), ys = f.p.map(p => p[1]); for (let j = Math.max(0, (Math.min(...ys) + HALF) / c | 0); j <= Math.min(n - 1, (Math.max(...ys) + HALF) / c | 0); j++) for (let i = Math.max(0, (Math.min(...xs) + HALF) / c | 0); i <= Math.min(n - 1, (Math.max(...xs) + HALF) / c | 0); i++) if (insideOf((i + .5) * c - HALF, (j + .5) * c - HALF, f.p) && !(f.hole && (insideOf((i + .5) * c - HALF, (j + .5) * c - HALF, f.hole) || f.hole.some((p, k) => toLine((i + .5) * c - HALF, (j + .5) * c - HALF, p, f.hole[(k + 1) % f.hole.length]) < c * .75))) && !(f.p.some((p, k) => toLine((i + .5) * c - HALF, (j + .5) * c - HALF, p, f.p[(k + 1) % f.p.length]) < c * .75))) m.of[j * n + i] |= 128; } // the ground reaches a little into a pond, down to its water
    m.tex = new Uint8Array(shapes.n * shapes.n * 2); for (let j = 0; j < shapes.n; j++) for (let i = 0; i < shapes.n; i++) { const o = j * shapes.n + i, v = shapes.pair[o]; m.tex[2 * o] = v & 7 | v >> 4 << 3 | m.of[Math.min(n - 1, (j + .5) * shapes.cell / c | 0) * n + Math.min(n - 1, (i + .5) * shapes.cell / c | 0)] & 128; m.tex[2 * o + 1] = shapes.d[o]; } // for the shader: surface, what lies across the edge, whether a street is built on top; and how far the edge is
    m.at = (x, y) => m.of[clamp((y + HALF) / c | 0, 0, n - 1) * n + clamp((x + HALF) / c | 0, 0, n - 1)] | shapes.at(x, y); m.way = waysOf(place.streets, HALF); m.us = details.land === 'us'; m.street = (x, y) => { const q = place.streets.at(x, y); return Math.min(q.R, q.P, q.I, q.V, q.F, q.A) < .1; };
  } return place;
}
