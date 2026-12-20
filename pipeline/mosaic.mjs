// Pictures of a large region: map tiles are kept as they came and read pixel by pixel, so nothing larger than the source is ever held.
import { decodeJpeg, readPng, TILED } from './pictures.mjs';
import { DEG, R, tileX, tileY, tilesOver } from './region.mjs';

// The finest zoom of a source that is useful: not finer than its own pixels, and not more than `most` pixels along a side
export const zoomFor = (G, half, source, most = TILED[source].at === 6 ? 3072 : 6144) => { const t = TILED[source]; let z = t.z; while (z > 8 && 2 * half / pixelAt(G, z) > most) z--; return z; };
export const pixelAt = (G, z) => 2 * Math.PI * R / 2 ** z / 256 * G.k;
export async function mosaic(net, G, half, source, z = zoomFor(G, half, source), step = () => {}) {
  const { folder, url, at: many = 12 } = TILED[source], tiles = new Map(), list = tilesOver(G, half, z); let done = 0;
  await net.each(list, many, async ([x, y]) => {
    const b = await net.get(`${folder}/${z}_${x}_${y}.jpg`, url(z, x, y), { good: b => (b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x89 && b[1] === 0x50) }); step(++done / list.length); if (!b || b.length < 300) return; /* an empty square */ const p = b[0] === 0xff ? decodeJpeg(b) : readPng(b), w = p.width || p.w, n = p.n || 4, o = new Uint8Array(new SharedArrayBuffer(w * w * 3)); for (let i = 0; i < w * w; i++) { o[i * 3] = p.data[i * n]; o[i * 3 + 1] = p.data[i * n + 1]; o[i * 3 + 2] = p.data[i * n + 2]; } tiles.set(x * 4194304 + y, { o, w });
  });
  if (!tiles.size) throw new Error('No picture exists here.'); const S = 2 ** z, parts = { tiles, S, ox: G.cx / (2 * Math.PI * R) + .5, oy: .5 - G.cy / (2 * Math.PI * R), f: S / (2 * Math.PI * R) / G.k };
  return { at: reader(parts), parts, z, pixel: pixelAt(G, z), tiles: tiles.size, missing: list.length - tiles.size };
}
// Reads colours from these tiles. Works on any thread, because the pixels lie in shared memory.
export function reader({ tiles, S, ox, oy, f }) {
  const texel = new Float32Array(3);
  const one = (u, v, k) => { const tx = Math.floor(u / 256), ty = Math.floor(v / 256), t = tiles.get(tx * 4194304 + ty); if (!t) { texel[0] += 100 * k; texel[1] += 108 * k; texel[2] += 104 * k; return; } const s = t.w / 256, q = (((v - ty * 256) * s | 0) * t.w + ((u - tx * 256) * s | 0)) * 3; texel[0] += t.o[q] * k; texel[1] += t.o[q + 1] * k; texel[2] += t.o[q + 2] * k; };
  // Colour at a point in local metres, blended between the four nearest pixels. Answers the same array every time.
  const at = (x, y) => { const u = (ox * S + x * f) * 256 - .5, v = (oy * S - y * f) * 256 - .5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; texel[0] = texel[1] = texel[2] = 0; one(i, j, (1 - a) * (1 - b)); one(i + 1, j, a * (1 - b)); one(i, j + 1, (1 - a) * b); one(i + 1, j + 1, a * b); return texel; };
  return at;
}
export { DEG, tileX, tileY };
