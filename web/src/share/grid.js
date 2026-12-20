// Grids of whole numbers: heights, kinds of land, and the drawing of water and roads. Each value is guessed from its neighbours that are known already, and only the difference is written.
import { Bits, NUM, tree, whole } from './bits.js';

const size = v => { v = v < 0 ? -v : v; return v === 0 ? 0 : v < 2 ? 1 : v < 3 ? 2 : v < 5 ? 3 : v < 9 ? 4 : v < 17 ? 5 : v < 33 ? 6 : v < 65 ? 7 : v < 129 ? 8 : v < 513 ? 9 : 10; };
// Heights. a: Int32Array of w × h, filled in when reading. Three guesses, and the one that did best nearby counts most.
export function heights(c, a, w, h, know = {}) {
  const m = know.m ||= Bits(11 * 11 * NUM), E = [new Int32Array(w + 2), new Int32Array(w + 2), new Int32Array(w + 2)]; let last = new Int32Array(w + 2);
  for (let y = 0; y < h; y++) {
    let e0 = 0, e1 = 0, e2 = 0, left = 0; const now = new Int32Array(w + 2);
    for (let x = 0; x < w; x++) {
      const o = y * w + x, W = x ? a[o - 1] : y ? a[o - w] : 0, N = y ? a[o - w] : W, Q = x && y ? a[o - w - 1] : N, R = y && x < w - 1 ? a[o - w + 1] : N, NN = y > 1 ? a[o - 2 * w] : N, WW = x > 1 ? a[o - 2] : W;
      const g0 = W + N - Q, g1 = y && x ? Q >= Math.max(W, N) ? Math.min(W, N) : Q <= Math.min(W, N) ? Math.max(W, N) : g0 : W, g2 = (2 * W - WW + 2 * N - NN + R - Q + W + N) >> 2;
      const s0 = e0 + E[0][x + 1] * 2 + E[0][x + 2] + E[0][x], s1 = e1 + E[1][x + 1] * 2 + E[1][x + 2] + E[1][x], s2 = e2 + E[2][x + 1] * 2 + E[2][x + 2] + E[2][x], k0 = 1 / ((s0 + 1) * (s0 + 1)), k1 = 1 / ((s1 + 1) * (s1 + 1)), k2 = 1 / ((s2 + 1) * (s2 + 1)), g = Math.round((g0 * k0 + g1 * k1 + g2 * k2) / (k0 + k1 + k2));
      const near = size((left + last[x + 1] * 2 + last[x + 2]) >> 1), act = size((Math.abs(W - Q) + Math.abs(N - Q) + Math.abs(R - N)) >> 1), r = whole(c, m, (near * 11 + act) * NUM, a[o] - g), v = a[o] = g + r;
      left = Math.min(1e6, Math.abs(r)); now[x + 1] = left; e0 = E[0][x + 1] = Math.min(1e6, Math.abs(v - g0)); e1 = E[1][x + 1] = Math.min(1e6, Math.abs(v - g1)); e2 = E[2][x + 1] = Math.min(1e6, Math.abs(v - g2));
    } last = now;
  } return a;
}
// Kinds (0 to 255) that form patches.
export function kinds(c, a, w, h, know = {}) {
  const m = know.m ||= Bits(64), t = know.t ||= Bits(256 * 256);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = y * w + x, W = x ? a[o - 1] : y ? a[o - w] : 0, N = y ? a[o - w] : W, Q = x && y ? a[o - w - 1] : N, R = y && x < w - 1 ? a[o - w + 1] : N, NN = y > 1 ? a[o - 2 * w] : N, WW = x > 1 ? a[o - 2] : W, k = (W === N) | (N === Q) << 1 | (N === R) << 2 | (W === WW) << 3 | (N === NN) << 4;
    if (c.bit(m, k, a[o] === W ? 1 : 0)) a[o] = W; else if (W !== N && c.bit(m, 32 + k, a[o] === N ? 1 : 0)) a[o] = N; else a[o] = tree(c, t, W * 256, 8, a[o]);
  } return a;
}
// One tile of the drawing: K × K values of 4 channels, each the distance to an edge (128 is the edge, 32 is one cell, more is inside). Where the first column and row repeat those of the neighbours, l and u are whole tiles.
// Only what lies within a good cell of an edge is written, to `step` / 32 of a cell. Everything else is far inside or far outside, and its distance follows from the edges. least: the value that means nothing is near
export const NEAR = 40;
export function inkTile(c, t, K, l, u, know, step, least) {
  const m = know.m ||= Bits(4 * 8 * 8 * NUM), s = know.s ||= Bits(4 * 81 * 3 * 2), f = know.f ||= Bits(4 * 12), B = 16, reading = !!c.next, W = new Uint8Array(K * K), V = new Int16Array(K * K); // W: 0 far outside, 1 far inside, 2 near an edge
  const kind = v => v - 128 < -NEAR ? 0 : v - 128 > NEAR ? 1 : 2, whole8 = v => Math.round((v - 128) / step), n = Math.ceil((K - 1) / B);
  for (let e = 0; e < 4; e++) {
    W.fill(0); V.fill(0); const set = (o, v) => { const w = W[o] = kind(v); V[o] = w === 2 ? whole8(v) : w ? 99 : -99; };
    if (!reading) for (let o = 0, q = e; o < K * K; o++, q += 4) { const v = t[q] - 128; if (v < -NEAR) V[o] = -99; else if (v > NEAR) { W[o] = 1; V[o] = 99; } else { W[o] = 2; V[o] = Math.round(v / step); } } else { if (l) for (let j = 0; j < K; j++) set(j * K, l[(j * K + K - 1) * 4 + e]); if (u) for (let i = 0; i < K; i++) set(i, u[((K - 1) * K + i) * 4 + e]); }
    const i1 = l ? 1 : 0, j1 = u ? 1 : 0, flat = new Uint8Array(n + 1), busy = new Uint8Array(n * n); let any = l || u ? 1 : 0; if (reading && any) { any = 0; for (let j = 0; j < K && !any; j++) any = W[j * K] | W[j]; }
    for (let b = 0; b < n; b++) { let was = 0; for (let a = 0; a < n; a++) { // blocks without an edge are common
      const x0 = a ? a * B + 1 : i1, x1 = Math.min(K, a * B + B + 1), y0 = b ? b * B + 1 : j1, y1 = Math.min(K, b * B + B + 1), g = x0 ? W[y0 * K + x0 - 1] : y0 ? W[(y0 - 1) * K + x0] : 0; let same = g < 2 ? 1 : 0; if (!reading) for (let y = y0; y < y1 && same; y++) for (let x = x0; x < x1; x++) if (W[y * K + x] !== g) { same = 0; break; }
      same = c.bit(f, e * 12 + was + flat[a] * 2 + g * 4, same); was = flat[a] = same; if (same) { if (reading && g) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { W[y * K + x] = g; V[y * K + x] = 99; } any |= g; continue; } any = 1; busy[b * n + a] = 1;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const o = y * K + x, w = x ? W[o - 1] : y ? W[o - K] : 0, q = y ? W[o - K] : w, d = x && y ? W[o - K - 1] : q, r = y && x < K - 1 && (y === y0 || x < x1 - 1) ? W[o - K + 1] : q, k = (e * 81 + w * 27 + q * 9 + d * 3 + r) * 3, vw = x ? V[o - 1] : 0, vn = y ? V[o - K] : 0;
        // an edge that is about to leave the near strip says so by its value
        const lean = w === 2 && q === 2 ? (Math.abs(vw + vn) * step > NEAR ? 1 : 0) : 0; const now = W[o]; if (c.bit(s, (k + lean) * 2, now === 2 ? 1 : 0)) W[o] = 2; else { W[o] = c.bit(s, k * 2 + 1, now === 1 ? 1 : 0); V[o] = W[o] ? 99 : -99; continue; }
        const nn = y > 1 ? W[o - 2 * K] === 2 : false, ww = x > 1 ? W[o - 2] === 2 : false, N = q === 2 && y > 0, L = w === 2 && x > 0, D = d === 2 && x > 0 && y > 0; let p = 0, sure = 0;
        if (N && L && D) { p = vw + vn - V[o - K - 1]; sure = 1; if (nn && V[o - 2 * K] !== undefined) { p = (p * 2 + 2 * vn - V[o - 2 * K]) / 3; sure = 2; } if (ww) { p = sure === 2 ? (p * 3 + 2 * vw - V[o - 2]) / 4 : (p * 2 + 2 * vw - V[o - 2]) / 3; sure++; } }
        else if (N && nn) { p = 2 * vn - V[o - 2 * K]; sure = 4; } else if (L && ww) { p = 2 * vw - V[o - 2]; sure = 4; } else if (N && L) { p = (vn + vw) / 2; sure = 5; } else if (N) { p = vn; sure = 5; } else if (L) { p = vw; sure = 5; } else { p = w === 1 || q === 1 ? NEAR / step : -NEAR / step; sure = 6; }
        const top = Math.round(NEAR / step); p = Math.max(-top, Math.min(top, Math.round(p))); const act = N && L ? Math.min(7, size(vn - vw)) : 7; V[o] = p + whole(c, m, ((e * 8 + sure) * 8 + act) * NUM, V[o] - p);
      }
    } }
    if (reading) { if (any) spread(W, V, K, step, busy, n); for (let o = 0, q = e; o < K * K; o++, q += 4) { const v = any ? 128 + V[o] : 0; t[q] = v < least ? least : v > 255 ? 255 : v; } }
  } return t;
}
// Works out how far everything else is from the edges, in two passes. In: V in steps near an edge. Out: V in 32nds of a cell
function spread(W, V, K, step, busy, n) {
  const A = 32, D = 45, Q = 72, X = K + 4, Z = new Int16Array(X * X), B = 16; // Z: the same with two cells of nothing around it
  for (let y = 0, o = 0; y < K; y++) for (let x = 0, z = (y + 2) * X + 2; x < K; x++, o++, z++) Z[z] = W[o] === 2 ? Math.round(V[o] * step) : W[o] ? 999 : -999;
  for (let z = 0; z < X; z++) { Z[z] = Z[2 * X + z]; Z[X + z] = Z[2 * X + z]; Z[(X - 1) * X + z] = Z[(X - 2) * X + z] = Z[(X - 3) * X + z]; } for (let y = 0; y < X; y++) { const z = y * X; Z[z] = Z[z + 1] = Z[z + 2]; Z[z + X - 1] = Z[z + X - 2] = Z[z + X - 3]; }
  // a value reaches 4 cells, so only blocks with an edge and those beside them have anything to work out. Edges that only the first row or column have count for the blocks along it
  const todo = new Uint8Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let hit = busy[j * n + i]; if (!hit && !i) for (let y = j * B; y <= j * B + B; y++) hit |= W[y * K] === 2; if (!hit && !j) for (let x = i * B; x <= i * B + B; x++) hit |= W[x] === 2; if (hit) for (let b = Math.max(0, j - 1); b <= Math.min(n - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(n - 1, i + 1); a++) todo[b * n + a] = 1; }
  for (const w of [1, -1]) for (let y = w > 0 ? 0 : K - 1; y >= 0 && y < K; y += w) { const row = Math.min(n - 1, y / B | 0) * n; for (let x = w > 0 ? 0 : K - 1; x >= 0 && x < K; x += w) {
    if (!todo[row + Math.min(n - 1, x / B | 0)]) { x = w > 0 ? (x / B | 0) * B + B - 1 : Math.min(n - 1, x / B | 0) * B; continue; } const o = y * K + x, k = W[o]; if (k === 2) continue; const z = (y + 2) * X + x + 2, a = Z[z - w], b = Z[z - w * X], c = Z[z - w * (X + 1)], d = Z[z - w * (X - 1)], e = Z[z - w * (X + 2)], f = Z[z - w * (X - 2)], g = Z[z - w * (2 * X + 1)], h = Z[z - w * (2 * X - 1)]; let v = Z[z], q;
    if (k) { if ((q = a + A) < v) v = q; if ((q = b + A) < v) v = q; if ((q = c + D) < v) v = q; if ((q = d + D) < v) v = q; if ((q = e + Q) < v) v = q; if ((q = f + Q) < v) v = q; if ((q = g + Q) < v) v = q; if ((q = h + Q) < v) v = q; }
    else { if ((q = a - A) > v) v = q; if ((q = b - A) > v) v = q; if ((q = c - D) > v) v = q; if ((q = d - D) > v) v = q; if ((q = e - Q) > v) v = q; if ((q = f - Q) > v) v = q; if ((q = g - Q) > v) v = q; if ((q = h - Q) > v) v = q; } Z[z] = v;
  } }
  for (let y = 0, o = 0; y < K; y++) for (let x = 0, z = (y + 2) * X + 2; x < K; x++, o++, z++) { let v = Z[z]; if (W[o] === 1) { if (v <= NEAR) v = NEAR + 1; } else if (W[o] === 0 && v >= -NEAR) v = -NEAR - 1; V[o] = v; } // far stays far: NEAR is the border on both sides
}
