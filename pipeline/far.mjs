// The 5 km around a place: heights every 5 m from the coarse levels of the scans, and from the world's height tiles where no scan reaches.
import { inside } from './region.mjs';
import { enough, fetchTile, survey } from './scan.mjs';
import { unpackEach } from './threads.mjs';

export const FAR = { W: 5000, C: 5, N: 1000 };
// Tiles to read. depth: the coarsest level whose points lie closer together than a cell of 5 m
export async function farTiles(net, G, scans, width = FAR.W) { const out = []; for (const s of scans) { let t = await survey(net, s.id, G.box(width / 2), 4), d = 4; while (t.spacing(d) * G.k > 4.9 && d < 12) d++; t = await survey(net, s.id, G.box(width / 2), d); out.push(...t.tiles.map(q => ({ ...q, scan: s }))); } return out; }

export async function buildFar({ net, G, tiles, units, world, surface = null, stop, step }) {
  const { W, C, N } = FAR, X0 = -W / 2, top = new Float32Array(N * N).fill(-1e9), sec = new Float32Array(N * N).fill(-1e9); let done = 0;
  const around = W / 2 / G.k + 1; await unpackEach(tiles, t => fetchTile(net, t), [G.cx - around, G.cy - around, G.cx + around, G.cy + around], t => { const unit = units.get(t.id) || 1; return (x, y, z, k) => { if (k === 7 || k === 18 || (k > 12 && k < 17)) return; const i = ((x - G.cx) * G.k - X0) / C | 0, j = ((y - G.cy) * G.k - X0) / C | 0; if ((x - G.cx) * G.k < X0 || (y - G.cy) * G.k < X0 || i >= N || j >= N) return; const h = z * unit, o = j * N + i; if (h > top[o]) { sec[o] = top[o]; top[o] = h; } else if (h > sec[o]) sec[o] = h; }; }, () => step(++done / tiles.length));
  if (surface) for (let o = 0; o < N * N; o++) { const v = surface(X0 + (o % N + .5) * C, X0 + ((o / N | 0) + .5) * C); if (!isNaN(v)) top[o] = v; }
  // A single point far above the next one is a bird or noise. Small gaps are filled from their neighbours, large ones from the world's heights.
  const a = new Float32Array(N * N); let holes = 0, high = -1e9, low = 1e9; for (let o = 0; o < N * N; o++) a[o] = top[o] < -1e8 ? NaN : sec[o] > -1e8 && top[o] - sec[o] > 25 ? sec[o] : top[o];
  for (let it = 0; it < 3; it++) { const b = a.slice(); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * N + i; if (!isNaN(a[o])) continue; let s = 0, m = 0; for (const [u, w] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + u, y = j + w; if (x < 0 || y < 0 || x >= N || y >= N) continue; const v = a[y * N + x]; if (!isNaN(v)) { s += v; m++; } } if (m) b[o] = s / m; } a.set(b); }
  for (let o = 0; o < N * N; o++) { if (isNaN(a[o])) { holes++; a[o] = Math.max(-50, world(X0 + (o % N + .5) * C, X0 + ((o / N | 0) + .5) * C)) || 0; } if (a[o] < low) low = a[o]; if (a[o] > high) high = a[o]; }
  const base = Math.floor(low), out = new Int16Array(N * N); for (let o = 0; o < N * N; o++) out[o] = Math.min(32000, Math.round((a[o] - base) * 10)); return { data: out, json: { x0: X0, y0: X0, w: W, c: C, n: N, base }, holes: holes / N / N, high };
}
// Where the map has buildings, one bit per cell. A laser scan this coarse cannot tell a wood from a block of flats, the map can.
export function builtMask(buildings) {
  const { W, C, N } = FAR, bits = new Uint8Array(N * N / 8), X0 = -W / 2, cell = v => Math.min(N - 1, Math.max(0, (v - X0) / C | 0));
  for (const b of buildings) { const xs = b.p.map(p => p[0]), ys = b.p.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); if (x1 < X0 || y1 < X0 || x0 > -X0 || y0 > -X0) continue; const small = (x1 - x0) * (y1 - y0) < 900;
    for (let j = cell(y0); j <= cell(y1); j++) for (let i = cell(x0); i <= cell(x1); i++) if (small || inside(X0 + (i + .5) * C, X0 + (j + .5) * C, b.p)) { const o = j * N + i; bits[o >> 3] |= 1 << (o & 7); } }
  return bits;
}
export { enough };
