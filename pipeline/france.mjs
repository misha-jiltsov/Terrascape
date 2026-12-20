// Laser heights of France from LiDAR HD (IGN, Licence Ouverte 2.0 / Etalab): the surface model (MNS) and the bare ground (MNT) that IGN makes from its laser points,
// every 0.5 m. The raw-number map service of the Géoplateforme cuts out any square on request, without a key, so only what a place needs is downloaded.
// Where LiDAR HD has not been flown yet the service answers "no value", and the app only offers laser detail inside the published squares (web/coverage/fr-lidar.json).
import { inArea } from './borders.mjs';

export const inFrance = (lat, lon) => inArea('FR', lat, lon);
const N = 512, LAYER = { dsm: 'IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93', dtm: 'IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93' };
const url = (kind, box) => `https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=${LAYER[kind]}&STYLES=normal&CRS=EPSG:3857&BBOX=${box}&WIDTH=${N}&HEIGHT=${N}&FORMAT=image/x-bil;bits=32`;

// Answers height(x, y) in local metres for the surface ('dsm') or the bare ground ('dtm'), NaN where nothing was measured. fine: wanted metres per cell.
// sizeOnly: the bytes to download instead
export async function frenchHeights(net, G, half, kind, fine = .5, sizeOnly = false) {
  const step = Math.max(.5, fine) * N / G.k, b = G.box(half), list = []; for (let j = Math.floor(b[1] / step); j <= Math.floor(b[3] / step); j++) for (let i = Math.floor(b[0] / step); i <= Math.floor(b[2] / step); i++) list.push([i, j]); // step: map units per square
  if (sizeOnly) { let n = 0; for (const [i, j] of list) if (!await net.has(`lidarhd/${kind}_${[i, j, i + 1, j + 1].map(v => (v * step).toFixed(2)).join('_')}.bil`)) n++; return n * N * N * 4; }
  const parts = new Map(); await net.each(list, 4, async ([i, j]) => { const box = [i, j, i + 1, j + 1].map(v => (v * step).toFixed(2)), d = await net.get(`lidarhd/${kind}_${box.join('_')}.bil`, url(kind, box), { good: b => b.length === N * N * 4 }); if (d) parts.set(`${i}/${j}`, d); });
  let seen = 0; const height = (x, y) => { const u = (G.cx + x / G.k) / step, v = (G.cy + y / G.k) / step, i = Math.floor(u), j = Math.floor(v), d = parts.get(`${i}/${j}`); if (!d) return NaN; const h = d.readFloatLE((Math.min(N - 1, (1 - (v - j)) * N | 0) * N + ((u - i) * N | 0)) * 4); return h < -90 || h > 5000 ? NaN : h; };
  for (let k = 0; k < 64; k++) if (!isNaN(height((k % 8 / 3.5 - 1) * half * .9, ((k >> 3) / 3.5 - 1) * half * .9))) seen++;
  if (seen < 16) throw new Error('LiDAR HD has no heights here yet.');
  return Object.assign(height, { sheets: list.length });
}
