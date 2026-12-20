// Reads laser scans from the public USGS bucket. They are stored as a tree of tiles (Entwine Point Tiles): each level adds more points.
import { createRequire } from 'node:module';
import { inside } from './region.mjs';

const BUCKET = 'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/'; let laz = null;
const library = async () => laz ||= await createRequire(import.meta.url)('laz-perf').createLazPerf();
export const safe = id => { if (!/^[\w.-]{1,120}$/.test(id)) throw new Error('Unknown scan name'); return id; };

// Which scans to use for a region: the best one first, and more only where it has gaps. scans: [{ id, density, year, rings (degrees) }].
// Very old or very thin scans count less. More than 25 points per m² brings nothing at this grid size.
export const score = s => Math.min(25, s.density) * (s.year >= 2015 ? 1 : s.year >= 2010 ? .7 : .4);
export function chooseScans(scans, G, half, first) {
  const n = 40, spots = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = ((i + .5) / n * 2 - 1) * half, y = ((j + .5) / n * 2 - 1) * half; spots.push(G.geo(x, y)); }
  const covers = scans.map(s => Uint8Array.from(spots, p => { let odd = false; for (const r of s.rings) if (inside(p[0], p[1], r)) odd = !odd; return odd ? 1 : 0; })), order = scans.map((s, i) => i).sort((a, b) => (scans[b].id === first) - (scans[a].id === first) || score(scans[b]) - score(scans[a])), have = new Uint8Array(n * n), use = [];
  for (const i of order) { let add = 0; for (let q = 0; q < have.length; q++) if (covers[i][q] && !have[q]) add++; if (add < (use.length ? n * n * .004 : 1)) continue; for (let q = 0; q < have.length; q++) if (covers[i][q]) have[q] = 1; use.push(scans[i]); if (use.length === 3) break; }
  return { use, share: have.reduce((a, b) => a + b, 0) / have.length };
}

// What a scan holds over a square: the tiles with their number of points, per level
export async function survey(net, id, box, deepest = 99) {
  const at = `scans/${safe(id)}/`, ept = await net.json(at + 'ept.json', BUCKET + id + '/ept.json'); if (!ept) throw new Error(`The scan ${id} is no longer in the public bucket.`); if (ept.dataType !== 'laszip') throw new Error(`The scan ${id} is stored in a form this app cannot read (${ept.dataType}).`);
  const B = ept.bounds, size = B[3] - B[0], tiles = new Map(), hit = key => { const [d, x, y] = key.split('-').map(Number), s = size / 2 ** d, a = B[0] + x * s, b = B[1] + y * s; return d <= deepest && a < box[2] && a + s > box[0] && b < box[3] && b + s > box[1]; };
  // share of a tile that lies inside the square, for counting
  const share = key => { const [d, x, y] = key.split('-').map(Number), s = size / 2 ** d, a = B[0] + x * s, b = B[1] + y * s; return Math.max(0, Math.min(box[2], a + s) - Math.max(box[0], a)) * Math.max(0, Math.min(box[3], b + s) - Math.max(box[1], b)) / s / s; };
  async function walk(root) { const H = await net.json(`${at}h_${root}.json`, `${BUCKET}${id}/ept-hierarchy/${root}.json`), sub = []; for (const [key, n] of Object.entries(H || {})) { if (!hit(key)) continue; if (n === -1) { if (key !== root) sub.push(key); } else if (n > 0) tiles.set(key, n); } await Promise.all(sub.map(walk)); }
  await walk('0-0-0-0'); const list = [...tiles].map(([key, n]) => ({ id, key, n, depth: +key.split('-')[0], inside: n * share(key) }));
  return { id, ept, size, tiles: list, spacing: d => size / 2 ** d / (ept.span || 128) };
}
// Leaves out the finest levels when the coarser ones already give enough points per m². Answers the tiles to read.
export function enough(s, area, most) { const levels = []; for (const t of s.tiles) levels[t.depth] = (levels[t.depth] || 0) + t.inside; let sum = 0, d = 0; for (; d < levels.length; d++) { sum += levels[d] || 0; if (sum / area >= most) break; } return { tiles: s.tiles.filter(t => t.depth <= d), density: sum / area }; }
// Outlines in the index are rough, and some scans never had their ground marked. So the best few are looked at before choosing: how many points they
// really have here, and whether any of them is marked as ground. Answers { use, share, passed: [{ id, why }] }, each used scan with its tiles and its real density.
export async function pickScans(net, G, job) {
  const H = G.HALF, area = 4 * H * H, good = [], passed = []; for (const s of [...job.scans].sort((a, b) => (b.id === job.first) - (a.id === job.first) || score(b) - score(a)).slice(0, 6)) {
    const t = await survey(net, s.id, G.box()), real = t.tiles.reduce((n, q) => n + q.inside, 0) / area, share = chooseScans([s], G, H).share; if (real < .5) { passed.push({ id: s.id, why: 'it has almost no points here' }); continue; }
    const best = t.tiles.reduce((a, b) => b.inside > a.inside ? b : a), file = await fetchTile(net, best); let n = 0, ground = 0; if (file) await unpack(file, (x, y, z, k) => { n++; if (k === 2 || k === 10 || k === 20) ground++; }); if (ground < n * .01) { passed.push({ id: s.id, why: 'its ground points are not marked' }); continue; }
    good.push({ ...s, listed: s.density, density: real / Math.max(.1, share), survey: t });
  }
  return { ...chooseScans(good, G, H, job.first), passed };
}
export const fetchTile = (net, t) => net.get(`scans/${t.id}/${t.key}.laz`, `${BUCKET}${t.id}/ept-data/${t.key}.laz`, { good: b => b.toString('latin1', 0, 4) === 'LASF' });

// Unpacks a tile and calls take(x, y, z, label, return number, number of returns) for each point; x and y in web map metres
export async function unpack(file, take) {
  const LP = await library(), v = new DataView(file.buffer, file.byteOffset, file.length), S = [0, 1, 2].map(i => v.getFloat64(131 + 8 * i, true)), O = [0, 1, 2].map(i => v.getFloat64(155 + 8 * i, true)), p = LP._malloc(file.length); LP.HEAPU8.set(file, p);
  const z = new LP.LASZip(); z.open(p, file.length); const n = z.getCount(), fmt = z.getPointFormat() & 63, q = LP._malloc(z.getPointLength()); let mem = LP.HEAPU8.buffer, d = new DataView(mem, q, 30); const modern = fmt >= 6, form = { S, O };
  for (let i = 0; i < n; i++) { z.getPoint(q); if (LP.HEAPU8.buffer !== mem) { mem = LP.HEAPU8.buffer; d = new DataView(mem, q, 30); } const b = d.getUint8(14); const X = d.getInt32(0, true), Y = d.getInt32(4, true), Z = d.getInt32(8, true); take(X * S[0] + O[0], Y * S[1] + O[1], Z * S[2] + O[2], modern ? d.getUint8(16) : d.getUint8(15) & 31, modern ? b & 15 : b & 7, modern ? b >> 4 : b >> 3 & 7, X, Y, Z, form); }
  z.delete(); LP._free(p); LP._free(q); return n;
}
