// Cuts land into tiles: the drawing of water, roads, paths and railways, and the picture from above. Runs on several threads at once, see threads.mjs.
import zlib from 'node:zlib';
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import jpeg from 'jpeg-js';
import { reader } from './mosaic.mjs';

export const M = 256, P = 512, REACH = 12, K = M + 1; // per tile: cells of the drawing, pixels of the picture. REACH: metres up to which the distance to an edge is kept
export const pack = b => zlib.deflateSync(b, { level: 6 });
// The stretches of a horizontal line that lie inside an area with holes
export function spans({ rings }, y) { const xs = []; for (const { p } of rings) for (let i = 0, k = p.length - 1; i < p.length; k = i++) if ((p[i][1] > y) !== (p[k][1] > y)) xs.push((p[k][0] - p[i][0]) * (y - p[i][1]) / (p[k][1] - p[i][1]) + p[i][0]); return xs.sort((a, b) => a - b); }

// Draws one tile. For water, roads, paths and railways it holds the distance to their edge in metres (inside is positive), which keeps edges sharp at any size.
export function draw({ a, l }, x0, y0, c) {
  if (!a.length && !l.length) return null; const D = new Float32Array(K * K * 4).fill(-REACH); let any = false;
  const band = (p, q, w, put) => {
    const r = w + REACH, u = q[0] - p[0], v = q[1] - p[1], L = u * u + v * v || 1, i0 = Math.max(0, Math.ceil((Math.min(p[0], q[0]) - r - x0) / c)), i1 = Math.min(M, Math.floor((Math.max(p[0], q[0]) + r - x0) / c)), j0 = Math.max(0, Math.ceil((Math.min(p[1], q[1]) - r - y0) / c)), j1 = Math.min(M, Math.floor((Math.max(p[1], q[1]) + r - y0) / c));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = x0 + i * c - p[0], y = y0 + j * c - p[1], t = Math.max(0, Math.min(1, (x * u + y * v) / L)), d = Math.hypot(x - t * u, y - t * v); if (d < r) put(j * K + i, d); }
  };
  for (const o of a) {
    if (o.dry) continue; const near = new Float32Array(K * K).fill(REACH), mask = new Uint8Array(K * K); let hit = false;
    for (let j = 0; j < K; j++) { const y = y0 + j * c + 1e-4; if (y < o.box[1] || y > o.box[3]) continue; const xs = spans(o, y); for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(0, Math.ceil((xs[q] - x0) / c)); i <= Math.min(M, Math.floor((xs[q + 1] - x0) / c)); i++) { mask[j * K + i] = 1; hit = true; } }
    for (const { p, cut } of o.rings) for (let i = 0; i < p.length; i++) if (!cut[i]) band(p[i], p[(i + 1) % p.length], 0, (q, d) => { if (d < near[q]) near[q] = d; hit = true; });
    if (hit) { any = true; for (let q = 0; q < K * K; q++) { const d = mask[q] ? near[q] : -near[q]; if (d > D[q * 4]) D[q * 4] = d; } }
  }
  for (const o of l) for (let i = 1; i < o.p.length; i++) band(o.p[i - 1], o.p[i], o.w, (q, d) => { any = true; if (o.w - d > D[q * 4 + o.ink]) D[q * 4 + o.ink] = o.w - d; });
  return any ? D : null;
}


// One tile and everything below it, from the finest up: each coarser one is made from its four parts. o: see cutTiles. cells: what is drawn in each of the finest tiles.
// given: parts that were made elsewhere already. Answers the drawing and the picture, which the next coarser tile needs.
export async function branch(o, l, x, y, out, tick, given) {
  const { level, picLevel, half, hole, cells, at } = o, size = 2 * half / 2 ** l, x0 = x * size - half, y0 = y * size - half, name = `${l}-${x}-${y}`; if (given?.has(name)) return given.get(name);
  const kids = [], covered = hole && x0 >= -hole && y0 >= -hole && x0 + size <= hole && y0 + size <= hole; let D = null, img = null;
  if (l < level) for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) kids.push(await branch(o, l + 1, x * 2 + a, y * 2 + b, out, tick, given));
  if (l === level) { const c = cells.get(y * 2 ** level + x); D = covered || !c ? null : draw(c, x0, y0, size / M); await tick(); }
  else if (kids.some(k => k.D)) { D = new Float32Array(K * K * 4).fill(-REACH); for (let q = 0; q < 4; q++) { const c = kids[q].D, ox = (q & 1) * M / 2, oy = (q >> 1) * M / 2; if (c) for (let j = 0; j <= M / 2; j++) for (let i = 0; i <= M / 2; i++) for (let e = 0; e < 4; e++) { const t = ((j + oy) * K + i + ox) * 4 + e; D[t] = Math.max(D[t], c[(j * 2 * K + i * 2) * 4 + e]); } } }
  if (l === picLevel) { img = new Uint8Array(P * P * 3); for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) img.set(at(x0 + (i + .5) / P * size, y0 + size - (j + .5) / P * size), (j * P + i) * 3); }
  else if (l < picLevel) { img = new Uint8Array(P * P * 3); for (let q = 0; q < 4; q++) { const c = kids[q].img, ox = (q & 1) * P / 2, oy = (1 - (q >> 1)) * P / 2; for (let j = 0; j < P / 2; j++) for (let i = 0; i < P / 2; i++) for (let e = 0; e < 3; e++) { const s = (j * 2 * P + i * 2) * 3 + e; img[((j + oy) * P + i + ox) * 3 + e] = (c[s] + c[s + 3] + c[s + P * 3] + c[s + P * 3 + 3]) >> 2; } } }
  if (covered) return { D, img }; // another scene fills this square
  if (D) { const per = size / M, b = new Uint8Array(D.length); for (let i = 0; i < b.length; i++) b[i] = Math.max(0, Math.min(255, Math.round(128 + D[i] / per * 32))); await out(name, '.bin', pack(b)); }
  if (img) { const rgba = Buffer.alloc(P * P * 4, 255); for (let i = 0; i < P * P; i++) { rgba[i * 4] = img[i * 3]; rgba[i * 4 + 1] = img[i * 3 + 1]; rgba[i * 4 + 2] = img[i * 3 + 2]; } await out(name, '.jpg', jpeg.encode({ data: rgba, width: P, height: P }, 88).data); }
  await out(name, '', null); return { D, img }; // also says that this tile exists when it has nothing of its own
}

if (!isMainThread && workerData?.cut) {
  const o = { ...workerData.cut, at: reader(workerData.cut.picture) };
  parentPort.on('message', async ({ l, x, y, cells }) => { try { const r = await branch({ ...o, cells }, l, x, y, async (name, kind, data) => { if (!data) return parentPort.postMessage({ name, kind }); const d = Uint8Array.from(data); parentPort.postMessage({ name, kind, data: d }, [d.buffer]); }, async () => parentPort.postMessage({ tick: 1 })); parentPort.postMessage({ done: r }, [r.D?.buffer, r.img?.buffer].filter(Boolean)); } catch (e) { parentPort.postMessage({ error: e.message }); } });
}
