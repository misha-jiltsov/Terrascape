// One section of a large laser place: a fixed square of the world map (level 16, 300 to 600 m wide), read in full detail with some extra ground around it, so that houses and
// trees on its edge are seen whole. Only what stands in the square itself is kept, so neighbours never hold the same house twice. Runs in a thread of its own; see sections.mjs.
import zlib from 'node:zlib';
import { parentPort, workerData } from 'node:worker_threads';
import { fillGrid, gridsFor } from './ahn.mjs';
import { unitOf } from './build.mjs';
import { FAR } from './far.mjs';
import { unshade } from './light.mjs';
import { fromTiles, tilesAround } from './map.mjs';
import { createNet } from './net.mjs';
import { decodeJpeg, nationalPhoto, photo, worldHeights } from './pictures.mjs';
import { createGrid, recognise } from './recognise.mjs';
import { regionOf, tileLat, tileLon, tileX, tileY } from './region.mjs';
import { enough, fetchTile, pickScans, unpack } from './scan.mjs';
import { raiseTowers } from './towers.mjs';

export const Z = 16, AROUND = 48, GROUND = 1; // metres of extra ground, and metres between the heights that are kept
export const cornersOf = (x, y) => [[tileLon(x, Z), tileLat(y + 1, Z)], [tileLon(x + 1, Z), tileLat(y + 1, Z)], [tileLon(x + 1, Z), tileLat(y, Z)], [tileLon(x, Z), tileLat(y, Z)]];
export const squareOf = (x, y) => { const c = cornersOf(x, y), G = regionOf(c); return regionOf(c, G.HALF + AROUND); };
const round = v => +v.toFixed(2), middle = p => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];

