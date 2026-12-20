// Makes pictures small enough to stay compressed inside the graphics chip (BC1, also called DXT1): half a byte per pixel instead of four.
// Every block of 4 × 4 pixels keeps two colours and, for each pixel, which of four steps between them is nearest. Every Windows graphics chip reads this directly.

// rgba: pixels, w and h: size. Answers the bytes of one picture.
export function encode(rgba, w, h) {
  const W = Math.max(1, (w + 3) >> 2), H = Math.max(1, (h + 3) >> 2), out = new Uint16Array(W * H * 4), R = new Int32Array(16), G = new Int32Array(16), B = new Int32Array(16); let o = 0;
  for (let by = 0; by < H; by++) for (let bx = 0; bx < W; bx++) {
    let r0 = 255, g0 = 255, b0 = 255, r1 = 0, g1 = 0, b1 = 0, mr = 0, mg = 0, mb = 0;
    for (let k = 0; k < 16; k++) { const x = Math.min(w - 1, bx * 4 + (k & 3)), y = Math.min(h - 1, by * 4 + (k >> 2)), i = (y * w + x) * 4, r = rgba[i], g = rgba[i + 1], b = rgba[i + 2]; R[k] = r; G[k] = g; B[k] = b; mr += r; mg += g; mb += b; if (r < r0) r0 = r; if (r > r1) r1 = r; if (g < g0) g0 = g; if (g > g1) g1 = g; if (b < b0) b0 = b; if (b > b1) b1 = b; }
    // the line through the colours: green leads, red and blue go with it or against it
    let rg = 0, bg = 0; for (let k = 0; k < 16; k++) { const g = G[k] * 16 - mg; rg += (R[k] * 16 - mr) * g; bg += (B[k] * 16 - mb) * g; } if (rg < 0) { const t = r0; r0 = r1; r1 = t; } if (bg < 0) { const t = b0; b0 = b1; b1 = t; }
    // a little inside the extremes, which lie on single pixels
    const dr0 = (r1 - r0) / 16, dg0 = (g1 - g0) / 16, db0 = (b1 - b0) / 16, pack = (r, g, b) => Math.round(r * 31 / 255) << 11 | Math.round(g * 63 / 255) << 5 | Math.round(b * 31 / 255); let a = pack(r1 - dr0, g1 - dg0, b1 - db0), c = pack(r0 + dr0, g0 + dg0, b0 + db0), bits = 0;
    if (a !== c) {
      if (a < c) { const t = a; a = c; c = t; } const ar = (a >> 11) * 255 / 31, ag = (a >> 5 & 63) * 255 / 63, ab = (a & 31) * 255 / 31, dr = (c >> 11) * 255 / 31 - ar, dg = (c >> 5 & 63) * 255 / 63 - ag, db = (c & 31) * 255 / 31 - ab, s = 3 / (dr * dr + dg * dg + db * db);
      for (let k = 15; k >= 0; k--) { const t = ((R[k] - ar) * dr + (G[k] - ag) * dg + (B[k] - ab) * db) * s; bits = bits << 2 | (t < .5 ? 0 : t < 1.5 ? 2 : t < 2.5 ? 3 : 1); }
    }
    out[o++] = a; out[o++] = c; out[o++] = bits & 65535; out[o++] = bits >>> 16;
  }
  return new Uint8Array(out.buffer);
}
const half = (a, w, h) => { const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), o = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const p = (Math.min(h - 1, y * 2) * w + Math.min(w - 1, x * 2)) * 4, q = w > 1 ? 4 : 0, d = h > 1 ? w * 4 : 0, i = (y * W + x) * 4; for (let k = 0; k < 3; k++) o[i + k] = (a[p + k] + a[p + q + k] + a[p + d + k] + a[p + d + q + k] + 2) >> 2; o[i + 3] = 255; } return o; };
// The picture and all its smaller copies, for looking at it from afar
export function encodeAll(rgba, w, h) { const out = []; for (;;) { out.push({ data: encode(rgba, w, h), width: w, height: h }); if (w === 1 && h === 1) return out; rgba = half(rgba, w, h); w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); } }
