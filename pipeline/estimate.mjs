// What a build would need, before it is started. Sizes come from the providers' own lists, speeds from a short measurement on this computer.
// The few fixed numbers below were measured on real builds; docs/generation.md lists them and how far off they were.
import fs from 'node:fs/promises';
import path from 'node:path';
import { regionOf, tilesOver } from './region.mjs';
import { createNet, unlessOffline } from './net.mjs';
import { chooseScans, enough, fetchTile, pickScans, unpack } from './scan.mjs';
import { farTiles, FAR } from './far.mjs';
import { TILED } from './pictures.mjs';
import { dutchHeights, gridsFor } from './ahn.mjs';
import { nrwBuildingsSize, swissBuildingsSize } from './roofmodels.mjs';
import { mapEdition, tileFile } from './map.mjs';
import { zoomFor } from './mosaic.mjs';
import { pointsOf, stateOf, workersFor } from './sections.mjs';
import { scansAt } from './coverage.mjs';
import { squareOf } from './section.mjs';
import { copernicus, landCover, overture } from './world.mjs';
import { threads } from './threads.mjs';
import { heightsFor, levelsOf, pictureFor, settle, ringOf, ringZoom } from './land.mjs';

export const MEASURED = {
  kernel: 1.07, // seconds that kernel() took on the computer where the numbers below were measured
  recognise: [1, 7], // seconds: fixed, and per million cells
  town: [6, 10, 18], townDisk: 17, // MB to download and to keep for the buildings around, 5 km across
  far: [.3, 0], save: .3, around: [12, 18, 27], facts: 16, land: 4.5, // MB to download for the mountains around and for facts on buildings; seconds to wait for those; seconds to cut and save the land
 
  photo: [5, 22, 80], map: [2, 8, 30], mapTile: [.15, .45, 1.1], farPhoto: [2, 3.5, 6], keptPhoto: 2, photoPixel: .22, // seconds to wait for a photo and for the map; MB per map tile; MB of the far photo to download and to keep; bytes per pixel of the near photo
  ram: [330, 170, 8], // MB: fixed, per million cells, per million loose points
};
// Work shared between threads takes this part of the time that one thread needs. A quarter cannot be shared. Every thread also needs memory of its own, in MB.
const SHARED = .25 + .75 / threads, THREAD = { laser: threads > 1 ? 56 * threads : 0, land: threads > 1 ? 85 * threads : 0 };
// The same kind of sums as the neural network does, to compare computers
export function kernel() { const n = 24, d = 12, w = Float64Array.from({ length: n * d }, (_, i) => Math.sin(i)), x = new Float64Array(d), t = performance.now(); let s = 0; for (let i = 0; i < 1600000; i++) { x[i % d] = i % 7; let o = 0; for (let k = 0; k < n; k++) { let a = 0; for (let q = 0; q < d; q++) a += w[k * d + q] * x[q]; o += Math.tanh(a * .01); } s += o; } return { seconds: (performance.now() - t) / 1000, s }; }

