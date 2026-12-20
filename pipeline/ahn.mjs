// Laser heights of the Netherlands (Actueel Hoogtebestand Nederland, public domain): two grids of 0.5 m made from a laser scan, one with everything on it and one with the bare
// ground. They stand in for the laser points of other countries. Only the needed parts of the large files are downloaded.
import { englishHeights, inEngland } from './england.mjs';
import { openTiff, windowOf } from './tiff.mjs';
import { inArea } from './borders.mjs';
import { inSwitzerland, swissHeights } from './swisslaser.mjs';
import { inNRW, nrwHeights } from './germany.mjs';
import { frenchHeights, inFrance } from './france.mjs';
import { flemishHeights, inFlanders } from './belgium.mjs';

export const inNetherlands = (lat, lon) => inArea('NL', lat, lon);
// Degrees to the Dutch national grid in metres. The usual approximation, good to about 0.3 m over the whole country.
export function toRD(lat, lon) {
  const a = .36 * (lat - 52.1551744), b = .36 * (lon - 5.38720621), P = (l, s) => l.reduce((t, [p, q, k]) => t + k * a ** p * b ** q, s);
  return [P([[0, 1, 190094.945], [1, 1, -11832.228], [2, 1, -114.221], [0, 3, -32.391], [1, 0, -.705], [3, 1, -2.34], [1, 3, -.608], [0, 2, -.008], [2, 3, .148]], 155000), P([[1, 0, 309056.544], [0, 2, 3638.893], [2, 0, 73.077], [1, 2, -157.984], [3, 0, 59.788], [0, 1, .433], [2, 2, -6.439], [1, 1, -.032], [0, 4, .092], [1, 4, -.054]], 463000)];
}
const FOLDER = 'https://service.pdok.nl/rws/ahn/atom/downloads/', INDEX = 'https://service.pdok.nl/rws/actueel-hoogtebestand-nederland/atom/downloads/dsm_05m/kaartbladindex.json';

// Answers height(x, y) in local metres for the surface ('dsm') or the bare ground ('dtm'), NaN where nothing was measured. fine: wanted metres per cell
export async function dutchHeights(net, G, half, kind, fine = .5, sizeOnly = false) {
  const index = await net.json('ahn/index.json', INDEX, { days: 60 }), corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const [lon, lat] = G.geo(a * half, b * half); return toRD(lat, lon); }), xs = corners.map(c => c[0]), ys = corners.map(c => c[1]), box = [Math.min(...xs) - 3, Math.min(...ys) - 3, Math.max(...xs) + 3, Math.max(...ys) + 3], parts = [];
  const sheets = index.features.filter(f => { const r = f.geometry.coordinates[0], X = r.map(p => p[0]), Y = r.map(p => p[1]); return Math.min(...X) < box[2] && Math.max(...X) > box[0] && Math.min(...Y) < box[3] && Math.max(...Y) > box[1]; }).map(f => String(f.properties.kaartbladNr)).filter(n => /^R_\w{5,6}$/.test(n)); let bytes = 0;
  await net.each(sheets, 3, async n => { const file = kind === 'dsm' ? `dsm_05m/${n}.tif` : `dtm_05m/M_${n.slice(2)}.tif`, t = await openTiff(net, `ahn/${file.replace('/', '_')}`, FOLDER + file); if (!t) return; let level = 0; t.levels.forEach((l, i) => { if (l.dx <= fine * 1.1) level = i; }); const w = await windowOf(net, t, level, box, 6, sizeOnly); if (sizeOnly) bytes += w || 0; else if (w) parts.push(w); });
  if (sizeOnly) return bytes; const height = (x, y) => { const [lon, lat] = G.geo(x, y), [X, Y] = toRD(lat, lon); for (const w of parts) { const v = w.value(Math.floor((X - w.x) / w.l.dx), Math.floor((w.y - Y) / w.l.dy)); if (!isNaN(v)) return v; } return NaN; };
  return Object.assign(height, { sheets: sheets.length });
}
// The countries that publish ready-made grids of laser heights instead of points. photo: the open aerial photo that goes with them
export const gridsFor = (lat, lon) => inNetherlands(lat, lon) ? { id: 'AHN', name: 'Actueel Hoogtebestand Nederland', listed: 10, year: null, word: 'Dutch', cell: .5, photo: 'dutch', heights: dutchHeights } : inSwitzerland(lat, lon) ? { id: 'CH', name: 'swissSURFACE3D and swissALTI3D', listed: 15, year: null, word: 'Swiss', cell: .5, photo: null, heights: swissHeights } : inNRW(lat, lon) ? { id: 'NRW', name: 'DOM1 and DGM1, North Rhine-Westphalia', listed: 4, year: null, word: 'North Rhine-Westphalian', cell: 1, photo: null, heights: nrwHeights } : inFlanders(lat, lon) ? { id: 'VL', name: 'DHMV II, Flanders', listed: 16, year: null, word: 'Flemish', cell: 1, photo: null, heights: flemishHeights } : inFrance(lat, lon) ? { id: 'FR', name: 'LiDAR HD, IGN', listed: 10, year: null, word: 'French', cell: .5, photo: null, heights: frenchHeights } : inEngland(lat, lon) && inArea('GB', lat, lon) ? { id: 'EA', name: 'LIDAR Composite, England', listed: 1, year: null, word: 'English', cell: 1, photo: null, heights: englishHeights } : null;
// Puts the two grids into the cells of a place, as if they were points: one on top, and one on the ground where the ground could be seen
export async function fillGrid(grid, top, bare, step = () => {}) {
  const { HALF, C, N } = grid; let sure = 0;
  for (let j = 0; j < N; j++) { for (let i = 0; i < N; i++) { const x = (i + .5) * C - HALF, y = (j + .5) * C - HALF, t = top(x, y), g = bare(x, y), flat = !isNaN(g) && (isNaN(t) || t - g < .25); if (!isNaN(g)) { grid.add(x, y, g, 2, flat ? 1 : 2, flat ? 1 : 2); sure++; } if (!isNaN(t) && !flat) grid.add(x, y, t, 1, 1, isNaN(g) ? 1 : 2); } if (j % 40 === 0) { step(j / N); await null; } }
  return sure / (N * N);
}
