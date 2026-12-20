// Laser heights of Switzerland and Liechtenstein from swisstopo (free to use with credit): swissSURFACE3D Raster, the surface with everything on it, and swissALTI3D,
// the bare ground, both every 0.5 m in files of one square kilometre listed in the STAC catalogue of data.geo.admin.ch. Only the newest file of each square is used,
// and only the parts of it that are needed. They stand in for laser points like the Dutch and English grids (see ahn.mjs).
import { openTiff, windowOf } from './tiff.mjs';
import { inArea } from './borders.mjs';

export const inSwitzerland = (lat, lon) => inArea('CH', lat, lon); // with Liechtenstein
// Degrees to the Swiss national grid LV95 in metres (the formula of swisstopo, good to about 1 m)
export function toLV95(lat, lon) { const p = (lat * 3600 - 169028.66) / 10000, l = (lon * 3600 - 26782.5) / 10000; return [2600072.37 + 211455.93 * l - 10938.51 * l * p - .36 * l * p * p - 44.54 * l ** 3, 1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p ** 3]; }
// And back (swisstopo's formula, good to about 0.1 ")
export function fromLV95(E, N) { const y = (E - 2600000) / 1e6, x = (N - 1200000) / 1e6, l = 2.6779094 + 4.728982 * y + .791484 * y * x + .1306 * y * x * x - .0436 * y ** 3, p = 16.9023892 + 3.238272 * x - .270978 * y * y - .002528 * x * x - .0447 * y * y * x - .014 * x ** 3; return [p * 100 / 36, l * 100 / 36]; }

const STAC = 'https://data.geo.admin.ch/api/stac/v0.9/collections/', KINDS = { dsm: ['ch.swisstopo.swisssurface3d-raster', /_0\.5_2056_5728\.tif$/], dtm: ['ch.swisstopo.swissalti3d', /_0\.5_2056_5728\.tif$/] };

// The newest file of each square of 1 km that touches the box (in LV95). Answers Map 'E-N' → { year, href }
async function filesIn(net, kind, box) {
  const [coll, pick] = KINDS[kind], [s, w] = fromLV95(box[0], box[1]), [n, e] = fromLV95(box[2], box[3]), b = [w - .001, s - .001, e + .001, n + .001].map(v => v.toFixed(4)), files = new Map(); let url = `${STAC}${coll}/items?bbox=${b.join(',')}&limit=100`;
  for (let page = 0; url && page < 20; page++) {
    const r = await net.json(`swiss/${kind}_${b.join('_')}_${page}.json`, url, { days: 60 });
    for (const f of r.features) { const [, year, at] = f.id.match(/_(\d{4})_(\d+-\d+)$/) || []; if (!at || files.get(at)?.year >= year) continue; const [E, N] = at.split('-').map(v => +v * 1000); if (E > box[2] || E + 1000 < box[0] || N > box[3] || N + 1000 < box[1]) continue; const a = Object.values(f.assets).find(a => pick.test(a.href)); if (a) files.set(at, { year, href: a.href }); }
    url = r.links?.find(l => l.rel === 'next')?.href;
  }
  return files;
}

// Answers height(x, y) in local metres for the surface ('dsm') or the bare ground ('dtm'), NaN where nothing was measured. fine: wanted metres per cell.
// sizeOnly: answers the bytes that would be downloaded instead
export async function swissHeights(net, G, half, kind, fine = .5, sizeOnly = false) {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const [lon, lat] = G.geo(a * half, b * half); return toLV95(lat, lon); }), xs = corners.map(c => c[0]), ys = corners.map(c => c[1]), box = [Math.min(...xs) - 3, Math.min(...ys) - 3, Math.max(...xs) + 3, Math.max(...ys) + 3];
  const files = await filesIn(net, kind, box), parts = new Map(); let bytes = 0;
  await net.each([...files], 3, async ([at, f]) => { const t = await openTiff(net, `swiss/${kind}_${f.year}_${at}`, f.href); if (!t) return; let level = 0; t.levels.forEach((l, i) => { if (l.dx <= fine * 1.1) level = i; }); const w = await windowOf(net, t, level, box, 6, sizeOnly); if (sizeOnly) bytes += w || 0; else if (w) parts.set(at, w); });
  if (sizeOnly) return bytes;
  const height = (x, y) => { const [lon, lat] = G.geo(x, y), [E, N] = toLV95(lat, lon), p = parts.get(`${Math.floor(E / 1000)}-${Math.floor(N / 1000)}`); return p ? p.value(Math.floor((E - p.x) / p.l.dx), Math.floor((p.y - N) / p.l.dy)) : NaN; };
  return Object.assign(height, { sheets: files.size, years: [...new Set([...files.values()].map(f => +f.year))].sort() });
}