export async function plan(job, { cache, tell = () => {} }) {
  const G = regionOf(job.outline), H = G.HALF, net = createNet(cache, null, 12000), area = 4 * H * H, cell = job.cell || .5, t0 = performance.now(), say = text => tell({ type: 'progress', text }); const grids = (job.scans || []).length ? null : gridsFor(G.lat, G.lon); if (grids) return ({ EA: planEnglish, CH: planSwiss, NRW: planSwiss, FR: planSwiss, VL: planSwiss }[grids.id] || planDutch)(job, G, net, say, t0, grids);
  const has = async t => fs.stat(path.join(cache, `scans/${t.id}/${t.key}.laz`)).then(s => s.size, () => 0);
  say('Counting laser points'); const picked = await pickScans(net, G, job); if (!picked.use.length) throw new Error(`No laser scan can be used here. ${picked.passed.map(p => `${p.id}: ${p.why}.`).join(' ')}`);
  const scans = [], near = []; for (const s of picked.use) { const e = enough(s.survey, area, job.points || 1e9), all = enough(s.survey, area, 1e9); scans.push({ id: s.id, density: +all.density.toFixed(1), used: +e.density.toFixed(1), year: s.year, ql: s.ql }); near.push(...e.tiles); }
  const far = job.far === false ? [] : (await farTiles(net, G, chooseScans(job.farScans || job.scans, G, FAR.W / 2, picked.use[0].id).use)).filter(f => !near.some(t => t.id === f.id && t.key === f.key));
  const all = [...near, ...far], sizes = await Promise.all(all.map(has)), todo = all.filter((_, i) => !sizes[i]), kept = sizes.reduce((a, b) => a + b, 0);

  say('Measuring the connection and this computer'); const order = [...todo].sort((a, b) => a.n - b.n), pick = [], files = []; for (let i = 0, sum = 0; i < 14 && sum < 2.6e6; i++) { const t = order[Math.floor((.35 + .6 * i / 14) * order.length)]; if (t && !pick.includes(t)) { pick.push(t); sum += t.n; } }
  // The first file also pays for making the connection, so the clock starts when it has arrived
  let t1 = 0, got = 0; await net.each(pick, 12, async t => { const f = await fetchTile(net, t); if (!f) return; files.push([t, f]); if (!t1) t1 = performance.now(); else got += f.length; }); const speed = got > 1e6 ? got / ((performance.now() - t1) / 1000) : null; if (!files.length) for (const t of all.slice(-3)) { const f = await fetchTile(net, t); if (f) files.push([t, f]); }
  const ratio = files.length ? files.map(([t, f]) => f.length / t.n).sort((a, b) => a - b) : [5.5]; let n = 0; const t2 = performance.now(); for (const [, f] of files) n += await unpack(f, () => {}); const decode = n / ((performance.now() - t2) / 1000) || 1.5e6, k = kernel().seconds / MEASURED.kernel;

  const points = near.reduce((s, t) => s + t.n, 0), farPoints = far.reduce((s, t) => s + t.n, 0), left = todo.filter(t => !pick.includes(t)).reduce((s, t) => s + t.n, 0), cells = (2 * H / cell) ** 2 / 1e6, kept1 = near.reduce((s, t) => s + t.inside, 0) / 1e6, mid = ratio[ratio.length >> 1], perPoint = files.reduce((s, [, f]) => s + f.length, 0) / files.reduce((s, [t]) => s + t.n, 0) || mid;
  const pixels = Math.min(4000, 2 * H / .3) ** 2, mapTiles = tilesOver(G, job.far === false ? H + 30 : FAR.W / 2, 14).length, heights = tilesOver(G, FAR.W / 2 + 100, 13).length, M = MEASURED;
  const laser = [.8, 1, 1.25].map(f => left * perPoint * f / 1e6), rest = [0, 1, 2].map(i => mapTiles * M.mapTile[i] + heights * .08 + M.farPhoto[i] + pixels * M.photoPixel / 1e6 + (job.ring === false ? 0 : M.around[i] + (job.far === false ? 0 : M.town[i]))), download = laser.map((v, i) => v + rest[i]), rate = speed ? speed / 1e6 : null;
  const decodeTime = (points * 1.35 + farPoints * 1.15) / decode * SHARED, think = (M.recognise[0] + M.recognise[1] * cells) * k + M.save + M.far[0] + (job.ring === false ? 0 : M.land * k * SHARED); // the first factor covers sorting points into cells
  // Photo, map and laser tiles are downloaded side by side, so the slowest of them counts
  const waiting = [0, 1, 2].map(i => Math.max(M.photo[i], M.map[i], rate ? laser[i] / rate * [.7, 1, 1.8][i] : left * perPoint / 1e6 / [12, 5, 1][i]) + (job.ring === false ? 0 : M.facts * [.35, .8, 1.6][i])), seconds = waiting.map((v, i) => v + (decodeTime + think) * [.85, 1, 1.35][i] + 2);
  const ram = M.ram[0] + THREAD.laser + (job.ring === false ? 0 : 130) + M.ram[1] * cells + M.ram[2] * kept1 / 2 * 1.0, output = (cells * 10 + pixels * M.photoPixel / 1e6 + M.keptPhoto + 2.4 + (job.ring === false ? 0 : 13) + (job.far === false || job.ring === false ? 0 : M.townDisk));
  const notes = picked.passed.map(p => `${p.id} is not used: ${p.why}.`); if (picked.share < .99) notes.push(`The laser scans cover only about ${Math.round(picked.share * 100)}% of the square. The rest is filled in from its surroundings.`); if (!rate && left) notes.push('The connection could not be measured.'); if (picked.use.length > 1) notes.push('More than one scan is needed, so there can be a visible seam between them.'); for (const s of scans) if (s.density < 2) notes.push(`${s.id} has only ${s.density} points per m²: expect rough roofs and missed trees.`); if (cell >= 1) notes.push('With cells of 1 m most parked cars and small trees are missed.');
  return { half: H, area, cells, scans, share: picked.share, tiles: all.length, points: kept1, pointsToRead: (points + farPoints) / 1e6, seconds, download, kept: kept / 1e6, rate, decode: decode / 1e6, ram: [ram * .75, ram, ram * 1.35], disk: [output * .8, output, output * 1.25], cache: download, spent: (net.count.bytes) / 1e6, took: (performance.now() - t0) / 1000, notes };
}

