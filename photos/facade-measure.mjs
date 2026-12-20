// Measures one house front in one photo: cuts it out, flattens it, finds the wall colour and groups the windows.
import { G, N, S, ground, HALF, C, foot, project } from './photo-pose.mjs';
const PIX = .1; // metres per pixel of a flattened front

export { roofAt } from '../web/src/scene/styles.js'; import { roofAt } from '../web/src/scene/styles.js';
// The side of a house that faces the street. Bay windows break it into short pieces, so neighbouring street walls that look roughly the same way count as one.
export const frontOf = h => {
  const n = h.p.length, way = i => { const p = h.p[i % n], q = h.p[(i + 1) % n]; return Math.atan2(q[1] - p[1], q[0] - p[0]); }, off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))); let best = null;
  for (let i = 0; i < n; i++) if (h.walls[i] === 2) for (let m = 1; m < n; m++) {
    const last = (i + m - 1) % n; if (h.walls[last] !== 2) { const gap = h.p[last], end = h.p[(last + 1) % n]; if (Math.hypot(end[0] - gap[0], end[1] - gap[1]) > 1.5) break; continue; } // a bay's narrow cheek may be marked as open or as against a neighbour
    const p = h.p[i], q = h.p[(last + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]), chord = Math.atan2(q[1] - p[1], q[0] - p[0]); let along = 0, all = 0; for (let t = 0; t < m; t++) { const a = h.p[(i + t) % n], b = h.p[(i + t + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); all += l; if (off(way(i + t), chord) < .3) along += l; }
    let deep = 0; for (let t = 1; t < m; t++) { const a = h.p[(i + t) % n]; deep = Math.max(deep, Math.abs((a[0] - p[0]) * (q[1] - p[1]) - (a[1] - p[1]) * (q[0] - p[0])) / L); }
    if (L >= 4.4 && deep < 1.8 && along > all * .4 && (!best || L > best.L)) best = { p, q, L, i };
  }
  return best;
};

// Where that front really stands: the map can be a metre or two off, and a wall drawn too far forward puts a photo taken at an angle too far sideways.
// From the street inwards, at every half metre along the front, the laser scan goes from low to high at the wall; the middle of those spots counts, when most of them agree.
export function wallLine(h, w) {
  const ux = (w.q[0] - w.p[0]) / w.L, uy = (w.q[1] - w.p[1]) / w.L, nx = uy, ny = -ux, eave = h.roof.k === 'gable' ? h.g + Math.max(2.4, (h.roof.r - h.g) * .5) : h.roof.z, hit = []; let n = 0;
  for (let u = .75; u < w.L - .5; u += .5) { n++; let run = 0; for (let s = 3.5; s > -5; s -= C / 2) { const i = (w.p[0] + ux * u + nx * s + HALF) / C | 0, j = (w.p[1] + uy * u + ny * s + HALF) / C | 0; if (i < 0 || j < 0 || i >= N || j >= N) continue; const o = j * N + i; run = S[o] > h.g + (eave - h.g) * .55 ? run + C / 2 : 0; if (run >= 1.5) { if (s + 1.5 < 3.3) hit.push(s + 1.5 - C / 2); break; } } }
  hit.sort((a, b) => a - b); if (hit.length < Math.max(4, n * .6) || hit[hit.length * .75 | 0] - hit[hit.length * .25 | 0] > 1.6) return { ...w, out: 0 }; const d = hit[hit.length >> 1]; return { ...w, p: [w.p[0] + nx * d, w.p[1] + ny * d], q: [w.q[0] + nx * d, w.q[1] + ny * d], out: d };
}

