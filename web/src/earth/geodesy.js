// Lengths and areas on the real, slightly flattened Earth (the WGS84 ellipsoid), not on the ball the globe is drawn as.
const A = 6378137, F = 1 / 298.257223563, B = A * (1 - F), E2 = F * (2 - F), E = Math.sqrt(E2), DEG = Math.PI / 180;
export const METHOD = 'Lengths: shortest lines on the WGS84 ellipsoid (Vincenty). Area: equal-area projection of the WGS84 ellipsoid.';

// Length in metres of the shortest line between two spots [longitude, latitude] in degrees (Vincenty, 1975)
export function length([lon1, lat1], [lon2, lat2]) {
  const L = (lon2 - lon1) * DEG, u = Math.atan((1 - F) * Math.tan(lat1 * DEG)), v = Math.atan((1 - F) * Math.tan(lat2 * DEG)), su = Math.sin(u), cu = Math.cos(u), sv = Math.sin(v), cv = Math.cos(v); let l = L, s = 0, c = 0, d = 0, k = 0, m = 0;
  for (let i = 0; i < 100; i++) { const a = cv * Math.sin(l), b = cu * sv - su * cv * Math.cos(l); s = Math.hypot(a, b); if (!s) return 0; c = su * sv + cu * cv * Math.cos(l); d = Math.atan2(s, c); const t = cu * cv * Math.sin(l) / s; k = 1 - t * t; m = k ? c - 2 * su * sv / k : 0; const C = F / 16 * k * (4 + F * (4 - 3 * k)), next = L + (1 - C) * F * t * (d + C * s * (m + C * c * (2 * m * m - 1))), done = Math.abs(next - l) < 1e-12; l = next; if (done) break; }
  const q = k * (A * A - B * B) / (B * B), P = 1 + q / 16384 * (4096 + q * (q * (320 - 175 * q) - 768)), Q = q / 1024 * (256 + q * (q * (74 - 47 * q) - 128)); return B * P * (d - Q * s * (m + Q / 4 * (c * (2 * m * m - 1) - Q / 6 * m * (4 * s * s - 3) * (4 * m * m - 3))));
}
// Area in m² of an outline [[longitude, latitude] ...]. q(latitude) is the equal-area height: the ground between two latitudes is exactly in proportion to its difference.
const q = lat => { const s = Math.sin(lat * DEG); return (1 - E2) * (s / (1 - E2 * s * s) + Math.atanh(E * s) / E); };
export function area(p) { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { let d = p[i][0] - p[j][0]; d -= 360 * Math.round(d / 360); a += d * DEG * (q(p[i][1]) + q(p[j][1])) / 2; } return Math.abs(a) * A * A / 2; }

// The square of ground that is built around an outline, in the map metres the pipeline uses (see regionOf in pipeline/region.mjs)
export function squareOf(outline) {
  const R = A, X = lon => lon * DEG * R, Y = lat => Math.log(Math.tan((90 + lat) * Math.PI / 360)) * R, back = y => (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) / DEG, lons = outline.map(p => p[0]), lats = outline.map(p => p[1]);
  const lon = (Math.min(...lons) + Math.max(...lons)) / 2, y = (Y(Math.min(...lats)) + Y(Math.max(...lats))) / 2, lat = back(y), k = Math.cos(lat * DEG), want = Math.max(...outline.flatMap(p => [Math.abs(X(p[0]) - X(lon)) * k, Math.abs(Y(p[1]) - y) * k])), half = Math.max(30, Math.ceil(want / 6 - .01) * 6), d = half / k;
  return { lat, lon, half, corners: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [lon + a * d / R / DEG, back(y + b * d)]) };
}
// Do two sides of the outline cross each other?
export function crosses(p) { const turn = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])), n = p.length; for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (!i && j === n - 1) continue; const a = p[i], b = p[(i + 1) % n], c = p[j], d = p[(j + 1) % n]; if (turn(a, b, c) !== turn(a, b, d) && turn(c, d, a) !== turn(c, d, b)) return true; } return false; }

// ---------- the shapes a place is made of: one, or several sections that were joined
export const shapesOf = r => r.outlines?.length ? r.outlines : r.outline ? [r.outline] : [];
// Do two outlines touch or overlap? room: degrees that still count as touching
export function touch(a, b, room = 0) {
  const box = p => [Math.min(...p.map(q => q[0])) - room, Math.min(...p.map(q => q[1])) - room, Math.max(...p.map(q => q[0])) + room, Math.max(...p.map(q => q[1])) + room], A = box(a), B = box(b); if (A[0] > B[2] || B[0] > A[2] || A[1] > B[3] || B[1] > A[3]) return false;
  const inside = (p, l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > p[1]) !== (l[j][1] > p[1]) && p[0] < (l[j][0] - l[i][0]) * (p[1] - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; }; if (a.some(p => inside(p, b)) || b.some(p => inside(p, a))) return true;
  const turn = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])), side = (l, i) => [l[i], l[(i + 1) % l.length]], near = (p, l) => l.some((_, i) => Math.hypot(...[0, 1].map(k => nearest(p, ...side(l, i))[k] - p[k])) <= room);
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) { const [p, q] = side(a, i), [r, s] = side(b, j); if (turn(p, q, r) !== turn(p, q, s) && turn(r, s, p) !== turn(r, s, q)) return true; } return room > 0 && (a.some(p => near(p, b)) || b.some(p => near(p, a)));
}
// The spot on the line from a to b that is nearest to p
export const nearest = (p, a, b) => { const u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * u + (p[1] - a[1]) * v) / (u * u + v * v || 1))); return [a[0] + u * t, a[1] + v * t]; };