// A place from the English height grids: their size follows from the square, and one part of them shows the speed
async function planEnglish(job, G, net, say, t0, grids) {
  const H = G.HALF, cell = job.cell || .5, cells = (2 * H / cell) ** 2 / 1e6, far = job.far !== false, size = async (...a) => (await grids.heights(net, G, ...a)) / 1e6, near = 2 * await size(H, 'dsm', 1, true), wide = far ? await size(FAR.W / 2, 'dsm', 4, true) : 0;
  say('Measuring the connection'); const b = net.count.bytes, t = performance.now(); await grids.heights(net, G, 5, 'dsm'); const got = (net.count.bytes - b) / 1e6, rate = got > .2 ? got / ((performance.now() - t) / 1000) : null, k = kernel().seconds / MEASURED.kernel, around = job.ring === false ? 0 : MEASURED.around[1];
  const mid = near + wide + (far ? 9 + MEASURED.town[1] : 3) + around, download = [mid * .8, mid, mid * 1.3], work = (MEASURED.recognise[0] + MEASURED.recognise[1] * cells + (far ? 4 : 2)) * k, seconds = [8, 18, 60].map((s, i) => work * [.8, 1, 1.4][i] + Math.max(s, i && rate ? mid / Math.max(rate * 2, 1) : s) + 3), ram = 430 + (far ? THREAD.land : 0) + 190 * cells, output = cells * 10 + Math.min(4000, 2 * H / .3) ** 2 * .08 / 1e6 + (far ? 12 + MEASURED.townDisk : 2);
  return { half: H, area: 4 * H * H, cells, scans: [{ id: grids.id, density: 1, used: 1 }], share: 1, tiles: Math.round(near + wide), points: cells, pointsToRead: cells, seconds, download, kept: 0, rate: null, decode: 0, ram: [ram * .75, ram, ram * 1.35], disk: [output * .75, output, output * 1.35], cache: download, spent: net.count.bytes / 1e6, took: (performance.now() - t0) / 1000, dutch: true, notes: ['The estimate for English places rests on few test builds, so it is rougher than the one for the United States.'] };
}

