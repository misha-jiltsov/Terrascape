// Heights of the bare ground, without houses and trees. England, the Netherlands, Japan, Switzerland and France publish them from laser scans. Everywhere else satellites only
// measured the top of what stands there, so the ground under towns has to be worked out: see underTowns.
import { gridsFor } from './ahn.mjs';
import { readPng } from './pictures.mjs';
import { tilesOver, tileX, tileY } from './region.mjs';
import { openTiff, windowOf } from './tiff.mjs';

const FAR = 6000; // m: half width of the largest land that gets these heights. Larger ones would need very many files, and their points lie too far apart to show it.
const within = (G, half, boxes) => { const a = G.geo(-half, -half), b = G.geo(half, half); return boxes.some(([w, s, e, n]) => a[0] > w && b[0] < e && a[1] > s && b[1] < n); };

// Japan: ready tiles. Red, green and blue make one number of centimetres; 2^23 means nothing was measured.
async function japan(net, G, half, cell) {
  const layers = cell > 9 ? [['dem_png', 14]] : [['dem5a_png', 15], ['dem5b_png', 15], ['dem_png', 14]], sets = [];
  for (const [id, z] of layers) {
    const tiles = new Map(); await net.each(tilesOver(G, half, z), 6, async ([x, y]) => { const b = await net.get(`japan/${id}_${z}_${x}_${y}.png`, `https://cyberjapandata.gsi.go.jp/xyz/${id}/${z}/${x}/${y}.png`, { good: b => b[0] === 0x89 }); if (b) tiles.set(`${x}/${y}`, readPng(b)); }); sets.push({ z, tiles });
  }
  const one = ({ z, tiles }, lon, lat) => { const u = tileX(lon, z), v = tileY(lat, z), t = tiles.get(`${Math.floor(u)}/${Math.floor(v)}`); if (!t) return NaN; const q = (((v % 1) * 256 | 0) * t.w + ((u % 1) * 256 | 0)) * t.n, n = t.data[q] * 65536 + t.data[q + 1] * 256 + t.data[q + 2]; return n === 8388608 ? NaN : (n > 8388608 ? n - 16777216 : n) / 100; };
  return (x, y) => { const [lon, lat] = G.geo(x, y); for (const s of sets) { const h = one(s, lon, lat); if (!isNaN(h)) return h; } return NaN; };
}
// France: the server cuts out any square and sends plain 32-bit numbers
async function france(net, G, half, cell) {
  const N = 512, step = Math.max(2, Math.round(cell / 2)) * N / G.k, b = G.box(half), parts = new Map(), list = []; for (let j = Math.floor(b[1] / step); j <= Math.floor(b[3] / step); j++) for (let i = Math.floor(b[0] / step); i <= Math.floor(b[2] / step); i++) list.push([i, j]); // step: map metres per square
  await net.each(list, 4, async ([i, j]) => { const box = [i, j, i + 1, j + 1].map(v => (v * step).toFixed(2)), d = await net.get(`france/${box.join('_')}.bil`, `https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES&STYLES=normal&CRS=EPSG:3857&BBOX=${box}&WIDTH=${N}&HEIGHT=${N}&FORMAT=image/x-bil;bits=32`, { good: b => b.length === N * N * 4 }); if (d) parts.set(`${i}/${j}`, d); });
  return (x, y) => { const u = (G.cx + x / G.k) / step, v = (G.cy + y / G.k) / step, i = Math.floor(u), j = Math.floor(v), d = parts.get(`${i}/${j}`); if (!d) return NaN; const h = d.readFloatLE((Math.min(N - 1, (1 - (v - j)) * N | 0) * N + ((u - i) * N | 0)) * 4); return h < -90 || h > 5000 ? NaN : h; };
}
export { toLV95 } from './swisslaser.mjs';
import { toLV95 } from './swisslaser.mjs';
// Switzerland: one file for each square kilometre, listed in a catalogue. Only the newest of each square is used.
async function swiss(net, G, half) {
  const [w, s] = G.geo(-half, -half), [e, n] = G.geo(half, half), files = new Map(); let url = `https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swissalti3d/items?bbox=${[w, s, e, n].map(v => v.toFixed(5))}&limit=100`;
  for (let page = 0; url && page < 8; page++) { const r = await net.json(`swiss/list_${[w, s, e, n].map(v => v.toFixed(5)).join('_')}_${page}.json`, url, { days: 60 }); for (const f of r.features) { const [, year, at] = f.id.match(/_(\d{4})_(\d+-\d+)$/) || []; if (!at || files.get(at)?.year >= year) continue; const a = Object.values(f.assets).find(a => /_2_2056_5728\.tif$/.test(a.href)); if (a) files.set(at, { year, href: a.href }); } url = r.links?.find(l => l.rel === 'next')?.href; }
  const parts = new Map(); await net.each([...files], 4, async ([at, f]) => { const t = await openTiff(net, `swiss/${f.year}_${at}`, f.href), [a, b] = at.split('-').map(v => +v * 1000); if (t) parts.set(at, await windowOf(net, t, 0, [a, b, a + 1000, b + 1000])); });
  return (x, y) => { const [lon, lat] = G.geo(x, y), [E, N] = toLV95(lat, lon), p = parts.get(`${Math.floor(E / 1000)}-${Math.floor(N / 1000)}`); return p ? p.value(Math.floor((E - p.x) / p.l.dx), Math.floor((p.y - N) / p.l.dy)) : NaN; };
}
const SOURCES = [
  { id: 'laser-england', spacing: 1, most: FAR, fits: (G, h) => gridsFor(G.lat, G.lon)?.id === 'EA', load: (net, G, h, c) => gridsFor(G.lat, G.lon).heights(net, G, h, 'dtm', h > 1500 ? 8 : 4) },
  { id: 'laser-nrw', spacing: 1, most: 1500, fits: (G, h) => gridsFor(G.lat, G.lon)?.id === 'NRW', load: (net, G, h, c) => gridsFor(G.lat, G.lon).heights(net, G, h, 'dtm', 1) },
  { id: 'laser-flanders', spacing: 1, most: 1500, fits: (G, h) => gridsFor(G.lat, G.lon)?.id === 'VL', load: (net, G, h, c) => gridsFor(G.lat, G.lon).heights(net, G, h, 'dtm', 1) },
  { id: 'laser-netherlands', spacing: .5, most: FAR, fits: (G, h) => gridsFor(G.lat, G.lon)?.id === 'AHN', load: (net, G, h, c) => gridsFor(G.lat, G.lon).heights(net, G, h, 'dtm', Math.max(2, c / 2)) },
  { id: 'laser-japan', spacing: 5, most: FAR, fits: (G, h) => within(G, h, [[122.9, 24, 145.9, 45.6]]) && !within(G, h, [[124, 33.9, 129, 39]]), load: japan },
  { id: 'laser-switzerland', spacing: 2, most: 3000, fits: (G, h) => within(G, h, [[5.95, 45.82, 10.5, 47.81]]), load: swiss },
  { id: 'france', spacing: 1, most: FAR, fits: (G, h) => within(G, h, [[-5.2, 41.3, 9.6, 51.1]]), load: france },
];
export const groundSources = (G, half) => SOURCES.filter(s => half <= s.most && s.fits(G, half));
// Answers { height(x, y), source, spacing }, or null where no such heights are published. cell: metres between the points that will be asked for
export async function bareGround(net, G, half, cell, say) {
  for (const s of groundSources(G, half)) {
    try { const height = await s.load(net, G, half + 20, cell); let n = 0; for (let j = 0; j < 15; j++) for (let i = 0; i < 15; i++) if (!isNaN(height((i / 7 - 1) * half, (j / 7 - 1) * half))) n++; if (n > 225 * .35) return { height, source: s.id, spacing: s.spacing }; } catch (e) { if (e.offline) throw e; say(`The bare-ground heights of this country could not be had. ${e.message}`, 'warning'); }
  }
  return null;
}

