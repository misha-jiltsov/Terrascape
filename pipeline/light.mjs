// Takes the shadows out of an aerial photo, so that colours read from it are those of the things and not of the light on them.
// The laser scan says what stands where, so for any position of the sun the cast shadows can be worked out. The position that explains the dark parts of the photo best is
// taken as the one at which the photo was made. How much darker and bluer a shadow is, is then measured on the streets of the same photo.
const DEG = Math.PI / 180, median = a => { const s = Float64Array.from(a).sort(); return s[s.length >> 1] || 0; }, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const LIN = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2), eight = v => Math.round(255 * clamp(v) ** (1 / 2.2));

// photo: decoded picture (RGBA). top, ground: heights on N by N cells of C metres. roads: with p and w. houses: their rc is replaced. Answers { sun, gain, share, light } or null when the photo shows no clear shadows.
export function unshade({ photo: J, top, ground, N, C, HALF, roads, houses, trees = [], say = () => {} }) {
  const M = Math.min(1024, Math.round(2 * HALF)), c = 2 * HALF / M, Z = new Float32Array(M * M), open = new Uint8Array(M * M), rgb = new Float32Array(M * M * 3), lum = new Float32Array(M * M); let peak = -1e9;
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const a = Math.min(N - 1, (i + .5) * c / C | 0), b = Math.min(N - 1, (j + .5) * c / C | 0), o = j * M + i; Z[o] = top[b * N + a]; open[o] = Math.abs(Z[o] - ground[b * N + a]) < .4 ? 1 : 0; if (Z[o] > peak) peak = Z[o];
    const i0 = i * J.width / M | 0, i1 = Math.max(i0 + 1, (i + 1) * J.width / M | 0), j0 = (M - 1 - j) * J.height / M | 0, j1 = Math.max(j0 + 1, (M - j) * J.height / M | 0); let n = 0; for (let y = j0; y < j1; y++) for (let x = i0; x < i1; x++, n++) for (let e = 0; e < 3; e++) rgb[o * 3 + e] += LIN[J.data[(y * J.width + x) * 4 + e]]; for (let e = 0; e < 3; e++) rgb[o * 3 + e] /= n; lum[o] = .3 * rgb[o * 3] + .59 * rgb[o * 3 + 1] + .11 * rgb[o * 3 + 2];
  }
  // Is the line from this cell towards the sun blocked? Trees and houses both count.
  const dark = (i, j, ux, uy, rise) => { let x = i + .5, y = j + .5, z = Z[j * M + i] + .3; for (let s = 1; s < 400; s++) { x += ux; y += uy; z += rise; if (z > peak) return 0; const a = x | 0, b = y | 0; if (a < 0 || b < 0 || a >= M || b >= M) return 0; if (Z[b * M + a] > z + .4) return 1; } return 0; };
  const toSun = (az, el) => [Math.sin(az * DEG), Math.cos(az * DEG), Math.tan(el * DEG) * c];

  // Streets are the fairest sample: the same material in the sun and in the shade
  const street = new Uint8Array(M * M); for (const r of roads) for (let k = 1; k < r.p.length; k++) { const [a, b] = r.p[k - 1], [d, e] = r.p[k], L = Math.hypot(d - a, e - b) || 1, w = Math.min(r.w || 6, 12) * .35; for (let t = 0; t <= L; t += c * .7) for (let q = -w; q <= w; q += c * .7) { const i = (a + (d - a) * t / L - (e - b) / L * q + HALF) / c | 0, j = (b + (e - b) * t / L + (d - a) / L * q + HALF) / c | 0; if (i >= 0 && j >= 0 && i < M && j < M && open[j * M + i]) street[j * M + i] = 1; } }
  const spots = []; for (let o = 0; o < M * M; o++) if (street[o]) spots.push(o); if (spots.length < 800) for (let o = 0; o < M * M; o += 3) if (open[o]) spots.push(o); if (spots.length < 800) return null;
  const pick = Array.from({ length: Math.min(5000, spots.length) }, (_, k) => spots[Math.floor(k * spots.length / Math.min(5000, spots.length))]), bright = pick.map(o => Math.sqrt(lum[o])), mean = bright.reduce((a, b) => a + b, 0) / bright.length, spread = Math.sqrt(bright.reduce((a, b) => a + (b - mean) ** 2, 0) / bright.length) || 1;
  const score = (az, el) => { const u = toSun(az, el); let n = 0, s = 0; pick.forEach((o, k) => { if (dark(o % M, o / M | 0, ...u)) { n++; s += bright[k]; } }); const p = n / pick.length; return p < .01 || p > .95 ? 0 : (mean - s / n) / spread * Math.sqrt(p / (1 - p)); };
  let best = [0, 180, 50]; const search = (A, E) => { for (const az of A) for (const el of E) { if (el < 15 || el > 85) continue; const s = score(az, el); if (s > best[0]) best = [s, az, el]; } }, range = (a, b, d) => Array.from({ length: Math.floor((b - a) / d) + 1 }, (_, i) => a + i * d);
  search(range(80, 290, 15), range(20, 76, 8)); let [, az, el] = best; search(range(az - 12, az + 12, 4), range(el - 6, el + 6, 3)); [, az, el] = best; search([az - 2, az, az + 2], [el - 1.5, el, el + 1.5]); [, az, el] = best;
  if (best[0] < .2) { say('The photo shows no clear shadows, so its colours are used as they are'); return null; }

  const u = toSun(az, el), mask = new Uint8Array(M * M); let count = 0; for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const d = dark(i, j, ...u); mask[j * M + i] = d; count += d; }
  const lit = [[], [], []], shade = [[], [], []]; for (const o of spots) { const i = o % M, j = o / M | 0; if (i < 2 || j < 2 || i > M - 3 || j > M - 3) continue; const same = mask[o] === mask[o - 2] && mask[o] === mask[o + 2] && mask[o] === mask[o - 2 * M] && mask[o] === mask[o + 2 * M]; if (same) for (let e = 0; e < 3; e++) (mask[o] ? shade : lit)[e].push(rgb[o * 3 + e]); }
  if (shade[0].length < 60 || lit[0].length < 60) { say('Too few streets lie in the shade to measure how dark the shadows of the photo are'); return null; }
  const L = lit.map(median), S = shade.map(median), gain = L.map((v, e) => clamp(v / Math.max(S[e], .002), 1, 9)), lumOf = a => .3 * a[0] + .59 * a[1] + .11 * a[2], mid = Math.sqrt(lumOf(L) * lumOf(S));
  // Scan and photo do not match to the metre. So a cell counts as shaded when it is dark and a worked-out shadow lies within 3 m.
  const bluer = a => Math.log(Math.max(a[2], .002) / Math.max(a[0], .002)), b0 = bluer(L), b1 = bluer(S), top1 = lumOf(L) * 1.5, R = Math.max(1, Math.round(3 / c)), near = new Uint8Array(M * M), half = new Uint8Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) if (mask[j * M + i]) for (let a = Math.max(0, i - R); a <= Math.min(M - 1, i + R); a++) half[j * M + a] = 1; for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) if (half[j * M + i]) for (let b = Math.max(0, j - R); b <= Math.min(M - 1, j + R); b++) near[b * M + i] = 1;
  // High buildings lean over in a photo and take their shadows with them, so ground that is dark and as blue as a shadow counts as well, if any shadow is worked out within about 25 m.
  const far = new Uint8Array(M * M), q = Math.max(1, Math.round(25 / c)), B = Math.ceil(M / q), coarse = new Uint8Array(B * B); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) if (mask[j * M + i]) coarse[(j / q | 0) * B + (i / q | 0)] = 1; for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) far[j * M + i] = coarse[(j / q | 0) * B + (i / q | 0)];
  const shaded = (o, r, g, b, l) => Math.max(near[o], far[o] && b1 - b0 > .25 ? clamp((bluer([r, g, b]) - b0) / (b1 - b0) * 2 - .7) : 0) * clamp((mid * 1.25 - l) / (mid * .6));
  // Multiplying a dark colour also multiplies its noise, so corrected colours are calmed and never get brighter than a light street in the sun
  const fix = (o, r, g, b) => { const w = shaded(o, r, g, b, .3 * r + .59 * g + .11 * b); if (!w) return [r, g, b, 0]; const v = [r, g, b].map((p, e) => p * (1 + (gain[e] - 1) * w)), l = lumOf(v), k = l > top1 ? (top1 + (l - top1) * .15) / l : 1; return [...v.map(p => (p + (l - p) * .5 * w) * k), w]; };

  // ---------- roofs: the sunlit part tells the colour; a roof that lies wholly in the shade is corrected
  let sunny = 0, mended = 0; for (const h of houses) {
    const xs = h.p.map(p => p[0]), ys = h.p.map(p => p[1]), on = [], off = []; const i0 = clamp((Math.min(...xs) + HALF) / c | 0, 0, M - 1), i1 = clamp((Math.max(...xs) + HALF) / c | 0, 0, M - 1), j0 = clamp((Math.min(...ys) + HALF) / c | 0, 0, M - 1), j1 = clamp((Math.max(...ys) + HALF) / c | 0, 0, M - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const X = (i + .5) * c - HALF, Y = (j + .5) * c - HALF; let k = false; for (let a = 0, b = h.p.length - 1; a < h.p.length; b = a++) if ((h.p[a][1] > Y) !== (h.p[b][1] > Y) && X < (h.p[b][0] - h.p[a][0]) * (Y - h.p[a][1]) / (h.p[b][1] - h.p[a][1]) + h.p[a][0]) k = !k; if (!k) continue; const o = j * M + i, f = fix(o, rgb[o * 3], rgb[o * 3 + 1], rgb[o * 3 + 2]); (f[3] < .15 && !mask[o] ? on : off).push(f); }
    const all = on.length + off.length; if (!all) continue; const use = on.length >= Math.max(6, all * .2) ? on : off.length ? off : on; let col = [0, 1, 2].map(e => median(use.map(f => f[e]))); if (use === on) sunny++; else mended++;
    // High buildings lean over in a photo, so their roof can be read from a shaded street. Such colours are dark and clearly blue.
    if (use === on && lumOf(col) < mid && col[2] > col[0] * 1.35) { col = col.map((v, e) => v * gain[e]); mended++; sunny--; } h.rc = col.map(eight);
  }
  for (const t of trees) { const i = clamp((t.x + HALF) / c | 0, 1, M - 2), j = clamp((t.y + HALF) / c | 0, 1, M - 2), l = []; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const o = (j + b) * M + i + a; l.push(fix(o, rgb[o * 3], rgb[o * 3 + 1], rgb[o * 3 + 2])); } if (median(l.map(f => f[3])) > .3) t.c = [0, 1, 2].map(e => eight(median(l.map(f => f[e])))); }
  const T = Math.min(2048, J.width), light = new Uint8Array(T * T * 4).fill(255); for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const q = ((y * J.height / T | 0) * J.width + (x * J.width / T | 0)) * 4, o = (M - 1 - (y * M / T | 0)) * M + (x * M / T | 0), f = fix(o, LIN[J.data[q]], LIN[J.data[q + 1]], LIN[J.data[q + 2]]), t = (y * T + x) * 4; for (let e = 0; e < 3; e++) light[t + e] = eight(f[e]); }
  say(`Shadows in the photo: the sun stood at ${Math.round(az)}° and ${Math.round(el)}° high; ${Math.round(100 * count / (M * M))}% lay in the shade, which is ${gain.map(v => v.toFixed(1)).join(', ')} times darker in red, green and blue. ${sunny} roof colours come from sunlit parts, ${mended} were corrected`);
  return { sun: [Math.round(az), Math.round(el)], fit: +best[0].toFixed(2), gain: gain.map(v => +v.toFixed(2)), share: +(count / (M * M)).toFixed(3), light: { data: light, width: T, height: T } };
}
