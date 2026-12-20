// Where a place lies on the earth, and how to say the same spot in the metres of another place. x runs east and y north from the middle; see pipeline/region.mjs, which makes the same map.
const R = 6378137, DEG = Math.PI / 180, mercX = lon => lon * DEG * R, mercY = lat => Math.log(Math.tan((90 + lat) * Math.PI / 360)) * R, latOf = y => (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) / DEG;
export function frameOf({ lat, lon, half, sea = 0 }) { const k = Math.cos(lat * DEG), cx = mercX(lon), cy = mercY(lat); return { lat, lon, half, sea, k, cx, cy, geo: (x, y) => [(cx + x / k) / R / DEG, latOf(cy + y / k)], local: ([a, b]) => [(mercX(a) - cx) * k, (mercY(b) - cy) * k] }; }
// The smallest square, in whole steps of 6 m, around points given in degrees
export function squareAround(points, sea = 0, least = 30) { const X = points.map(p => mercX(p[0])), Y = points.map(p => mercY(p[1])), [w, e, s, n] = [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)], lat = latOf((s + n) / 2), k = Math.cos(lat * DEG); return frameOf({ lat, lon: (w + e) / 2 / R / DEG, half: Math.max(least, Math.ceil(Math.max(e - w, n - s) * k / 2 / 6 - .01) * 6), sea }); }
// From the metres of one place to those of another: both are the same map, moved and (by less than a millimetre per metre) scaled
export function between(a, b) { const s = b.k / a.k, tx = (a.cx - b.cx) * b.k, ty = (a.cy - b.cy) * b.k, f = (x, y) => [x * s + tx, y * s + ty]; return { s, tx, ty, dz: a.sea - b.sea, to: f, same: Math.abs(s - 1) < 1e-9 && Math.abs(tx) < .005 && Math.abs(ty) < .005 }; }

export const inside = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
export const area = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return Math.abs(a / 2); };
export const boxOf = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of p) { if (q[0] < a) a = q[0]; if (q[1] < b) b = q[1]; if (q[0] > c) c = q[0]; if (q[1] > d) d = q[1]; } return [a, b, c, d]; };
export const middle = p => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
// Part of the ground: one or several outlines. far(x, y): metres to the edge, positive inside
export function regionOf(polys) {
  const boxes = polys.map(boxOf), box = boxOf(boxes.flatMap(b => [[b[0], b[1]], [b[2], b[3]]])), straight = polys.length === 1 && polys[0].length === 4 && polys[0].every(([x, y]) => (Math.abs(x - box[0]) < .01 || Math.abs(x - box[2]) < .01) && (Math.abs(y - box[1]) < .01 || Math.abs(y - box[3]) < .01));
  const has = (x, y) => polys.some((p, i) => x >= boxes[i][0] && x <= boxes[i][2] && y >= boxes[i][1] && y <= boxes[i][3] && (straight || inside(x, y, p)));
  const far = straight ? (x, y) => Math.min(x - box[0], box[2] - x, y - box[1], box[3] - y) : (x, y) => { let best = -1e9; polys.forEach((p, i) => { const b = boxes[i], o = Math.max(b[0] - x, x - b[2], b[1] - y, y - b[3]); if (o > 60) { best = Math.max(best, -o); return; } let d = 1e9; for (let k = 0, j = p.length - 1; k < p.length; j = k++) { const u = p[j][0] - p[k][0], v = p[j][1] - p[k][1], t = Math.max(0, Math.min(1, ((x - p[k][0]) * u + (y - p[k][1]) * v) / (u * u + v * v || 1))); d = Math.min(d, Math.hypot(x - p[k][0] - t * u, y - p[k][1] - t * v)); } best = Math.max(best, inside(x, y, p) ? d : -d); }); return best; };
  return { polys, boxes, box, has, far };
}
export const squareRegion = h => regionOf([[[-h, -h], [h, -h], [h, h], [-h, h]]]);
// Cuts a line at the edge of a region. Answers the pieces inside (or outside); cut: which ends lie on the edge
export function cutLine(p, region, want) {
  const out = []; let run = null; const add = (a, b, ca, cb) => { if (!run) run = { p: [a], cut: [ca, false] }; run.p.push(b); if (cb) { run.cut[1] = true; out.push(run); run = null; } }, b = region.box;
  for (let i = 1; i < p.length; i++) {
    const A = p[i - 1], B = p[i], T = [0, 1]; if (!(Math.max(A[0], B[0]) < b[0] || Math.min(A[0], B[0]) > b[2] || Math.max(A[1], B[1]) < b[1] || Math.min(A[1], B[1]) > b[3])) for (const q of region.polys) for (let k = 0, j = q.length - 1; k < q.length; j = k++) { const ux = B[0] - A[0], uy = B[1] - A[1], vx = q[k][0] - q[j][0], vy = q[k][1] - q[j][1], d = ux * vy - uy * vx; if (Math.abs(d) < 1e-12) continue; const t = ((q[j][0] - A[0]) * vy - (q[j][1] - A[1]) * vx) / d, s = ((q[j][0] - A[0]) * uy - (q[j][1] - A[1]) * ux) / d; if (t > 1e-9 && t < 1 - 1e-9 && s >= 0 && s <= 1) T.push(t); }
    T.sort((x, y) => x - y); const at = t => t === 0 ? A : t === 1 ? B : [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
    for (let k = 1; k < T.length; k++) { if (T[k] - T[k - 1] < 1e-9) continue; const m = at((T[k] + T[k - 1]) / 2), yes = region.has(m[0], m[1]) === want; if (yes) add(at(T[k - 1]), at(T[k]), T[k - 1] > 0 || (!run && i > 1), T[k] < 1 && !(k + 1 < T.length && region.has(...at((T[k] + T[k + 1]) / 2)) === want)); else if (run) { run.cut[1] = true; out.push(run); run = null; } }
  } if (run) out.push(run); return out.filter(r => { let l = 0; for (let i = 1; i < r.p.length; i++) l += Math.hypot(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1]); return l > .3; });
}