export async function readSection(net, { x, y, scans, job }, at = () => {}) {
  const G = squareOf(x, y), H = G.HALF, area = 4 * H * H, quiet = () => {}, grids = scans.length ? null : gridsFor(G.lat, G.lon), own = (a, b) => { const [lon, lat] = G.geo(a, b); return Math.floor(tileX(lon, Z)) === x && Math.floor(tileY(lat, Z)) === y; }, cell = job.cell || .5, grid = createGrid(H, cell), files = []; let used = [];
  let from = job.imagery === 'satellite' ? 'satellite' : await nationalPhoto(net, G, H) || (grids ? 'satellite' : 'aerial'); const take = s => photo(net, G, H, s === 'satellite' ? 512 : Math.min(3000, Math.round(2 * H / (s === 'aerial' ? .3 : .2))), s), shots = take(from).catch(e => { if (e.offline) throw e; from = grids ? 'satellite' : 'basemap'; return take(from); });
  const maps = tilesAround(net, G, H + 30).then(t => fromTiles(t.tiles, G, H + 30)); for (const p of [shots, maps]) p.catch(() => {});
  if (grids) { const [top, bare] = await Promise.all(['dsm', 'dtm'].map(k => grids.heights(net, G, H, k))); at(.3); const share = await fillGrid(grid, top, bare); if (!grid.total || share < .02) return null; used = [{ id: grids.id, name: grids.name, density: grids.listed, year: grids.year }]; }
  else {
    const p = await pickScans(net, G, { ...job, scans }); if (!p.use.length) return null; const world = await worldHeights(net, G, FAR.W / 2 + 100), q = 4, W = Math.ceil(2 * H / q), owner = new Uint8Array(W * W), box = [G.cx - H / G.k - 1, G.cy - H / G.k - 1, G.cx + H / G.k + 1, G.cy + H / G.k + 1];
    for (const [rank, s] of p.use.entries()) {
      const list = enough(s.survey, area, job.points || 1e9).tiles.map(t => ({ ...t, scan: s })); await net.each(list, 6, t => fetchTile(net, t)); at(.1 + .2 * (rank + 1) / p.use.length); const unit = await unitOf(net, G, list, world, quiet); for (const t of list) if (s.survey.size / 2 ** t.depth * G.k < 500) files.push(`scans/${t.id}/${t.key}.laz`);
      for (const t of list) { const f = await fetchTile(net, t); if (f) await unpack(f, (X, Y, z, c, r, rs) => { if (X < box[0] || Y < box[1] || X > box[2] || Y > box[3]) return; const a = (X - G.cx) * G.k, b = (Y - G.cy) * G.k; if (a < -H || b < -H || a >= H || b >= H) return; if (p.use.length > 1) { const o = ((b + H) / q | 0) * W + ((a + H) / q | 0); if (!owner[o]) owner[o] = rank + 1; else if (owner[o] !== rank + 1) return; } grid.add(a, b, z * unit, c, r, rs); }); }
      used.push({ id: s.id, name: s.name, density: s.listed, year: s.year });
    }
    if (!grid.total) return null;
  }
  at(.5); const picture = decodeJpeg(await shots), map = await maps; let r; try { r = recognise({ grid, photo: picture, map, want: { ...job, shift: grids?.id === 'EA' ? 4 : 2 }, say: quiet, step: v => at(.5 + .4 * v) }); } catch (e) { if (/Too few points|too thin/.test(e.message)) return null; throw e; }
  if (from !== 'satellite') unshade({ photo: picture, top: r.top, ground: r.ground, N: grid.N, C: grid.C, HALF: H, roads: r.roads, houses: r.houses, trees: r.trees });
  // Towers and spires: the outline of a church holds them, but its one roof does not. Until 0.9.38 only small laser places looked for them. Their number has to differ between sections that share a building
  { const N = grid.N, C = grid.C, t = raiseTowers(r.houses, { at: (a, b) => { const i = (a + H) / C | 0, j = (b + H) / C | 0; return i < 0 || j < 0 || i >= N || j >= N ? null : [r.top[j * N + i], r.ground[j * N + i]]; }, C, trees: r.trees }); r.houses = t.houses; let n = 0; for (const h of r.houses) if (h.tower) h.id = (h.id + (x % 997) * 7919 + (y % 997) * 104723 + ++n * 31) % 2147483647; }
  // Every section lines the map up with its own scan. The map is what the sections share, so everything is moved back onto it; otherwise streets and rows of houses would jump by a step between them.
  const [dx, dy] = r.moved; for (const h of r.houses) { h.p = h.p.map(p => [round(p[0] - dx), round(p[1] - dy)]); const f = h.roof; if (f.nx !== undefined) f.v0 = +(f.v0 - f.nx * dx - f.ny * dy).toFixed(3); if (f.c) f.c = [round(f.c[0] - dx), round(f.c[1] - dy)]; } for (const t of [...r.trees, ...r.cars]) { t.x = round(t.x - dx); t.y = round(t.y - dy); }
  // The ground goes out on a grid of whole steps in the frame of this section; NaN cannot be stored, so every point has a height
  const n = Math.floor(2 * H / GROUND) + 1, z = new Float32Array(n * n), N = grid.N, C = grid.C; let low = 1e9; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = Math.min(N - 1, Math.max(0, Math.round((i * GROUND + dx) / C - .5))), b = Math.min(N - 1, Math.max(0, Math.round((j * GROUND + dy) / C - .5))); low = Math.min(low, z[j * n + i] = r.ground[b * N + a]); }
  const small = new Uint8Array(n * n * 2); let last = 0; for (let o = 0; o < n * n; o++) { const v = Math.round((z[o] - low) * 50) & 65535, d = v - last & 65535; small[o] = d & 255; small[n * n + o] = d >> 8; last = v; } // 2 cm steps, stored as differences
  const houses = r.houses.filter(h => own(...middle(h.p))), trees = r.trees.filter(t => own(t.x, t.y)), cars = r.cars.filter(c => own(c.x, c.y));
  return { files, head: { x, y, cx: G.cx, cy: G.cy, k: G.k, half: H, base: r.base, ground: { n, step: GROUND, low: +low.toFixed(3) }, imagery: from, scans: used, roofError: r.roofError, learned: r.learned, points: grid.total, houses, trees, cars }, ground: zlib.deflateSync(small, { level: 6 }) };
}
export function unpackGround(head, data) { const raw = zlib.inflateSync(data), m = head.ground.n ** 2, z = new Float32Array(m); let last = 0; for (let o = 0; o < m; o++) { last = last + (raw[o] | raw[m + o] << 8) & 65535; z[o] = last / 50 + head.ground.low; } return z; }

if (workerData?.sections) {
  const net = createNet(workerData.sections); parentPort.on('message', async m => {
    const part = net.part(); part.onAway = v => parentPort.postMessage({ away: v });
    try { const r = await readSection(part, m, v => parentPort.postMessage({ at: v })); parentPort.postMessage({ done: r ? { files: r.files, head: r.head, ground: r.ground } : { none: true }, bytes: part.count.bytes }); } catch (e) { parentPort.postMessage({ error: e.message, offline: !!e.offline }); }
  });
}
