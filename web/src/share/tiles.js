// The pieces that land is stored in, in the same form that pipeline/tiler.mjs and pipeline/land.mjs write.
export const M = 256, K = M + 1, P = 512;
const through = async (b, s) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer());
export const deflate = (b, how = 'deflate') => through(b, new CompressionStream(how));
// most: more than this many bytes are refused, so that a small file cannot fill the memory
export async function inflate(b, how = 'deflate', most = 3e8) { const parts = []; let n = 0; const r = new Blob([b]).stream().pipeThrough(new DecompressionStream(how)).getReader(); for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > most) { r.cancel().catch(() => {}); throw new Error('This file is damaged: too much data'); } parts.push(value); } const o = new Uint8Array(n); n = 0; for (const p of parts) { o.set(p, n); n += p.length; } return o; }
export async function readGround(b, N) { const g = await inflate(b), raw = new Uint16Array(N * N); if (g.length !== N * N * 2) throw new Error('The heights are damaged'); for (let i = 0; i < raw.length; i++) raw[i] = (g[i] | g[raw.length + i] << 8) + (i % N ? raw[i - 1] : i ? raw[i - N] : 0); return raw; }
export function writeGround(raw, N) { const b = new Uint8Array(raw.length * 2); for (let i = 0; i < raw.length; i++) { const v = (raw[i] - (i % N ? raw[i - 1] : i ? raw[i - N] : 0)) & 65535; b[i] = v & 255; b[raw.length + i] = v >> 8; } return deflate(b); }
// One tile from its four parts: q = x + 2 y, with y going north. The distances are in cells, which are twice as wide here, so every step away from the middle value counts half.
export function joinInk(kids) {
  const T = new Uint8Array(K * K * 4); for (let q = 0; q < 4; q++) { const c = kids[q], ox = (q & 1) * M / 2, oy = (q >> 1) * M / 2; if (c) for (let j = 0; j <= M / 2; j++) for (let i = 0; i <= M / 2; i++) for (let e = 0; e < 4; e++) { const b = c[(j * 2 * K + i * 2) * 4 + e], v = b === 0 ? 0 : b === 255 ? 255 : 128 + (b - 128) / 2, t = ((j + oy) * K + i + ox) * 4 + e; if (v > T[t]) T[t] = v; } } return T;
}
// A picture (RGBA) from its four parts; the picture has north at the top
export function joinPicture(kids) { const d = new Uint8ClampedArray(P * P * 4).fill(255), W = P * 4; for (let q = 0; q < 4; q++) { const c = kids[q], ox = (q & 1) * P / 2, oy = (1 - (q >> 1)) * P / 2; for (let j = 0; j < P / 2; j++) for (let i = 0; i < P / 2; i++) for (let e = 0; e < 3; e++) { const s = j * 2 * W + i * 8 + e; d[(j + oy) * W + (i + ox) * 4 + e] = c ? (c[s] + c[s + 4] + c[s + W] + c[s + W + 4]) >> 2 : 110; } } return d; }
// How good pictures are in an exported file: the place itself, the town around it, the land to the horizon
export const GOOD = { 'aerial.jpg': .8, 'light.jpg': .8, 'far.jpg': .6, '': .8, 'town/': .7, 'land/': .6 };
// Pictures are read and written by other threads: several at a time, but never so many that they fill the memory
export function queue(most) { const on = new Set(); let bad = null; const add = async work => { while (on.size >= most) await Promise.race(on); if (bad) throw bad; const p = work().catch(e => { bad ||= e; }).finally(() => on.delete(p)); on.add(p); }; add.end = async () => { await Promise.all(on); if (bad) throw bad; }; return add; }
// Collects tiles and makes the coarser ones as soon as their four parts are there. Every tile has to be handed in once, undefined when there is nothing. write(l, x, y, data) gets each one that was made.
export class Pyramid {
  constructor(join, write) { this.join = join; this.write = write; this.open = new Map(); }
  async add(l, x, y, T) { if (!l) return; const X = x >> 1, Y = y >> 1, k = `${l}-${X}-${Y}`, e = this.open.get(k) || { n: 0, kids: [undefined, undefined, undefined, undefined] }; e.kids[(x & 1) + 2 * (y & 1)] = T; if (++e.n < 4) { this.open.set(k, e); return; } this.open.delete(k); const J = e.kids.some(Boolean) ? this.join(e.kids) : undefined; if (J) await this.write(l - 1, X, Y, J); await this.add(l - 1, X, Y, J); }
}