// A place from the Swiss height grids: the files say how large their parts are, and so does the roof model, which comes as whole map sheets of 20 to 170 MB
async function planSwiss(job, G, net, say, t0, grids) {
  const H = G.HALF, cell = job.cell || .5, cells = (2 * H / cell) ** 2 / 1e6, far = job.far !== false; say('Reading the list of Swiss height files'); const size = (...a) => grids.heights(net, G, ...a).catch(() => 0), heights = (await Promise.all([size(H, 'dsm', .5, true), size(H, 'dtm', .5, true), far ? size(FAR.W / 2, 'dsm', 4, true) : 0])).reduce((a, b) => a + b, 0) / 1e6;
  say('Reading the list of roof model sheets'); const model = await ({ CH: swissBuildingsSize, NRW: nrwBuildingsSize }[grids.id] || (async () => 0))(net, G, H).catch(() => 0) / 1e6;
  say('Measuring the connection'); const b = net.count.bytes, t = performance.now(); await grids.heights(net, G, 5, 'dsm'); const got = (net.count.bytes - b) / 1e6, rate = got > .2 ? got / ((performance.now() - t) / 1000) : null, k = kernel().seconds / MEASURED.kernel;
  const photo = job.imagery === 'satellite' ? 1 : (2 * H) ** 2 / 1e6 * 4, mid = heights + model + photo + (far ? 14 + MEASURED.town[1] : 3) + 8, download = [mid * .8, mid, mid * 1.3], work = (MEASURED.recognise[0] + MEASURED.recognise[1] * cells + (far ? 4 : 2)) * k + model / 4, seconds = [10, 22, 70].map((s, i) => work * [.8, 1, 1.4][i] + Math.max(s, i && rate ? mid / Math.max(rate * 2, 1) : s) + 3), ram = 430 + (far ? THREAD.land : 0) + 190 * cells, output = cells * 10 + Math.min(4096, 2 * H / .2) ** 2 * MEASURED.photoPixel / 1e6 + (far ? 12 + MEASURED.townDisk : 2);
  return { half: H, area: 4 * H * H, cells, scans: [{ id: grids.id, density: grids.listed, used: grids.listed }], share: 1, tiles: 0, points: cells, pointsToRead: cells, seconds, download, kept: 0, rate: null, decode: 0, ram: [ram * .75, ram, ram * 1.35], disk: [output * .75, output, output * 1.35], cache: download, spent: net.count.bytes / 1e6, took: (performance.now() - t0) / 1000, dutch: true, notes: [`Of the download, ${model.toFixed(0)} MB is the roof model: it comes in whole files and is kept for the next build nearby.`, `The estimate for ${grids.word} places rests on few test builds, so it is rougher than the one for the United States.`].slice(model >= 1 ? 0 : 1) };
}

// A place from the Dutch height grids. The files say how large their parts are; only the speed has to be measured.
async function planDutch(job, G, net, say, t0) {
  const H = G.HALF, cell = job.cell || .5, cells = (2 * H / cell) ** 2 / 1e6, far = job.far !== false; say('Reading the list of Dutch height files'); const bytes = (await Promise.all([dutchHeights(net, G, H, 'dsm', .5, true), dutchHeights(net, G, H, 'dtm', .5, true), far ? dutchHeights(net, G, FAR.W / 2, 'dsm', 4, true) : 0])).reduce((a, b) => a + b, 0) / 1e6;
  say('Measuring the connection'); const z = 19, tiles = tilesOver(G, H, z), pick = tiles.filter((_, i) => i % Math.ceil(tiles.length / 14) === 0), get = ([x, y]) => net.get(`${TILED.dutch.folder}/${z}_${x}_${y}.jpg`, TILED.dutch.url(z, x, y)); await get(pick[0]); const b = net.count.bytes, t = performance.now(); await net.each(pick.slice(1), 10, get); const got = (net.count.bytes - b) / 1e6, rate = got > .2 ? got / ((performance.now() - t) / 1000) : null, one = got > .05 ? got / (pick.length - 1) : .025, k = kernel().seconds / MEASURED.kernel;
  // Small photo tiles arrive far slower per byte than the large height files, so their speed only warns of a really slow connection.
  const mid = bytes + (job.imagery === 'satellite' ? 1 : tiles.length * one + 3) + (far ? 14 + MEASURED.town[1] : 3) + 8, download = [mid * .75, mid, mid * 1.35], work = (MEASURED.recognise[0] + MEASURED.recognise[1] * cells + (far ? 4 : 2)) * k, seconds = [10, 22, 70].map((s, i) => work * [.8, 1, 1.4][i] + Math.max(s, i && rate ? mid / Math.max(rate * 3, 1) : s) * (.5 + mid / 92) + 3), ram = 430 + (far ? THREAD.land : 0) + 190 * cells, output = cells * 10 + Math.min(4000, 2 * H / .3) ** 2 * MEASURED.photoPixel / 1e6 + (far ? 12 + MEASURED.townDisk : 2);
  return { half: H, area: 4 * H * H, cells, scans: [{ id: 'AHN', density: 10, used: 10 }], share: 1, tiles: tiles.length, points: cells, pointsToRead: cells, seconds, download, kept: 0, rate: null, decode: 0, ram: [ram * .75, ram, ram * 1.35], disk: [output * .75, output, output * 1.35], cache: download, spent: net.count.bytes / 1e6, took: (performance.now() - t0) / 1000, dutch: true, notes: ['The estimate for Dutch places rests on few test builds, so it is rougher than the one for the United States.'] };
}