const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, srgb = v => Math.round(255 * Math.min(1, Math.max(0, v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)));
export const toLab = (r, g, b) => { r = lin(r); g = lin(g); b = lin(b); const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, x = f((.4124 * r + .3576 * g + .1805 * b) / .9505), y = f(.2126 * r + .7152 * g + .0722 * b), z = f((.0193 * r + .1192 * g + .9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
export const fromLab = ([L, a, b]) => { const y = (L + 16) / 116, g = t => t ** 3 > .008856 ? t ** 3 : (t - 16 / 116) / 7.787, X = .9505 * g(y + a / 500), Y = g(y), Z = 1.089 * g(y - b / 200); return '#' + [3.2406 * X - 1.5372 * Y - .4986 * Z, -.9689 * X + 1.8758 * Y + .0415 * Z, .0557 * X - .204 * Y + 1.057 * Z].map(v => srgb(v).toString(16).padStart(2, '0')).join(''); };
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const median = a => { const s = [...a].sort((p, q) => p - q); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0; };

// Before looking at any pixel: how much of a front could this photo show, and how finely? width, height: of the picture in pixels.
export function couldSee(h, k, w, pose, width, height) {
  const ux = (w.q[0] - w.p[0]) / w.L, uy = (w.q[1] - w.p[1]) / w.L, nx = uy, ny = -ux, mx = (w.p[0] + w.q[0]) / 2, my = (w.p[1] + w.q[1]) / 2, dx = pose.x - mx, dy = pose.y - my, far = Math.hypot(dx, dy), facing = (dx * nx + dy * ny) / far; if (facing < .42 || far > 70 || far < 3) return null;
  const z0 = Math.min(ground(...w.p), ground(...w.q)), top = Math.min(roofAt(h, w.p), roofAt(h, w.q)), cz = ground(pose.x, pose.y) + pose.up; let seen = 0, scale = 0;
  for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) {
    const u = (i + .5) / 6 * w.L, z = top - (j + .5) / 6 * (top - z0), X = w.p[0] + ux * u + nx * 1.2, Y = w.p[1] + uy * u + ny * 1.2, q = project(pose, w.p[0] + ux * u, w.p[1] + uy * u, z); if (!q || Math.abs(q[0]) > .5 || Math.abs(q[1]) > .5 * height / width) continue;
    const d = Math.hypot(X - pose.x, Y - pose.y); let free = true; for (let s = 2; s < d - .5; s += .5) { const ci = (pose.x + (X - pose.x) * s / d + HALF) / C | 0, cj = (pose.y + (Y - pose.y) * s / d + HALF) / C | 0; if (ci < 0 || cj < 0 || ci >= N || cj >= N) continue; const o = cj * N + ci; if (foot[o] !== k && (!pose.R || foot[o] >= 0) && S[o] - G[o] > 2.4 && S[o] > cz + (z - cz) * s / d + .2) { free = false; break; } }
    if (free) { seen++; scale += pose.f * width / q[2]; }
  }
  return seen ? { share: seen / 36, scale: scale / seen, facing, far } : null;
}

// Flattens one house front out of one photo. ok = 1 where the photo truly shows that spot of the wall.
export function flatten(h, k, w, pose, image, L) {
  const z0 = Math.min(ground(...w.p), ground(...w.q)), top = Math.min(roofAt(h, w.p), roofAt(h, w.q)), W = Math.round(w.L / PIX), H = Math.round((top - z0) / PIX); if (H < 20 || W < 30) return null;
  const ux = (w.q[0] - w.p[0]) / w.L, uy = (w.q[1] - w.p[1]) / w.L, nx = uy, ny = -ux, mx = (w.p[0] + w.q[0]) / 2, my = (w.p[1] + w.q[1]) / 2, dx = pose.x - mx, dy = pose.y - my, far = Math.hypot(dx, dy), facing = (dx * nx + dy * ny) / far; if (facing < .42 || far > 140) return null;
  const cz = ground(pose.x, pose.y) + pose.up, data = new Uint8ClampedArray(W * H * 3), ok = new Uint8Array(W * H), cls = new Uint8Array(W * H); let seen = 0, scale = 0;
  // which columns are hidden behind something in the scan: test a coarse grid of sight lines
  const GX = Math.ceil(W / 8), GY = Math.ceil(H / 8), clear = new Uint8Array(GX * GY);
  for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { const u = Math.min(w.L, (i * 8 + 4) * PIX), z = top - (j * 8 + 4) * PIX, X = w.p[0] + ux * u + nx * 1.2, Y = w.p[1] + uy * u + ny * 1.2, d = Math.hypot(X - pose.x, Y - pose.y); let free = 1; for (let s = 2; s < d - .5; s += .5) { const a = pose.x + (X - pose.x) * s / d, b = pose.y + (Y - pose.y) * s / d, ci = (a + HALF) / C | 0, cj = (b + HALF) / C | 0; if (ci < 0 || cj < 0 || ci >= N || cj >= N) continue; const o = cj * N + ci; if (foot[o] !== k && (!pose.R || foot[o] >= 0) && S[o] - G[o] > 2.4 && S[o] > cz + (z - cz) * s / d + .2) { free = 0; break; } } clear[j * GX + i] = free; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x + .5) * PIX, q = project(pose, w.p[0] + ux * u, w.p[1] + uy * u, top - (y + .5) * PIX); if (!q) continue;
    const px = (q[0] + .5) * image.width, py = image.height / 2 - q[1] * image.width; if (px < 1 || py < 1 || px >= image.width - 1 || py >= image.height - 1) continue;
    const o = ((py | 0) * image.width + (px | 0)) * 3, c = L.k[Math.min(L.h - 1, py / 2 | 0) * L.w + Math.min(L.w - 1, px / 2 | 0)], t = y * W + x; data[t * 3] = image.data[o]; data[t * 3 + 1] = image.data[o + 1]; data[t * 3 + 2] = image.data[o + 2]; cls[t] = c; scale += pose.f * image.width / q[2];
    if ((c === 2 || c === 4 || c === 5) && clear[(y >> 3) * GX + (x >> 3)]) { ok[t] = 1; seen++; }
  }
  const share = seen / (W * H); return { W, H, data, ok, cls, share, facing, far, scale: scale / (W * H) };
}

// Main wall colour. White trim often covers more of a Victorian front than the painted boards do, so a clear colour
// outweighs white and grey when it covers at least 7% of the wall. Very dark patches are mostly shadow. Window glass is already left out.
// A strong colour counts for more than pale trimmings. Not a blue one: that is mostly the sky, in glass and on walls in the shade, so it has to fill the wall by itself.
export function wallColour(c) {
  const px = []; for (let t = 0; t < c.W * c.H; t += 2) if (c.ok[t] && c.cls[t] !== 5) { const v = toLab(c.data[t * 3], c.data[t * 3 + 1], c.data[t * 3 + 2]); if (v[0] > 25 && v[0] < 97) px.push(v); } if (px.length < 300) return null;
  const size = [14, 5, 5], bins = new Map(), key = v => v.join(); for (const v of px) { const k = v.map((n, i) => Math.round(n / size[i])), q = key(k); if (!bins.has(q)) bins.set(q, { k, all: [] }); bins.get(q).all.push(v); }
  let best = null, most = 0; for (const { k } of bins.values()) { let all = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let l = -1; l <= 1; l++) { const n = bins.get(key([k[0] + i, k[1] + j, k[2] + l])); if (n) all = all.concat(n.all); } const share = all.length / px.length, strength = Math.hypot(median(all.map(v => v[1])), median(all.map(v => v[2]))), light = median(all.map(v => v[0])), cold = median(all.map(v => v[2])) < -4, score = share * (cold ? 1 : 1 + Math.min(30, Math.max(0, strength - 4)) / 4) * (light < 45 ? .35 : 1); if (share >= .07 && score > most) { most = score; best = { all, share }; } }
  if (!best) return null; return { lab: [0, 1, 2].map(i => median(best.all.map(v => v[i]))), share: best.share };
}