// ---------- grids of N × N points, C metres apart
function blur(a, N, s) {
  const r = Math.ceil(s * 2.5), k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / 2 / s / s)); let o = a;
  for (const [p, q] of [[1, N], [N, 1]]) { const b = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let t = 0, c = 0; for (let e = Math.max(-r, -i); e <= r && i + e < N; e++) { const w = k[e + r]; t += o[j * q + (i + e) * p] * w; c += w; } b[j * q + i * p] = t / c; } o = b; } return o;
}
// Puts measured ground into H. Small gaps, as under houses, are closed from their edges. Further from any measurement the old height stays, moved to fit.
export function lay(H, N, C, half, ground) {
  const T = new Float32Array(N * N), known = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const h = ground.height(i * C - half, j * C - half); if (!isNaN(h)) { T[j * N + i] = h; known[j * N + i] = 1; } }
  const gap = (v, s) => { const w = blur(known, N, s), b = blur(v.map((h, i) => h * known[i]), N, s); return [b.map((h, i) => w[i] > 1e-5 ? h / w[i] : NaN), w]; }, [near, sure] = gap(T, Math.max(1, 25 / C)), [off] = gap(T.map((h, i) => h - H[i]), Math.max(2, 150 / C)); let share = 0;
  for (let i = 0; i < H.length; i++) { if (known[i]) { H[i] = T[i]; share++; continue; } const t = Math.min(1, sure[i] * 12), far = H[i] + (isNaN(off[i]) ? 0 : off[i]); H[i] = isNaN(near[i]) ? far : near[i] * t + far * (1 - t); } return share / H.length;
}
// Satellite heights in towns are a blur of roofs and streets. Where the map has buildings, half of their blurred height is taken off first. A smooth ground is then laid through
// the rest, pulled down by open spots and hardly lifted by what sticks out. Tested on six English towns, where the true ground is known: see docs/generation.md.
export function underTowns(H, cls, N, C, half, buildings = []) {
  const n = N - 1, share = new Float32Array(N * N), mass = new Float32Array(N * N), town = new Float32Array(N * N), F = 3, st = C / F; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (cls[j * n + i] === 50) town[j * N + i] = 1;
  for (const b of buildings) { const h = b.h || (b.floors ? b.floors * 3.2 + 1 : 7.5), xs = b.p.map(p => p[0]), ys = b.p.map(p => p[1]); for (let y = Math.ceil((Math.min(...ys) + half) / st); y <= (Math.max(...ys) + half) / st; y++) { const Y = y * st - half, cut = []; b.p.forEach((p, i) => { const q = b.p[(i + 1) % b.p.length]; if ((p[1] > Y) !== (q[1] > Y)) cut.push(p[0] + (q[0] - p[0]) * (Y - p[1]) / (q[1] - p[1])); }); cut.sort((a, b) => a - b); for (let k = 0; k + 1 < cut.length; k += 2) for (let x = Math.ceil((cut[k] + half) / st); x <= (cut[k + 1] + half) / st; x++) { const u = Math.round(x / F), v = Math.round(y / F); if (u >= 0 && v >= 0 && u < N && v < N) { share[v * N + u] += 1 / F / F; mass[v * N + u] += h / F / F; } } } }
  for (let i = 0; i < town.length; i++) if (share[i] > .1) town[i] = 1; if (!town.some(Boolean)) return 0;
  const B = blur(share, N, Math.max(.5, 15 / C)), L = blur(mass, N, Math.max(.5, 15 / C)), Q = H.map((h, i) => h - .5 * L[i]), open = B.map(v => Math.max(.03, 1 - v) ** 2), s = Math.max(1, 80 / C); let z = null;
  for (let turn = 0; turn < 6; turn++) { const w = open.map((v, i) => { const d = z ? Q[i] - z[i] : 0; return v / (1 + (d / (d > 0 ? 1.5 : 3)) ** 2); }), a = blur(w, N, s), b = blur(w.map((v, i) => v * (Q[i] - (z ? z[i] : 0))), N, s); z = H.map((_, i) => (z ? z[i] : 0) + b[i] / a[i]); }
  const t = blur(town, N, Math.max(1, 20 / C)); let most = 0; for (let i = 0; i < H.length; i++) { const v = Math.min(1, t[i] * 1.4), h = Math.min(H[i], z[i]) * v + H[i] * (1 - v); most = Math.max(most, H[i] - h); H[i] = h; } return most;
}
// Looks for humps that are left inside blocks of houses: ground that stands well above its surroundings 60 m around. Answers the share of the built-up points, and the highest.
export function humps(H, cls, N, C) { const n = N - 1, r = Math.max(1, Math.round(60 / C)), around = blur(H, N, Math.max(1, 60 / C)); let built = 0, bad = 0, high = 0; for (let j = r; j < n - r; j++) for (let i = r; i < n - r; i++) { if (cls[j * n + i] !== 50) continue; built++; const d = H[j * N + i] - around[j * N + i]; high = Math.max(high, d); if (d > 2.5) bad++; } return { share: built ? bad / built : 0, high }; }