// ---------- a large place with laser detail, read in sections. The terrain, picture and map are estimated like those of a terrain place; every section that is not there yet comes on top.
export const SECTION = { grids: [4, 5.5, 8], photo: [1.5, 3, 6], think: 17, decode: 5.5, ram: 560, main: 900, disk: 1.1 }; // MB per section from ready grids; MB of photo; seconds of work for one; bytes per laser point; MB of memory per thread and for the rest; MB on disk for each
export async function planSections(job, { cache, places, index, tell = () => {} }) {
  const t0 = performance.now(), G = regionOf(job.outline, 0, job.outlines), net = createNet(cache, null, 12000), { all, todo } = await stateOf(net, G, job), M = SECTION, say = text => tell({ type: 'progress', text }), notes = [], base = await planLand({ ...job, kind: 'land' }, { cache, tell });
  say('Counting laser sections'); const grids = gridsFor(G.lat, G.lon), scans = scansAt(index, G, G.HALF), per = []; let rate = base.rate, missing = 0;
  if (todo.length && scans.length) {
    const spots = todo.filter((_, i) => i % Math.ceil(todo.length / 4) === 0).map(t => squareOf(...t)); for (const S of spots) { const near = scansAt(index, S, S.HALF); if (!near.length) { missing++; continue; } const p = await pickScans(net, S, { ...job, scans: near }); if (!p.use.length) { missing++; continue; } const list = p.use.flatMap(s => enough(s.survey, 4 * S.HALF ** 2, pointsOf(job)).tiles); per.push(list.reduce((s, t) => s + t.inside * 1.25, 0) * M.decode / 1e6);
      if (per.length === 1) { say('Measuring the connection'); const pick = list.filter(t => t.n > 2000).slice(0, 10), b = net.count.bytes, t = performance.now(); await net.each(pick, 8, q => fetchTile(net, q)); const got = (net.count.bytes - b) / 1e6; if (got > 1) rate = got / ((performance.now() - t) / 1000) * 1.4; } }
    if (missing) notes.push(`About ${Math.round(100 * missing / spots.length)}% of the region has no laser scan and is built from world-wide data.`);
  }
  const mean = per.length ? per.reduce((a, b) => a + b, 0) / per.length : 0, n = todo.length * (scans.length ? per.length / Math.max(1, per.length + missing) : 1), one = [0, 1, 2].map(i => (grids && !scans.length ? M.grids[i] : mean * [.8, 1, 1.3][i]) + M.photo[i]), download = one.map((v, i) => v * n + base.download[i]), w = workersFor(), k = kernel().seconds / MEASURED.kernel, work = n * M.think * k / Math.min(w, Math.max(1, n)) * (1 + .05 * (w - 1)), wait = one.map((v, i) => v * n / ((rate || [12, 6, 2][i]) * [1.2, 1, .6][i]));
  const seconds = [0, 1, 2].map(i => base.seconds[i] + Math.max(wait[i], work * [.85, 1, 1.4][i]) + .3 * Math.min(wait[i], work)), ram = M.main + M.ram * Math.min(w, Math.max(1, n)), output = base.disk[1] + all.length * M.disk;
  if (todo.length < all.length) notes.push(`${all.length - todo.length} of ${all.length} laser sections are on this computer already.${todo.length ? ` Only the other ${todo.length} are read.` : ' Nothing new has to be read.'}`); if (G.HALF > 1500) notes.push('Over 3 km, streets are drawn flat on the ground: kerbs, lamps and benches are left out.'); if (missing && !per.length && todo.length) notes.push('No scan could be read at the spots that were tried.');
  return { ...base, kind: 'sections', half: G.HALF, sections: all.length, fresh: todo.length, threads: w, seconds, download, rate, ram: [ram * .75, ram, ram * 1.35], disk: [output * .7, output, output * 1.4], cache: [0, 1, 2].map(i => download[i]), vram: [900, 1400, 2000], spent: net.count.bytes / 1e6 + base.spent, took: (performance.now() - t0) / 1000, notes: [...notes, ...base.notes.filter(t => !/forest|Heights are published/.test(t))] };
}

