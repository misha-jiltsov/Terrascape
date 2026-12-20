// Where single trees stand in a place without a laser scan, and how that is known. No evidence, no tree: lawns and squares stay open.
//   mapped    somebody put this very tree, or the row it stands in, on the map
//   picture   a sharp photo from above shows dark, rough green here
//   satellite satellites saw tree cover on this square of 10 m, and nothing better is known
//   wood      inside a mapped wood, where neither a photo nor a satellite says anything against it: the place of each tree is made up
export const FROM = { mapped: 0, picture: 1, satellite: 1, wood: 2 };
const boxOf = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of p) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c, d]; };
const insideOf = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
// A strip of planting beside a street is often mapped as a wood. Too narrow for one: nothing says that trees stand in it, let alone in a row
const narrow = p => { let a = 0, l = 0; p.forEach((q, i) => { const r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1]; l += Math.hypot(q[0] - r[0], q[1] - r[1]); }); return Math.abs(a) / (l || 1) < 10; }; // twice the area by the way around is about its width
const OPEN = /^(grass|pitch|track|playground|pool|square|parking|water|flowers|verge)$/;

// pixels: the picture from above as { data, size }, north up. sharp: its pixels are smaller than a tree. seen(x, y): class of land cover. bare(x, y): nothing can grow here, as on roads and in houses
export function treeEvidence({ HALF, details, pixels, sharp, seen, bare }) {
  const areas = (details?.areas || []).map(a => ({ k: a.k === 'wood' && narrow(a.p) ? 'verge' : a.k, p: a.p, b: boxOf(a.p) })), inside = (x, y, test) => areas.some(a => test.test(a.k) && x > a.b[0] && x < a.b[2] && y > a.b[1] && y < a.b[3] && insideOf(x, y, a.p));
  const mapped = (details?.trees || []).filter(t => Math.abs(t[0]) < HALF - 2 && Math.abs(t[1]) < HALF - 2), near = new Map(), key = (x, y) => Math.floor(x / 8) * 100003 + Math.floor(y / 8), put = (x, y) => { const k = key(x, y); (near.get(k) || near.set(k, []).get(k)).push([x, y]); };
  const close = (x, y, r) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const [a, b] of near.get(key(x + i * 8, y + j * 8)) || []) if (Math.hypot(a - x, b - y) < r) return true; return false; };
  const list = []; for (const [x, y, h, r, leaf] of mapped) { if (close(x, y, 1)) continue; put(x, y); list.push({ x, y, h, r, kind: leaf, from: FROM.mapped, why: 'mapped' }); }
  let found = null; if (sharp) {
    // Crowns are green, darker than lawns, and rough. Each number is taken from the photo itself, so a pale or a dark photo works too.
    const M = 1 / 1, n = Math.ceil(2 * HALF / M), L = new Float32Array(n * n), E = new Float32Array(n * n), s = pixels.size, each = 2 * HALF / s;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = Math.min(s - 1, (i + .5) * M / each | 0), v = Math.min(s - 1, (2 * HALF - (j + .5) * M) / each | 0), o = (v * s + u) * 4, r = pixels.data[o], g = pixels.data[o + 1], b = pixels.data[o + 2]; L[j * n + i] = (r * .3 + g * .55 + b * .15) / 255; E[j * n + i] = (2 * g - r - b) / (r + g + b + 1); }
    const blur = (a, r) => { let o = a; for (const [p, q] of [[1, n], [n, 1]]) { const t = new Float32Array(n * n); for (let j = 0; j < n; j++) { let w = 0, c = 0; for (let i = -r; i < n; i++) { if (i + r < n) { w += o[j * q + (i + r) * p]; c++; } if (i - r - 1 >= 0) { w -= o[j * q + (i - r - 1) * p]; c--; } if (i >= 0) t[j * q + i * p] = w / c; } } o = t; } return o; };
    const l2 = blur(L, 2), sq = blur(L.map(v => v * v), 2), e2 = blur(E, 2), lit = []; for (let i = 0; i < n * n; i += 7) if (e2[i] > .06) lit.push(l2[i]); lit.sort((a, b) => a - b);
    // a photo taken in winter shows no leaves: then it cannot say where trees are, and the satellites decide
    if (lit.length > n * n / 7 * .012) { const lawn = lit[lit.length * .75 | 0], score = new Float32Array(n * n); for (let i = 0; i < n * n; i++) { const rough = Math.sqrt(Math.max(0, sq[i] - l2[i] * l2[i])); if (e2[i] > .035 && (l2[i] < lawn * .82 || rough > .055)) score[i] = 1; } const sure = blur(score, 2); found = { n, M, sure }; }
  }
  const tops = []; if (found) {
    const { n, sure } = found; for (let j = 2; j < n - 2; j++) for (let i = 2; i < n - 2; i++) { const v = sure[j * n + i]; if (v > .62) tops.push([v + ((i * 7919 + j * 104729) % 97) / 970, i, j]); } tops.sort((a, b) => b[0] - a[0]);
    for (const [, i, j] of tops) { const x = i + .5 - HALF, y = j + .5 - HALF; if (close(x, y, 5.6) || bare(x, y, 1)) continue; const k = seen(x, y), open = inside(x, y, OPEN); if (open && sure[j * n + i] < .9) continue; put(x, y); list.push({ x, y, h: 0, r: 0, kind: -1, from: FROM.picture, why: k === 10 || k === 95 ? 'picture and satellite' : 'picture' }); }
  }
  // candidates on a loose grid: may a tree that a satellite or a mapped wood suggests stand here? Answers where it comes from, or -1
  const detailed = mapped.length > 40, green = (x, y) => { const s = pixels.size, u = Math.min(s - 1, Math.max(0, (x + HALF) / (2 * HALF) * s | 0)), v = Math.min(s - 1, Math.max(0, (HALF - y) / (2 * HALF) * s | 0)), o = (v * s + u) * 4, [r, g, b] = [pixels.data[o], pixels.data[o + 1], pixels.data[o + 2]]; return (2 * g - r - b) / (r + g + b + 1); };
  const may = (x, y, k, chance) => {
    if (close(x, y, 6)) return -1; const wood = inside(x, y, /^(wood|scrub)$/); if (wood) return found && found.sure[Math.min(found.n - 1, y + HALF | 0) * found.n + Math.min(found.n - 1, x + HALF | 0)] < .15 && k !== 10 ? -1 : k === 10 || k === 95 ? FROM.satellite : FROM.wood;
    if (found || (k !== 10 && k !== 95 && k !== 20)) return -1; if (inside(x, y, OPEN)) return -1;
    // where people mapped single trees, the map knows better than squares of 10 m
    if (details && detailed && mapped.some(t => Math.abs(t[0] - x) < 45 && Math.abs(t[1] - y) < 45)) return -1; return details && green(x, y) < .02 && chance > .35 ? -1 : FROM.satellite;
  };
  return { list, may, photo: !!found };
}
