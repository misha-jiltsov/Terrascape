// Reads parts of large pictures of numbers (cloud optimised GeoTIFF) over the network: only the header and the tiles that are needed. Small files in strips come whole.
import zlib from 'node:zlib';

const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 8: 2, 9: 4, 11: 4, 12: 8, 13: 4, 16: 8 }, HEAD = 65536;
// key: name in the cache. Answers null when the file does not exist. levels: from fine to coarse, each { w, h, tw, th, from, bytes, predictor, bits, float }
export async function openTiff(net, key, url, o = {}) {
  const part = (a, b) => net.get(`${key}/${a}_${b}`, url, { ...o, range: [a, b] }); let head = await part(0, HEAD); if (!head) return null;
  const little = head[0] === 0x49, big = head.readUInt16LE(2) === 43, u16 = p => little ? head.readUInt16LE(p) : head.readUInt16BE(p), u32 = p => little ? head.readUInt32LE(p) : head.readUInt32BE(p), u64 = p => Number(little ? head.readBigUInt64LE(p) : head.readBigUInt64BE(p)), need = async n => { if (head.length < n) head = await part(0, Math.ceil(n / HEAD) * HEAD); };
  const levels = []; let geo = null, at = big ? u64(8) : u32(4);
  while (at) {
    await need(at + 4096); const n = big ? u64(at) : u16(at), from = at + (big ? 8 : 2), each = big ? 20 : 12, tags = {};
    for (let i = 0; i < n; i++) { const p = from + i * each, type = u16(p + 2), count = big ? u64(p + 4) : u32(p + 4), size = (SIZE[type] || 1) * count, here = p + (big ? 12 : 8), q = size > (big ? 8 : 4) ? (big ? u64(here) : u32(here)) : here; await need(q + size); tags[u16(p)] = { type, count, at: q }; }
    const values = t => { const g = tags[t]; if (!g) return null; return Array.from({ length: g.count }, (_, i) => { const p = g.at + i * SIZE[g.type]; return g.type === 1 || g.type === 2 ? head[p] : g.type === 3 ? u16(p) : g.type === 4 || g.type === 13 ? u32(p) : g.type === 16 ? u64(p) : g.type === 12 ? head.readDoubleLE(p) : 0; }); }, one = (t, d) => values(t)?.[0] ?? d;
    if (tags[322] && !(one(254, 0) & 4)) levels.push({ w: one(256), h: one(257), tw: one(322), th: one(323), from: values(324), bytes: values(325), packing: one(259, 1), predictor: one(317, 1), bits: one(258, 8), float: one(339, 1) === 3, parts: one(277, 1) });
    // a file in strips of rows rather than in tiles: a strip is read as a tile as wide as the picture. Such files are small, so they come whole, in one piece
    else if (tags[273] && !(one(254, 0) & 4)) { const from = values(273), bytes = values(279); levels.push({ w: one(256), h: one(257), tw: one(256), th: one(278, one(257)), from, bytes, whole: Math.max(...from.map((f, i) => f + bytes[i])), packing: one(259, 1), predictor: one(317, 1), bits: one(258, 8), float: one(339, 1) === 3, parts: one(277, 1) }); }
    if (!geo && tags[33550]) { const s = values(33550), t = values(33922); geo = { x: t[3] - t[0] * s[0], y: t[4] + t[1] * s[1], dx: s[0], dy: s[1] }; const keys = values(34735) || []; for (let k = 4; k < keys.length; k += 4) if (keys[k] === 1025 && keys[k + 3] === 2) { geo.x -= s[0] / 2; geo.y += s[1] / 2; geo.point = true; } /* numbers stand for points, not for squares */ } const nodata = tags[42113]; if (nodata && geo) geo.nodata = parseFloat(head.toString('latin1', nodata.at, nodata.at + nodata.count));
    at = big ? u64(from + n * each) : u32(from + n * each);
  }
  if (!levels.length || !geo) throw new Error('A height or land cover file has an unknown format.'); const W = levels[0].w; for (const l of levels) { l.dx = geo.dx * W / l.w; l.dy = geo.dy * levels[0].h / l.h; } levels.sort((a, b) => b.w - a.w);
  return { levels, geo, url, part, tile: (l, i) => tile({ part }, l, i) };
}
// The older packing of such files (LZW): codes of 9 to 12 bits that stand for growing pieces of what came before
function lzw(b, size) {
  const out = Buffer.alloc(size), from = new Int32Array(4097), len = new Int32Array(4097); let at = 0, bit = 0, wide = 9, next = 258, old = -1;
  for (;;) {
    const i = bit >> 3; if (i >= b.length) break; const code = ((b[i] << 16 | (b[i + 1] || 0) << 8 | (b[i + 2] || 0)) >> 24 - wide - (bit & 7)) & (1 << wide) - 1; bit += wide; if (code === 257) break; if (code === 256) { wide = 9; next = 258; old = -1; continue; }
    const start = at; if (code < 256) out[at++] = code; else if (code < next) { for (let k = 0; k < len[code]; k++) out[at++] = out[from[code] + k]; } else { const s = from[4096], n = len[4096]; for (let k = 0; k < n; k++) out[at++] = out[s + k]; out[at++] = out[s]; }
    if (old >= 0 && next < 4096) { from[next] = from[4096]; len[next] = len[4096] + 1; next++; } from[4096] = start; len[4096] = at - start; old = code; if (next >= (1 << wide) - 1 && wide < 12) wide++; if (at >= size) break; // the last piece is kept in number 4096
  } return out;
}
async function tile({ part }, l, i) {
  if (!l.bytes[i]) return null; let b; if (l.whole) { const all = await part(0, l.whole); b = all && all.subarray(l.from[i], l.from[i] + l.bytes[i]); } else b = await part(l.from[i], l.from[i] + l.bytes[i]); if (!b) return null; if (![1, 5, 8, 32946].includes(l.packing)) throw new Error(`A data file is packed in a way this app cannot read (${l.packing}).`); const { tw } = l, th = Math.min(l.th, l.h - i * l.th * (l.whole ? 1 : 0) || l.th), raw = l.packing === 1 ? b : l.packing === 5 ? lzw(b, tw * th * l.bits / 8 * l.parts) : zlib.inflateSync(b);
  if (l.float && l.bits === 32) {
    const out = new Float32Array(tw * th); if (l.predictor === 3) { const row = tw * 4, o = Buffer.alloc(row); for (let j = 0; j < th; j++) { const r = raw.subarray(j * row, j * row + row); for (let k = 1; k < row; k++) r[k] = r[k] + r[k - 1] & 255; for (let k = 0; k < tw; k++) { o[k * 4 + 3] = r[k]; o[k * 4 + 2] = r[tw + k]; o[k * 4 + 1] = r[2 * tw + k]; o[k * 4] = r[3 * tw + k]; } for (let k = 0; k < tw; k++) out[j * tw + k] = o.readFloatLE(k * 4); } }
    else if (l.predictor === 1) for (let k = 0; k < out.length; k++) out[k] = raw.readFloatLE(k * 4); else { const v = new Int32Array(tw); for (let j = 0; j < th; j++) { let a = 0; for (let k = 0; k < tw; k++) { a = a + raw.readInt32LE((j * tw + k) * 4) | 0; v[k] = a; } out.set(new Float32Array(v.buffer), j * tw); } } return out;
  }
  if (l.bits === 8 && l.parts === 1) { if (l.predictor === 2) for (let j = 0; j < th; j++) for (let k = 1; k < tw; k++) raw[j * tw + k] = raw[j * tw + k] + raw[j * tw + k - 1] & 255; return raw; } throw new Error('A data file holds an unknown kind of numbers.');
}
// Loads every tile that touches a box [x0, y0, x1, y1] (in the units of the file) and answers value(i, j) by pixel of that level, NaN outside or where nothing was measured.
// sizeOnly: answers the number of bytes instead, without loading anything
export async function windowOf(net, t, level, box, at = 6, sizeOnly = false) {
  const l = t.levels[level], { x, y, nodata } = t.geo, i0 = Math.max(0, Math.floor((box[0] - x) / l.dx) - 3), i1 = Math.min(l.w - 1, Math.floor((box[2] - x) / l.dx) + 3), j0 = Math.max(0, Math.floor((y - box[3]) / l.dy) - 3), j1 = Math.min(l.h - 1, Math.floor((y - box[1]) / l.dy) + 3), across = Math.ceil(l.w / l.tw), list = [], got = new Map(); for (let b = j0 / l.th | 0; b <= j1 / l.th; b++) for (let a = i0 / l.tw | 0; a <= i1 / l.tw; a++) list.push(b * across + a);
  if (i1 < i0 || j1 < j0) return null; if (sizeOnly) return list.reduce((s, k) => s + (l.bytes[k] || 0), 0); await net.each(list, at, async k => { got.set(k, await t.tile(l, k)); });
  return { l, x, y, value: (i, j) => { if (i < 0 || j < 0 || i >= l.w || j >= l.h) return NaN; const d = got.get((j / l.th | 0) * across + (i / l.tw | 0)); if (!d) return NaN; const v = d[(j % l.th) * l.tw + i % l.tw]; return v === nodata || (l.float && (v < -12000 || v > 1e5)) ? NaN : v; } };
}
