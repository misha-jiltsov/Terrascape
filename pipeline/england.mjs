// Laser heights of England (Environment Agency, LIDAR Composite 2022, Open Government Licence): two grids of 1 m, one with everything on it and one with the bare ground.
// The same idea as in ahn.mjs. The server cuts out any rectangle on request, without a key. It asks for at most 200 requests a minute; a place needs fewer than 70.
export const inEngland = (lat, lon) => lat > 49.8 && lat < 55.85 && lon > -6.5 && lon < 1.85; // roughly: whether heights exist is seen from the answer

// Degrees (WGS 84) to the British national grid in metres. The usual seven-number change of datum, which can be off by 2 to 3 m; recognise.mjs moves the map outlines onto the scan afterwards.
export function toBNG(lat, lon) {
  const R = Math.PI / 180, cart = (f, l, a, b) => { const e = 1 - b * b / (a * a), v = a / Math.sqrt(1 - e * Math.sin(f) ** 2); return [v * Math.cos(f) * Math.cos(l), v * Math.cos(f) * Math.sin(l), (1 - e) * v * Math.sin(f)]; }, [x, y, z] = cart(lat * R, lon * R, 6378137, 6356752.3142);
  const s = 1 + 20.4894e-6, sec = R / 3600, rx = -.1502 * sec, ry = -.247 * sec, rz = -.8421 * sec, X = -446.448 + s * x - rz * y + ry * z, Y = 125.157 + rz * x + s * y - rx * z, Z = -542.06 - ry * x + rx * y + s * z;
  const a = 6377563.396, b = 6356256.909, e = 1 - b * b / (a * a), p = Math.hypot(X, Y); let f = Math.atan2(Z, p * (1 - e)); for (let i = 0; i < 6; i++) { const v = a / Math.sqrt(1 - e * Math.sin(f) ** 2); f = Math.atan2(Z + e * v * Math.sin(f), p); } const l = Math.atan2(Y, X);
  const F0 = .9996012717, f0 = 49 * R, l0 = -2 * R, n = (a - b) / (a + b), si = Math.sin(f), co = Math.cos(f), v = a * F0 / Math.sqrt(1 - e * si * si), r = a * F0 * (1 - e) / (1 - e * si * si) ** 1.5, h = v / r - 1, t2 = Math.tan(f) ** 2, d = l - l0;
  const M = b * F0 * ((1 + n + 1.25 * n * n + 1.25 * n ** 3) * (f - f0) - (3 * n + 3 * n * n + 21 / 8 * n ** 3) * Math.sin(f - f0) * Math.cos(f + f0) + (15 / 8 * n * n + 15 / 8 * n ** 3) * Math.sin(2 * (f - f0)) * Math.cos(2 * (f + f0)) - 35 / 24 * n ** 3 * Math.sin(3 * (f - f0)) * Math.cos(3 * (f + f0)));
  return [400000 + v * co * d + v / 6 * co ** 3 * (v / r - t2) * d ** 3 + v / 120 * co ** 5 * (5 - 18 * t2 + t2 * t2 + 14 * h - 58 * t2 * h) * d ** 5, M - 100000 + v / 2 * si * co * d * d + v / 24 * si * co ** 3 * (5 - t2 + 9 * h) * d ** 4 + v / 720 * si * co ** 5 * (61 - 58 * t2 + t2 * t2) * d ** 6];
}
const SETS = { dsm: ['lidar-composite-digital-surface-model-first-return-dsm-1m', 'df4e3ec3-315e-48aa-aaaf-b5ae74d7b2bb__Lidar_Composite_Elevation_FZ_DSM_1m'], dtm: ['lidar-composite-digital-terrain-model-dtm-1m', '13787b9a-26a4-4775-8523-806d13af58fc__Lidar_Composite_Elevation_DTM_1m'] };

// Reads the plain kind of height file this server sends: one band of 32-bit numbers, not packed, in tiles
export function readHeights(b) {
  const le = b[0] === 0x49, u16 = p => le ? b.readUInt16LE(p) : b.readUInt16BE(p), u32 = p => le ? b.readUInt32LE(p) : b.readUInt32BE(p), f32 = p => le ? b.readFloatLE(p) : b.readFloatBE(p), at = u32(4), tags = {};
  for (let i = 0; i < u16(at); i++) { const p = at + 2 + i * 12, type = u16(p + 2), n = u32(p + 4), size = { 3: 2, 4: 4 }[type]; if (size) { const q = size * n > 4 ? u32(p + 8) : p + 8; tags[u16(p)] = Array.from({ length: n }, (_, k) => type === 3 ? u16(q + k * 2) : u32(q + k * 4)); } }
  const w = tags[256][0], h = tags[257][0], tw = tags[322]?.[0] || w, th = tags[323]?.[0] || tags[278]?.[0] || h, from = tags[324] || tags[273], across = Math.ceil(w / tw); if ((tags[259]?.[0] || 1) !== 1 || tags[258][0] !== 32) throw new Error('A height file of England has an unknown format.');
  const out = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = f32(from[(j / th | 0) * across + (i / tw | 0)] + ((j % th) * tw + i % tw) * 4); out[j * w + i] = v < -100 || v > 1500 ? NaN : v; } return { w, h, data: out };
}
// Answers height(x, y) in local metres, NaN where nothing was measured. fine: wanted metres per cell
export async function englishHeights(net, G, half, kind, fine = 1, sizeOnly = false) {
  const step = fine > 2 ? 2048 : 512, /* one block of the file, so nothing empty is sent */ c = Math.max(1, Math.round(fine)), corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const [lon, lat] = G.geo(a * half, b * half); return toBNG(lat, lon); }), lo = i => Math.floor((Math.min(...corners.map(p => p[i])) - 4) / step), hi = i => Math.floor((Math.max(...corners.map(p => p[i])) + 4) / step), [service, id] = SETS[kind], parts = new Map(), list = [];
  for (let n = lo(1); n <= hi(1); n++) for (let e = lo(0); e <= hi(0); e++) list.push([e * step, n * step]);
  if (sizeOnly) return list.length * 512 * 512 * 4; // one number per cell, not packed
  await net.each(list, fine > 2 ? 1 : 3, async ([e, n]) => { const b = await net.get(`england/${kind}${c}_${e}_${n}.tif`, `https://environment.data.gov.uk/spatialdata/${service}/wcs?service=WCS&version=2.0.1&request=GetCoverage&coverageId=${id}&format=image/tiff&subset=E(${e},${e + step})&subset=N(${n},${n + step})${c > 1 ? `&scaleFactor=${1 / c}` : ''}`, { good: b => b.length > 1000 && (b[0] === 0x49 || b[0] === 0x4d), wait: 60000, tries: 3 }); if (b) parts.set(`${e / step}/${n / step}`, readHeights(b)); });
  const height = (x, y) => { const [lon, lat] = G.geo(x, y), [E, N] = toBNG(lat, lon), a = Math.floor(E / step), b = Math.floor(N / step), t = parts.get(`${a}/${b}`); return t ? t.data[Math.min(t.h - 1, (1 - (N / step - b)) * t.h | 0) * t.w + Math.min(t.w - 1, (E / step - a) * t.w | 0)] : NaN; };
  return Object.assign(height, { sheets: parts.size });
}
