// Loads everything the pipeline made and answers questions about the place: how high the ground is, how far the road is, where walls stand.
import { typeCars } from './carTypes.js';
import { layRiver } from './river.js';
import { mendHouses } from './sound.js';
import { settleChurches } from './churches.js';
import { settleUses } from './uses.js';
import { neighbours } from '../scene/facade.js';
import { roofAt } from '../scene/styles.js';
import { clearBays, findBays } from './bays.js';
import { settleWalls } from '../scene/walls.js';
import { compareStreets, raiseGround } from './raised.js';
import { clamp } from '../core/util.js';
import { balanceRoofs, blurred, readColours } from './colours.js';
import { loadLand, loadLandPlace } from './land.js';
import { topOf } from '../scene/styles.js';
import { joinStreets } from './layout.js';
import { giveFronts } from './fronts.js';
import { leafyRoofs, levelRoofs, seatSteps } from './level.js';
import { oneRoof } from './oneRoof.js';
import { laserBands, tidyRoofs } from './laserRoofs.js';
import { stepRoofs, waysThrough } from './stepRoofs.js';
import { evenMansards } from './mansards.js';
import { seatTowers, strayTrees, terraces, thinStrips, wholeRoofs } from './wholeRoofs.js';

// The place that comes with the app. Places the user built bring the same facts in their own about.json.
export const ALAMO = { id: 'alamo', name: 'Alamo Square', where: 'San Francisco, United States', lat: 37.7764, lon: -122.4334, half: 210, sea: 33.84, square: true, imagery: 'aerial', scans: [{ id: 'CA_SanFrancisco_1_B23' }], entry: { x: -33, y: -198, z: 205, yaw: 1.4, pitch: -.72, fov: 50 } };
const ALAMO_VIEWS = { postcard: { x: -6, y: -20, up: 2.4, yaw: .17, pitch: .045, fov: 42 }, street: { x: 43.5, y: -40, up: 1.7, yaw: .62, pitch: .16, fov: 62 }, above: { x: -70, y: -105, z: 92, yaw: .62, pitch: -.42, fov: 50 }, park: { x: -62, y: -36, up: 1.7, yaw: .12, pitch: .05, fov: 58 } };

