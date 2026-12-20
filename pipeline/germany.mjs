// Open data of the German states. So far North Rhine-Westphalia (Geobasis NRW, Data licence Germany – zero – 2.0): its laser grids DOM1 and DGM1, every 1 m with and
// without houses and trees, and its LoD2 building model with the real faces of each roof, all in files of one square kilometre listed in an index per product.
// Other states publish the same AdV model (CityGML, same schema) in other packages; they are listed in docs/data-sources.md as they are added.
import { openTiff, windowOf } from './tiff.mjs';
import { inArea } from './borders.mjs';

// Degrees (ETRS89, which is WGS84 to a few cm here) to UTM metres, by Krüger's series, good to a millimetre
export function toUTM(lat, lon, zone = 32) {
  const a = 6378137, f = 1 / 298.257223563, n = f / (2 - f), A = a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64), al = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240], k0 = .9996, D = Math.PI / 180;
  const p = lat * D, l = (lon - (zone * 6 - 183)) * D, s = Math.sin(p), c = 2 * Math.sqrt(n) / (1 + n), t = Math.sinh(Math.atanh(s) - c * Math.atanh(c * s)), xi = Math.atan2(t, Math.cos(l)), eta = Math.atanh(Math.sin(l) / Math.sqrt(1 + t * t));
  let E = eta, N = xi; al.forEach((v, j) => { E += v * Math.cos(2 * (j + 1) * xi) * Math.sinh(2 * (j + 1) * eta); N += v * Math.sin(2 * (j + 1) * xi) * Math.cosh(2 * (j + 1) * eta); });
  return [500000 + k0 * A * E, k0 * A * N];
}
export const inNRW = (lat, lon) => inArea('DE-NW', lat, lon);

const NRW = 'https://www.opengeodata.nrw.de/produkte/geobasis/', PRODUCT = { dsm: 'hm/dom1_tiff/dom1_tiff/', dtm: 'hm/dgm1_tiff/dgm1_tiff/', lod2: '3dg/lod2_gml/lod2_gml/' };
// The files of one product: Map 'E_N' in km → { name, size }, the newest where there are several
export async function nrwFiles(net, kind) {
  const j = await net.json(`nrw/${kind}_index.json`, NRW + PRODUCT[kind] + 'index.json', { days: 30 }), out = new Map();
  for (const d of j.datasets || []) for (const f of d.files || []) { const m = f.name.match(/_32_(\d{3})_(\d{4})_1_nw(?:_(\d{4}))?\.(tif|gml)$/i); if (!m) continue; const k = `${m[1]}_${m[2]}`, o = out.get(k); if (!o || (m[3] || '') > o.year) out.set(k, { name: f.name, size: +f.size || 0, year: m[3] || '' }); }
  return out;
}
// The box of a region in UTM 32, metres
export const utmBox = (G, half, more = 3) => { const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const [lon, lat] = G.geo(a * half, b * half); return toUTM(lat, lon); }), xs = c.map(q => q[0]), ys = c.map(q => q[1]); return [Math.min(...xs) - more, Math.min(...ys) - more, Math.max(...xs) + more, Math.max(...ys) + more]; };
export const squaresIn = box => { const out = []; for (let e = Math.floor(box[0] / 1000); e <= Math.floor(box[2] / 1000); e++) for (let n = Math.floor(box[1] / 1000); n <= Math.floor(box[3] / 1000); n++) out.push(`${e}_${n}`); return out; };

// Answers height(x, y) in local metres for the surface ('dsm') or the bare ground ('dtm'), NaN where nothing was measured. sizeOnly: the bytes to download instead
export async function nrwHeights(net, G, half, kind, fine = 1, sizeOnly = false) {
  if (half > 1500 && fine > 2) { if (sizeOnly) return 0; throw new Error('The NRW files have no coarse levels, so the far land is not read from them'); } // the surroundings come from coarser heights instead
  const box = utmBox(G, half), files = await nrwFiles(net, kind), parts = new Map(); let bytes = 0; const want = squaresIn(box).filter(k => files.has(k));
  await net.each(want, 3, async k => { const f = files.get(k), t = await openTiff(net, `nrw/${f.name}`, NRW + PRODUCT[kind] + f.name); if (!t) return; let level = 0; t.levels.forEach((l, i) => { if (l.dx <= fine * 1.1) level = i; }); const w = await windowOf(net, t, level, box, 6, sizeOnly); if (sizeOnly) bytes += w || 0; else if (w) parts.set(k, w); });
  if (sizeOnly) return bytes;
  const height = (x, y) => { const [lon, lat] = G.geo(x, y), [E, N] = toUTM(lat, lon), p = parts.get(`${Math.floor(E / 1000)}_${Math.floor(N / 1000)}`); return p ? p.value(Math.floor((E - p.x) / p.l.dx), Math.floor((p.y - N) / p.l.dy)) : NaN; };
  return Object.assign(height, { sheets: want.length });
}
export const nrwModelUrl = name => NRW + PRODUCT.lod2 + name;
