// Aerial and satellite photos, and the world's height tiles.
import fs from 'node:fs';
import zlib from 'node:zlib';
import jpeg from 'jpeg-js';
import { address } from './address.mjs';
import { allow } from './net.mjs';
import { tileLat, tileLon, tilesOver, tileX, tileY } from './region.mjs';

export const decodeJpeg = b => jpeg.decode(b, { useTArray: true, maxMemoryUsageInMB: 2048, maxResolutionInMP: 200 });
const isJpeg = b => b[0] === 0xff && b[1] === 0xd8, isPng = b => b[0] === 0x89 && b[1] === 0x50, round = v => v.toFixed(1);

// Pictures that come as ready-made map tiles: good for large areas, because nobody has to put them together first
export const TILED = {
  satellite: { z: 14, folder: 'satellite', url: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg` },
  basemap: { z: 16, folder: 'basemap', url: (z, x, y) => `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${z}/${y}/${x}` },
};
// The sharp photos that countries and cities publish. The globe shows the same ones; both read the list in web/earth/sources.json.
const LIST = JSON.parse(fs.readFileSync(['../web', '../../web'].map(d => new URL(d + '/earth/sources.json', import.meta.url)).find(u => fs.existsSync(u)), 'utf8')).imagery;
export const NATIONAL = Object.entries(LIST).filter(([k, s]) => s.boxes && k !== 'aerial').map(([id, s]) => ({ id, ...s })); for (const s of NATIONAL) allow(s.url), TILED[s.id] = { z: s.max, folder: `photos-${s.id}`, at: s.url.includes('{bbox}') ? 6 : 12, url: (z, x, y) => address(s.url, z, x, y) };
// Outside their country these servers send empty squares: one colour all over
const empty = p => { const n = p.n || 4, d = p.data, q = d.length / n; let lo = 255, hi = 0; for (let i = 0; i < 400; i++) { const o = Math.floor(i * q / 400) * n; lo = Math.min(lo, d[o], d[o + 1], d[o + 2]); hi = Math.max(hi, d[o], d[o + 1], d[o + 2]); } return hi - lo < 6; };
// Which of them covers this square: looks at five spots. Answers its id, or null.
export async function nationalPhoto(net, G, half) {
  for (const s of NATIONAL) { const z = Math.min(s.max, 17); if (!s.boxes.some(([w, a, e, b]) => G.lon > w && G.lon < e && G.lat > a && G.lat < b)) continue; let ok = true; await net.each([[0, 0], [-.9, -.9], [.9, -.9], [.9, .9], [-.9, .9]], 5, async ([a, b]) => { const [lon, lat] = G.geo(a * half, b * half), x = Math.floor(tileX(lon, z)), y = Math.floor(tileY(lat, z)), t = TILED[s.id], d = await net.get(`${t.folder}/${z}_${x}_${y}.jpg`, t.url(z, x, y), { good: b => isJpeg(b) || isPng(b), tries: 2 }).catch(e => { if (e.offline) throw e; return null; }); if (!d || empty(isJpeg(d) ? decodeJpeg(d) : readPng(d))) ok = false; }); if (ok) return s.id; }
  return null;
}
// One photo of the square, north at the top. source: 'aerial' (USGS, sharp, put together on request), 'basemap' (USGS, about 2 m) or 'satellite' (10 m, whole world)
// Satellite pictures are far darker and bluer than a photo by day. These factors bring grass, roofs and streets to the brightness they have in aerial photos; bright spots are held back, so they keep their shape.
const LIFT = [2, 1.8, 1.5], lift = (v, e) => { const q = v * LIFT[e]; return q < 170 ? q : 255 - 85 * Math.exp((170 - q) / 85); };
export async function photo(net, G, half, size, source) {
  if (source === 'aerial') { const b = G.box(half).map(round); return net.get(`photos/usgs_${b.join('_')}_${size}.jpg`, `https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage?bbox=${b}&bboxSR=3857&imageSR=3857&size=${size},${size}&format=jpg&f=image`, { good: isJpeg, days: 365, tries: 3, wait: 45000 }); }
  const { z: finest, folder, url, at = 12 } = TILED[source], z = Math.min(finest, Math.ceil(Math.log2(2 * Math.PI * 6378137 * G.k / 256 / (2 * half / size)) - .35)), tiles = new Map(); await net.each(tilesOver(G, half, z), at, async ([x, y]) => { const b = await net.get(`${folder}/${z}_${x}_${y}.jpg`, url(z, x, y), { good: b => isJpeg(b) || isPng(b) }); if (!b) return; const p = isJpeg(b) ? decodeJpeg(b) : readPng(b); tiles.set(`${x}/${y}`, { data: p.data, width: p.width || p.w, n: p.n || 4 }); });
  if (!tiles.size) throw new Error('No picture exists here.'); const out = Buffer.alloc(size * size * 4, 255), T = 256; for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const [lon, lat] = G.geo(((i + .5) / size * 2 - 1) * half, (1 - (j + .5) / size * 2) * half), u = tileX(lon, z), v = tileY(lat, z), t = tiles.get(`${Math.floor(u)}/${Math.floor(v)}`); if (!t) { out[(j * size + i) * 4] = 110; out[(j * size + i) * 4 + 1] = 118; out[(j * size + i) * 4 + 2] = 112; continue; } const q = (Math.min(T - 1, (v % 1) * T | 0) * t.width + Math.min(T - 1, (u % 1) * T | 0)) * t.n, o = (j * size + i) * 4; out[o] = t.data[q]; out[o + 1] = t.data[q + 1]; out[o + 2] = t.data[q + 2]; }
  if (source === 'satellite') for (let o = 0; o < out.length; o++) if ((o & 3) < 3) out[o] = lift(out[o], o & 3);
  return jpeg.encode({ data: out, width: size, height: size }, 92).data;
}

// Reads the usual kinds of PNG: colours, colours from a list, or grey
export function readPng(b) {
  let at = 8, w = 0, h = 0, n = 3, list = null; const parts = []; while (at < b.length) { const l = b.readUInt32BE(at), k = b.toString('latin1', at + 4, at + 8), d = b.subarray(at + 8, at + 8 + l); if (k === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); n = { 0: 1, 2: 3, 3: 1, 6: 4 }[d[9]]; if (d[8] !== 8 || !n || d[12]) throw new Error('A map tile has an unknown format.'); } else if (k === 'PLTE') list = d; else if (k === 'IDAT') parts.push(d); at += 12 + l; }
  const s = zlib.inflateSync(Buffer.concat(parts)), row = w * n, o = new Uint8Array(row * h);
  for (let j = 0; j < h; j++) { const f = s[j * (row + 1)]; for (let i = 0; i < row; i++) { const q = j * row + i, a = i >= n ? o[q - n] : 0, u = j ? o[q - row] : 0, c = i >= n && j ? o[q - row - n] : 0; let p = 0; if (f === 1) p = a; else if (f === 2) p = u; else if (f === 3) p = a + u >> 1; else if (f === 4) { const e = a + u - c, x = Math.abs(e - a), y = Math.abs(e - u), z = Math.abs(e - c); p = x <= y && x <= z ? a : y <= z ? u : c; } o[q] = s[j * (row + 1) + 1 + i] + p; } }
  if (n === 1) { const c = new Uint8Array(w * h * 3); for (let i = 0; i < w * h; i++) for (let e = 0; e < 3; e++) c[i * 3 + e] = list ? list[o[i] * 3 + e] : o[i]; return { w, h, n: 3, data: c }; }
  return { w, h, n, data: o };
}
// Heights of bare ground above sea level around the region, from the same tiles the globe uses. Answers a function of x and y.
export async function worldHeights(net, G, half, z = 13) {
  const tiles = new Map(); await net.each(tilesOver(G, half, z), 6, async ([x, y]) => { const b = await net.get(`heights/${z}_${x}_${y}.png`, `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`, { good: b => b[0] === 0x89 }); if (b) tiles.set(`${x}/${y}`, readPng(b)); });
  const one = (i, j) => { const x = Math.floor(i / 256), y = Math.floor(j / 256), t = tiles.get(`${x}/${y}`); if (!t) return NaN; const q = ((j - y * 256) * t.w + i - x * 256) * t.n; return t.data[q] * 256 + t.data[q + 1] + t.data[q + 2] / 256 - 32768; };
  return (x, y) => { const [lon, lat] = G.geo(x, y), u = tileX(lon, z) * 256 - .5, v = tileY(lat, z) * 256 - .5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, c = [one(i, j), one(i + 1, j), one(i, j + 1), one(i + 1, j + 1)], m = c.find(q => !isNaN(q)); for (let q = 0; q < 4; q++) if (isNaN(c[q])) c[q] = m; return (c[0] * (1 - a) + c[1] * a) * (1 - b) + (c[2] * (1 - a) + c[3] * a) * b; };
}
export { tileLat, tileLon };