const fetchOk = async u => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${u} could not be loaded (${r.status})`); return r; };
const json = u => fetchOk(u).then(r => r.json()), binary = (u, T) => fetchOk(u).then(r => r.arrayBuffer()).then(b => new T(b));
const image = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(u + ' could not be loaded')); i.src = u; });

// What an air photo shows on a court: 'clay' where most of it is orange. The picture covers the whole square, north at the top
function courtOf(photo, HALF) {
  let d = null; const P = 1024; return p => { if (!d) { const c = document.createElement('canvas'); c.width = c.height = P; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(photo, 0, 0, P, P); d = g.getImageData(0, 0, P, P).data; }
    const xs = p.map(q => q[0]), ys = p.map(q => q[1]), [a, b, e, f] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; let n = 0, red = 0; for (let y = b; y < f; y++) for (let x = a; x < e; x++) { if (Math.abs(x) >= HALF || Math.abs(y) >= HALF) continue; let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; if (!c) continue; const o = (((HALF - y) / (2 * HALF) * P | 0) * P + ((x + HALF) / (2 * HALF) * P | 0)) * 4; n++; if (d[o] > 1.25 * d[o + 1] && d[o + 1] > 1.05 * d[o + 2]) red++; }
    return n > 40 && red > .55 * n ? 'clay' : ''; };
}

// x runs east and y north, in metres from the centre of the square. Heights are metres above SEA.
export async function loadPlace(id = 'alamo') {
  const own = id !== 'alamo', path = own ? `places/${id}/` : '', about = own ? await json(path + 'about.json') : ALAMO; if (about.kind === 'land') return loadLandPlace(id, about); const ringed = about.ring ? loadLand(path + 'land/', about.sea) : null;
  const details = json(path + 'details.json').catch(() => null), net = json('cars/types.json'), [D, G, S, FM, FZ, found, sky, photo, farPhoto, fronts, mapped, sunless] = await Promise.all([json(path + 'place.json'), binary(path + 'ground.bin', Float32Array), binary(path + 'surface.bin', Float32Array), json(path + 'far.json'), binary(path + 'far.bin', Int16Array), json(path + 'cars.json'), json(path + 'skyline.json').catch(() => []), image(path + 'aerial.jpg'), image(path + 'far.jpg'),
    own ? { fronts: {}, credits: [] } : json('facades.json').catch(() => ({ fronts: {}, credits: [] })), own ? binary(path + 'built.bin', Uint8Array).catch(() => null) : null, about.light ? image(path + 'light.jpg').catch(() => null) : null]); // what street photos show of each house, from example/recognise-facades.mjs
  const cellAt = (x, y) => clamp((y + D.half) / D.cell | 0, 0, D.n - 1) * D.n + clamp((x + D.half) / D.cell | 0, 0, D.n - 1), odd = (x, y, rings) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  const mended = own ? mendHouses(D.houses, { wet: D.water?.length ? (x, y) => D.water.some(w => odd(x, y, w)) : null, above: (x, y) => S[cellAt(x, y)] }) : null; const strays = own ? strayTrees(D, await details) : 0; let used = null; if (own) { used = settleUses(D.houses, await details); settleChurches(D.houses, await details); } readColours(D.houses); if (about.imagery === 'satellite') blurred(D); else balanceRoofs(D.houses); for (const h of D.houses) h.front = fronts.fronts[h.id]; if (!own) neighbours(D.houses); const laser = own ? (x, y) => S[cellAt(x, y)] : null, tidied = tidyRoofs(D.houses, laser), joinedRoofs = own ? Object.assign(wholeRoofs(D.houses, laser), { steps: stepRoofs(D.houses, laser, waysThrough(await details)), thin: thinStrips(D.houses), strays, seated: seatTowers(D.houses, laser) }) : null, shown = await giveFronts(path, D.houses, laser), laserBanded = Object.assign(laserBands(D.houses, laser), { even: own ? evenMansards(D.houses, laser) : null }), seated = own ? seatSteps(D.houses) : 0, same = own ? oneRoof(D.houses) : null, levelled = own ? Object.assign(levelRoofs(D.houses), { same, seated, leafy: leafyRoofs(D.houses), terraces: terraces(D.houses) }) : null, walls = settleWalls(D.houses);
  const N = D.n, C = D.cell, HALF = D.half, SEA = about.sea, lim = HALF - 5, cars = typeCars(await net, found, { S, G, N, C, HALF, lon: D.lon });
  const ground = (x, y) => { const u = clamp((x + HALF) / C - .5, 0, N - 1.001), v = clamp((y + HALF) / C - .5, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j; return (G[j * N + i] * (1 - a) + G[j * N + i + 1] * a) * (1 - b) + (G[(j + 1) * N + i] * (1 - a) + G[(j + 1) * N + i + 1] * a) * b; };
  const carRoads = D.roads.filter(r => /^(primary|secondary|tertiary|residential|unclassified)$/.test(r.t));
  const roadAt = (x, y) => { let m = 1e9; for (const r of carRoads) for (let i = 1; i < r.p.length; i++) { const [a, b] = r.p[i - 1], [c, d] = r.p[i], u = c - a, v = d - b, t = clamp(((x - a) * u + (y - b) * v) / (u * u + v * v || 1)); m = Math.min(m, Math.hypot(x - a - t * u, y - b - t * v)); } return m; };
  const roadType = (px, py) => { let m = 1e9, t = ''; for (const r of carRoads) for (let i = 1; i < r.p.length; i++) { const [a, b] = r.p[i - 1], [c, d] = r.p[i], u = c - a, v = d - b, q = clamp(((px - a) * u + (py - b) * v) / (u * u + v * v || 1)), e = Math.hypot(px - a - q * u, py - b - q * v); if (e < m) { m = e; t = r.t; } } return t; };

  // which building stands on each half-metre cell (-1: none), and where a walker cannot go
  const foot = new Int16Array(N * N).fill(-1), solid = new Uint8Array(N * N);
  D.houses.forEach((h, k) => { const xs = h.p.map(p => p[0]), ys = h.p.map(p => p[1]), i0 = Math.max(0, (Math.min(...xs) + HALF) / C | 0), i1 = Math.min(N - 1, (Math.max(...xs) + HALF) / C | 0), j0 = Math.max(0, (Math.min(...ys) + HALF) / C | 0), j1 = Math.min(N - 1, (Math.max(...ys) + HALF) / C | 0); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const X = (i + .5) * C - HALF, Y = (j + .5) * C - HALF; let c = false; for (let a = 0, b = h.p.length - 1; a < h.p.length; b = a++) if ((h.p[a][1] > Y) !== (h.p[b][1] > Y) && X < (h.p[b][0] - h.p[a][0]) * (Y - h.p[a][1]) / (h.p[b][1] - h.p[a][1]) + h.p[a][0]) c = !c; if (c) { if (!(h.low > 2.5)) solid[j * N + i] = 1; const o = foot[j * N + i]; if (o < 0 || topOf(h) >= topOf(D.houses[o])) foot[j * N + i] = k; } } });
  { const inner = solid.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) if (inner[j * N + i]) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) solid[(j + b) * N + i + a] = 1; } // keep half a metre from walls
  const blocked = (x, y) => solid[clamp((y + HALF) / C | 0, 0, N - 1) * N + clamp((x + HALF) / C | 0, 0, N - 1)];
  const freeSpot = (x, y) => { for (let d = 0; d < 80; d += .5) for (let a = 0; a < 6.28; a += .4) { const u = clamp(x + Math.cos(a) * d, -lim, lim), v = clamp(y + Math.sin(a) * d, -lim, lim); if (!blocked(u, v)) return [u, v]; } return [x, y]; };
  const houseAt = (x, y) => Math.abs(x) >= HALF || Math.abs(y) >= HALF ? -1 : foot[((y + HALF) / C | 0) * N + ((x + HALF) / C | 0)], ring = await ringed, town = about.town ? await loadLandPlace(id + '/town', { ...about, kind: 'land', ring: null, town: null, scans: [], imagery: about.town.imagery }).catch(() => null) : null; // town: the buildings around, a wide place of its own
  // Small water that lies wholly inside is a pond or a fountain. It lies on the ground around it and not at the level of the river, so the streets draw it and the river does not.
  const streets = await details; if (streets && D.water) { const small = w => { const q = w[0], xs = q.map(p => p[0]), ys = q.map(p => p[1]), a = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; return Math.max(...a.map(Math.abs)) < HALF - 2 && (a[2] - a[0]) * (a[3] - a[1]) < 8000; }, ponds = D.water.filter(small); if (ponds.length) { D.water = D.water.filter(w => !small(w)); for (const w of ponds) { const m = [w[0].reduce((s, q) => s + q[0], 0) / w[0].length, w[0].reduce((s, q) => s + q[1], 0) / w[0].length]; if (!(streets.areas || []).some(a => /^(water|fountain)$/.test(a.k) && odd(...m, [a.p]))) (streets.areas ||= []).push({ k: 'water', p: w[0] }); } } }
  const raised = raiseGround({ D, G, S, N, C, HALF, foot, wet: D.water?.length ? (x, y) => D.water.some(w => odd(x, y, w)) : null, over: [...(streets?.roads || []), ...(streets?.foot || [])].filter(r => r.over), paths: (streets?.foot || []).filter(r => !r.over && !r.up) });
  const { entry, ...views } = own ? D.views : ALAMO_VIEWS;
  const bays = findBays(D.houses, { S, N, C, HALF, houseAt, eaves: (h, x, y) => roofAt(h, [x, y]), least: (about.scans || []).some(s => s.id === 'EA') ? .9 : .5 });
  const place = { id, kind: 'laser', uses: used, laserBanded, mended, levelled, whole: joinedRoofs, walls, bays, raised, ring, town, houseAt, path, about, views, entry: about.entry, D, G, S, FM, FZ, cars, notCars: found.length - cars.length, sky, photo, sunless: sunless || photo, farPhoto, fronts, shown, mapped, N, C, HALF, SEA, ground, carRoads, roadAt, roadType, foot, blocked, freeSpot }; if (about.imagery !== 'satellite') place.courtOf = courtOf(sunless || photo, HALF); layRiver(place); joinStreets(place, streets); if (place.streets) bays.cleared = clearBays(D, place.streets); if (place.streetGround) { const g = place.streetGround; place.compared = compareStreets({ roads: streets.roads, G, S, N, C, HALF, foot, at: (x, y) => g.base[((y + g.HALF) / g.C | 0) * g.N + ((x + g.HALF) / g.C | 0)] }); } return place;
}