// Groups window boxes into rows and columns. Boxes: [left, top, right, bottom] in metres from the top left of the front.
export function windowGrid(boxes, w, h) {
  const group = (v, gap) => { const s = [...v].sort((a, b) => a - b), g = []; for (const x of s) { const l = g.at(-1); if (l && x - l.at(-1) < gap) l.push(x); else g.push([x]); } return g; };
  const good = boxes.filter(b => { const W = b[2] - b[0], H = b[3] - b[1]; return W > .4 && W < Math.min(4.5, w * .7) && H > .6 && H < 3.6; }); if (good.length < 2) return null;
  const rows = group(good.map(b => (b[1] + b[3]) / 2), 1.9), top = Math.max(...rows.map(r => r.length)); return { rows: rows.length, cols: top, heights: rows.map(r => +(h - median(r)).toFixed(2)), boxes: good.length };
}

// Flattens a front whose four corners were marked by hand (pixels: top left, top right, bottom right, bottom left; each side of the wall as seen in the photo).
export function flattenMarked(corners, height, image, L) {
  const p = [0, 1, 2, 3].map(i => [corners[i * 2], corners[i * 2 + 1]]), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), tall = (len(p[0], p[3]) + len(p[1], p[2])) / 2, wide = (len(p[0], p[1]) + len(p[3], p[2])) / 2, scale = tall / height, pix = Math.max(.025, 1 / scale), H = Math.round(height / pix), W = Math.round(height * wide / tall / pix);
  // the perspective that carries a unit square onto the marked corners
  const [a, b, c, d] = p, sx = a[0] - b[0] + c[0] - d[0], sy = a[1] - b[1] + c[1] - d[1], x1 = b[0] - c[0], x2 = d[0] - c[0], y1 = b[1] - c[1], y2 = d[1] - c[1], q = x1 * y2 - x2 * y1, g = (sx * y2 - x2 * sy) / q, h = (x1 * sy - sx * y1) / q, m = [b[0] - a[0] + g * b[0], d[0] - a[0] + h * d[0], a[0], b[1] - a[1] + g * b[1], d[1] - a[1] + h * d[1], a[1]];
  const data = new Uint8ClampedArray(W * H * 3), ok = new Uint8Array(W * H), cls = new Uint8Array(W * H); let seen = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = (x + .5) / W, v = (y + .5) / H, k = g * u + h * v + 1, X = (m[0] * u + m[1] * v + m[2]) / k | 0, Y = (m[3] * u + m[4] * v + m[5]) / k | 0, t = y * W + x; if (X < 0 || Y < 0 || X >= image.width || Y >= image.height) continue; const o = (Y * image.width + X) * 3; for (let i = 0; i < 3; i++) data[t * 3 + i] = image.data[o + i]; cls[t] = L.k[Math.min(L.h - 1, Y >> 1) * L.w + Math.min(L.w - 1, X >> 1)]; if (cls[t] === 2 || cls[t] === 4 || cls[t] === 5) { ok[t] = 1; seen++; } }
  return { W, H, data, ok, cls, pix, share: seen / (W * H), scale, facing: 1, wide: W * pix, height };
}