// ---------- terrain from world-wide data
export const LAND = { begin: 1.5, tile: { satellite: [.011, .016, .026], basemap: [.042, .085, .15] }, point: .9, row: 2.5e-5, ram: [430, 55, 12, 170], disk: { satellite: [.009, .010], basemap: [.08, .115] } }; // seconds: fixed, per tile that is written, per million points of height, per building read. MB of memory: fixed, per million points, per MB of buildings, and for aerial pictures. MB on disk per tile
// The same files as the build needs are counted one by one. A few of them are downloaded, which tells their usual size and the speed of the connection; the build uses them again.
export async function planLand(job, { cache, tell = () => {} }) {
  const G = regionOf(job.outline), H = G.HALF, net = createNet(cache, null, 12000), t0 = performance.now(), say = text => tell({ type: 'progress', text }); job = await settle(job, net, G); const colours = pictureFor(job, G), wideColours = pictureFor({ ...job, far: true }, G), speedOf = colours === 'satellite' ? colours : 'basemap', heights = heightsFor(job, G), wide = job.ring === false ? null : ringOf(H), notes = [], M = LAND;
  const picture = (h, z, c = colours) => tilesOver(G, h + 20, z).map(([x, y]) => [`${TILED[c].folder}/${z}_${x}_${y}.jpg`, TILED[c].url(z, x, y)]), hills = (h, z) => tilesOver(G, h, z).map(([x, y]) => [`heights/${z}_${x}_${y}.png`, `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`]), hz = h => h > 16000 ? 12 : h > 5100 ? 13 : 14;
  const groups = [picture(H, zoomFor(G, H, colours)), ...(wide ? [picture(wide.half, ringZoom(wide.half, wideColours), wideColours)] : []), ...(heights === 'tiles' ? [hills(H + 200, hz(H))] : []), ...(wide && (heights === 'tiles' || wide.half > 16000) ? [hills(wide.half + 200, hz(wide.half))] : [])];
  const town = await mapEdition(net).catch(unlessOffline(() => null)); if (town) groups.push(tilesOver(G, H + 20, 14).map(([x, y]) => tileFile(town.edition, town.url, 14, x, y))); let mapMB = 0;
  say('Measuring the connection and this computer'); let left = 0, spread = 0, files = 0, got = 0, time = 0;
  for (const list of groups) {
    const need = []; for (const f of list) if (!await net.has(f[0])) need.push(f); files += list.length; if (!need.length) continue; const pick = [...new Set(Array.from({ length: 9 }, (_, i) => need[Math.floor((i + .5) / 9 * need.length)]))], before = net.count.bytes; await net.get(...pick[0]); const first = net.count.bytes, t = performance.now();
    await net.each(pick.slice(1), 8, f => net.get(...f)); const bytes = net.count.bytes - before, all = bytes / pick.length * (need.length - pick.length) / 1e6; if (pick.length > 4) { got += net.count.bytes - first; time += performance.now() - t; } left += all; spread += all * .3; if (town && list === groups.at(-1)) mapMB = bytes / pick.length * list.length / 1e6;
  }
  // Heights and land cover come as parts of large files. The build needs the same parts, so they are simply downloaded now.
  say('Downloading heights'); const t1 = performance.now(), b1 = net.count.bytes; let high = true; await Promise.all([heights === 'tiles' ? null : copernicus(net, G, H).then(d => { if (!d.used[30] && !d.used[90]) high = false; if (d.source === 'copernicus-90') notes.push('Heights are published only every 90 m here.'); }, () => { high = false; }), landCover(net, G, H, 2 * H / (64 * 2 ** levelsOf(H))).then(c => { if (!c.files) notes.push('No land cover is published here, so no forests are drawn.'); }, () => notes.push('The land cover server does not answer just now.'))]);
  const ringHeights = wide && heights !== 'tiles' && wide.half <= 16000 ? await copernicus(net, G, wide.half, true).catch(unlessOffline(() => 0)) / 1e6 : 0;
  if (net.count.bytes - b1 > 1e6) { got += net.count.bytes - b1; time += performance.now() - t1; } if (!high) notes.push('The Copernicus heights have no file here; the world height tiles are used.');
  say('Counting buildings'); let homes = { bytes: 0, rows: 0, all: 0 }; if (job.buildings !== false) homes = await overture(net, G, H, () => {}, true).catch(e => { if (e.offline) throw e; notes.push('The list of buildings does not answer just now.'); return homes; });
  const speed = got > 3e5 ? got / 1e6 / (time / 1000) : null, k = kernel().seconds / MEASURED.kernel, level = levelsOf(H, G, job), tiles = 4 ** level + (wide ? 4 ** wide.level : 0), points = (64 * 2 ** level) ** 2 / 1e6 + (wide ? (64 * 2 ** wide.level) ** 2 / 1e6 : 0);
  const ringPart = wide ? [.4, 1.5, 6].map((v, i) => v + ringHeights * [.7, .9, 1][i]) : [0, 0, 0], download = [0, 1, 2].map(i => left + (i < 1 ? -1.1 : i > 1 ? 1.6 : 0) * spread + homes.bytes / 1e6 + ringPart[i]);
  const wait = [.6, 1.1, 3].map((f, i) => download[i] / (speed || [12, 5, 1][i]) * f), work = M.tile[speedOf].map(v => (tiles * v * SHARED + points * M.point + homes.rows * M.row) * k), seconds = [0, 1, 2].map(i => M.begin + Math.max(wait[i], work[i]) + .35 * Math.min(wait[i], work[i]));
  return { kind: 'land', half: H, area: 4 * H * H, scans: [], tiles: files, seconds, download: download.map(v => Math.max(0, v)), kept: 0, rate: speed, ram: ramOf(), disk: diskOf(), cache: download, vram: [700, 1000, 1500], spent: net.count.bytes / 1e6, took: (performance.now() - t0) / 1000, notes, homes: homes.rows };
  function ramOf() { const v = M.ram[0] + (level > 2 ? THREAD.land : 0) + M.ram[1] * points + M.ram[2] * homes.all / 1e6 + (colours === 'satellite' ? 0 : M.ram[3]); return [v * .78, v, v * 1.35]; }
  function diskOf() { const v = tiles * M.disk[speedOf][1] + Math.min(30000, homes.rows * .6) * 5.5e-4 + mapMB * 1.6; return [v * .42, v * .9, v * 1.5]; }
}
