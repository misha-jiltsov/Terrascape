// The work behind a tile of land, without anything that needs a screen, so that it runs in a background worker.
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const T = 64, W = T + 1; // quads along a tile, and points

// The outer points, in order around the tile. A skirt hangs from them to hide gaps beside coarser neighbours.
export const EDGE = (() => { const e = []; for (let i = 0; i <= T; i++) e.push(i); for (let j = 1; j <= T; j++) e.push(j * W + T); for (let i = T - 1; i >= 0; i--) e.push(T * W + i); for (let j = T - 1; j >= 0; j--) e.push(j * W); return e; })();

// L: { raw: heights as whole numbers, unit, lift, N, C, HALF, level }. Answers points, normals, the range of heights,
// and err: how far, in metres, this tile strays at worst from the finest heights that exist.
export function shape(L, l, x, y) {
  const { raw, brook, unit, lift, N, C, HALF, level } = L, s = 2 ** (level - l), i0 = x * T * s, j0 = y * T * s, P = new Float32Array((W * W + EDGE.length) * 3), Q = new Int8Array(P.length / 3 * 4), at = (i, j) => raw[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)] * unit + lift; let lo = 1e9, hi = -1e9, err = 0;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const a = i0 + i * s, b = j0 + j * s, o = j * W + i, h = at(a, b), dx = (at(a - s, b) - at(a + s, b)) / (2 * s * C), dy = (at(a, b - s) - at(a, b + s)) / (2 * s * C), m = 127 / Math.hypot(dx, dy, 1); P[o * 3] = a * C - HALF; P[o * 3 + 1] = h; P[o * 3 + 2] = HALF - b * C; Q[o * 4] = dx * m; Q[o * 4 + 1] = m; Q[o * 4 + 2] = -dy * m; if (brook) Q[o * 4 + 3] = [0, 127, -127][brook[clamp(b, 0, N - 1) * N + clamp(a, 0, N - 1)]]; /* the fourth number says: water of a brook, or one that runs in a pipe here */ if (h < lo) lo = h; if (h > hi) hi = h; }
  EDGE.forEach((o, i) => { const k = W * W + i; for (let e = 0; e < 3; e++) P[k * 3 + e] = P[o * 3 + e] - (e === 1 ? s * C * 1.5 + 2 : 0); for (let e = 0; e < 4; e++) Q[k * 4 + e] = Q[o * 4 + e]; });
  if (s > 1) { // the points between, four by four at most in every quad: the 98th percentile would hide peaks, so the mean of the worst per quad is mixed with the worst of all
    const q = Math.max(1, s >> 2); let sum = 0, worst = 0; for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const a = P[(j * W + i) * 3 + 1], b = P[(j * W + i + 1) * 3 + 1], c = P[((j + 1) * W + i) * 3 + 1], d = P[((j + 1) * W + i + 1) * 3 + 1]; let m = 0; for (let v = 0; v < s; v += q) for (let u = 0; u < s; u += q) { const p = u / s, r = v / s, h = p >= r ? a + (b - a) * p + (d - b) * r : a + (d - c) * p + (c - a) * r, z = raw[Math.min(N - 1, j0 + j * s + v) * N + Math.min(N - 1, i0 + i * s + u)] * unit + lift, e = Math.abs(z - h); if (e > m) m = e; if (z > hi) hi = z; } sum += m; if (m > worst) worst = m; } err = .5 * worst + .5 * sum / (T * T);
  }
  // How far the shape strays, in metres, when only every second or fourth point is used, and how much the light on the ground would change (the mean turn of its direction, of 127)
  const thin = [2, 4].map(q => {
    let worst = 0, sum = 0, turn = 0; for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const i1 = Math.min(T - q, i - i % q), j1 = Math.min(T - q, j - j % q), u = (i - i1) / q, v = (j - j1) / q, a = j1 * W + i1, b = a + q, c = a + q * W, d = c + q, o = j * W + i, mix = (A, n, k) => (A[a * n + k] * (1 - u) + A[b * n + k] * u) * (1 - v) + (A[c * n + k] * (1 - u) + A[d * n + k] * u) * v;
      const e = Math.abs(P[o * 3 + 1] - mix(P, 3, 1)); sum += e; if (e > worst) worst = e; turn += Math.abs(Q[o * 4] - mix(Q, 4, 0)) + Math.abs(Q[o * 4 + 2] - mix(Q, 4, 2));
    } return [.5 * worst + .5 * sum / (W * W), turn / (W * W)];
  });
  return { P, Q, lo, hi, err, thin };
}

// Which land lies in the shadow of other land: for every point, does a line towards the sun hit a mountain? around: the coarse land beyond, whose mountains count too
export function sunlight(L, around, dir) {
  const n = L.N - 1, N = L.N, HALF = L.HALF, K = Math.min(512, n), step = 2 * HALF / K, bytes = new Uint8Array(K * K), h0 = (M, i, j) => M.raw[j * M.N + i] * M.unit + M.lift;
  if (!L.coarse) { const H = L.coarse = new Float32Array(K * K); let top = -1e9; for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) { const h = H[j * K + i] = h0(L, Math.round((i + .5) * n / K), Math.round((j + .5) * n / K)); if (h > top) top = h; } if (around) { let m = 0; for (let i = 0; i < around.raw.length; i += 3) if (around.raw[i] > m) m = around.raw[i]; top = Math.max(top, m * around.unit + around.lift); } L.top = top; }
  const H = L.coarse, top = L.top, flat = Math.hypot(dir.x, dir.z), rise = dir.y / Math.max(flat, 1e-4) * step; if (dir.y <= 0 || rise > 12 * step) return bytes.fill(255);
  const big = Math.max(Math.abs(dir.x), Math.abs(dir.z), 1e-6), ux = dir.x / big, uy = -dir.z / big, up = rise * Math.hypot(ux, uy);
  for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) {
    let x = i, y = j, z = H[j * K + i] + .5, clear = 1;
    for (let s = 1; s < K * 2; s++) {
      x += ux; y += uy; z += up; if (z > top) break; let h;
      if (x < 0 || y < 0 || x > K - 1 || y > K - 1) { if (!around || s * step > 9000) break; const X = (x + .5) * step - HALF, Y = (y + .5) * step - HALF; if (Math.max(Math.abs(X), Math.abs(Y)) > around.HALF) break; h = h0(around, Math.round((X + around.HALF) / around.C), Math.round((Y + around.HALF) / around.C)); }
      else { const a = x | 0, b = y | 0, f = x - a, o = b * K + a; h = H[o] * (1 - f) + H[Math.min(o + 1, K * K - 1)] * f; }
      const c = (z - h) / (s * step * .02 + 2) + .5; if (c < clear) { clear = c; if (clear <= 0) break; }
    }
    bytes[j * K + i] = clamp(clear) * 255;
  }
  return bytes;
}
