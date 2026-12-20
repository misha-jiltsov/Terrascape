// How high the buildings of a neighbourhood are on average, all over the world: GHS-BUILT-H of the European Commission (Joint Research Centre), one number for every 100 m, from satellite pictures and radar of 2018.
// Says nothing about a single building. Used only where no source knows a height at all: there it is a better guess than a usual height for the kind of building (tested in four cities, see docs/data-sources.md).
import zlib from 'node:zlib';
import { openTiff, windowOf } from './tiff.mjs';

export const AVERAGES = { id: 'ghs-built-h', on: true, name: 'GHS-BUILT-H R2023A', licence: 'CC BY 4.0', page: 'https://human-settlement.emergency.copernicus.eu/ghs_buH2023.php', credit: 'European Commission, Joint Research Centre' };
const HOME = 'https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_BUILT_H_GLOBE_R2023A/GHS_BUILT_H_ANBH_E2018_GLOBE_R2023A_4326_3ss/V1-0/tiles/GHS_BUILT_H_ANBH_E2018_GLOBE_R2023A_4326_3ss_V1_0_', WEST = -180.0079167, NORTH = 89.0995835, ALL = 12000, PART = 1200, STEP = 10 / ALL; // a file covers 10 degrees; a part of 1 degree is kept

// The first picture in a zip file
function unzip(b) {
  let e = b.length - 22; while (e > 0 && b.readUInt32LE(e) !== 0x06054b50) e--; let p = b.readUInt32LE(e + 16);
  for (let n = b.readUInt16LE(e + 10); n--;) { const name = b.toString('utf8', p + 46, p + 46 + b.readUInt16LE(p + 28)), size = b.readUInt32LE(p + 20), at = b.readUInt32LE(p + 42), way = b.readUInt16LE(p + 10); if (name.endsWith('.tif')) { const from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), raw = b.subarray(from, from + size); return way ? zlib.inflateRawSync(raw) : raw; } p += 46 + b.readUInt16LE(p + 28) + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32); } throw new Error('The file of average heights holds no picture.');
}
// Reads one part out of the large file and keeps it as decimetres
const reader = (a, b) => () => { const parts = []; return { take: p => parts.push(Buffer.from(p)), async end() {
  const file = unzip(Buffer.concat(parts)); parts.length = 0; const net = { get: async (k, u, o) => file.subarray(...o.range), each: async (l, n, w) => { for (const x of l) await w(x); } }, t = await openTiff(net, '', ''), l = t.levels[0], x = t.geo.x + a * PART * l.dx, y = t.geo.y - b * PART * l.dy, w = await windowOf(net, t, 0, [x, y - PART * l.dy, x + PART * l.dx, y]), out = new Uint16Array(PART * PART);
  for (let j = 0; j < PART; j++) for (let i = 0; i < PART; i++) { const v = w?.value(a * PART + i, b * PART + j); if (v > 0 && v < 500) out[j * PART + i] = Math.round(v * 10); } return { heights: zlib.deflateSync(Buffer.from(out.buffer)).toString('base64') }; } }; };

// Answers at(x, y): the average height of the buildings there in metres, or NaN where the map has none. null when the file does not exist
export async function averageHeights(net, G, half) {
  if (!AVERAGES.on) return null; net.allow(HOME); const parts = new Map(), [w, s] = G.geo(-half - 150, -half - 150), [e, n] = G.geo(half + 150, half + 150), col = lon => Math.floor((lon - WEST) / STEP), row = lat => Math.floor((NORTH - lat) / STEP);
  for (let b = Math.floor(row(n) / PART); b <= Math.floor(row(s) / PART); b++) for (let a = Math.floor(col(w) / PART); a <= Math.floor(col(e) / PART); a++) {
    const per = ALL / PART, C = Math.floor(a / per) + 1, R = Math.floor(b / per) + 1, r = await net.digest(`average/ghs2018_${a}_${b}.json`, `${HOME}R${R}_C${C}.zip`, reader(a % per, b % per)); if (r) { const raw = zlib.inflateSync(Buffer.from(r.heights, 'base64')); parts.set(`${a},${b}`, new Uint16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length))); } }
  if (!parts.size) return null; const cell = (i, j) => (parts.get(`${Math.floor(i / PART)},${Math.floor(j / PART)}`)?.[j % PART * PART + i % PART] || 0) / 10;
  return (x, y) => { const [lon, lat] = G.geo(x, y), i = (lon - WEST) / STEP - .5, j = (NORTH - lat) / STEP - .5, i0 = Math.floor(i), j0 = Math.floor(j); let sum = 0, all = 0; for (const [p, q] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const v = cell(i0 + p, j0 + q), k = (p ? i - i0 : 1 - i + i0) * (q ? j - j0 : 1 - j + j0); if (v > 0) { sum += v * k; all += k; } } return all > .2 ? sum / all : NaN; };
}
