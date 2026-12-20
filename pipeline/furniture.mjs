// Things on roofs, only where the data shows them: chimneys and dormers are small raised bumps in the laser surface above the fitted roof, skylights are small dark,
// even patches in a sharp aerial photo of a sloping roof. Each becomes a simple shape in the form of the things on roofs of the 3D city models (plateau.mjs):
// [kind, middle x, y, half length, half width, direction, bottom, top, source]. Where the scan is too coarse or the roof too uneven to tell, nothing is added.
import { inside } from './region.mjs';

const mid = a => { const s = Float64Array.from(a).sort(); return s[s.length >> 1]; }, round = v => Math.round(v * 100) / 100;
// The height of the fitted roof of a house at a spot, or null for shapes that are not plain faces
export function roofZ(r, x, y) {
  if (r.k === 'flat') return r.z; if (r.k === 'plane') return r.z + r.gx * x + r.gy * y; if (r.k === 'gable') return r.r - r.s * Math.abs(x * r.nx + y * r.ny - r.v0);
  if (r.k === 'hip') return r.r - Math.max(r.s * Math.abs(x * r.nx + y * r.ny - r.v0), r.su * (Math.abs(x * r.ny - y * r.nx - r.u0) - r.hl)); return null;
}
const slopeOf = (r, x, y) => { const d = .5, a = roofZ(r, x + d, y), b = roofZ(r, x - d, y), c = roofZ(r, x, y + d), e = roofZ(r, x, y - d); return [(a - b) / (2 * d), (c - e) / (2 * d)]; };
// The box around some points along a direction: middle, half length, half width
function boxOf(pts, a) { const c = Math.cos(a), s = Math.sin(a), U = pts.map(p => p[0] * c + p[1] * s), V = pts.map(p => -p[0] * s + p[1] * c), u0 = Math.min(...U), u1 = Math.max(...U), v0 = Math.min(...V), v1 = Math.max(...V), u = (u0 + u1) / 2, v = (v0 + v1) / 2; return { x: u * c - v * s, y: u * s + v * c, l: (u1 - u0) / 2, w: (v1 - v0) / 2 }; }
const away = (x, y, p) => { let m = 1e9; p.forEach((a, i) => { const b = p[(i + 1) % p.length], ux = b[0] - a[0], uy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1))); m = Math.min(m, Math.hypot(x - a[0] - t * ux, y - a[1] - t * uy)); }); return m; };
const longest = p => { let l = 0, a = 0; p.forEach((q, i) => { const r = p[(i + 1) % p.length], d = Math.hypot(r[0] - q[0], r[1] - q[1]); if (d > l) { l = d; a = Math.atan2(r[1] - q[1], r[0] - q[0]); } }); return a; };

// houses: finished pieces. at(x, y): [surface, ground]; C: side of a cell; fine: how far apart the laser really measured. photo: { rgb(x, y) } of a sharp aerial photo, or null
export function roofThings(houses, { at, C, fine = C, photo = null, trees = [] }) {
  const count = { chimneys: 0, dormers: 0, skylights: 0, other: 0, roofs: 0 }; if (fine > 1.01) return count; // with one height per square metre or less, chimneys stay invisible
  for (const h of houses) {
    if (h.step || h.part || h.tower || h.boat || roofZ(h.roof, 0, 0) === null) continue; const xs = h.p.map(q => q[0]), ys = h.p.map(q => q[1]), nx = Math.ceil((Math.max(...xs) - Math.min(...xs)) / C), ny = Math.ceil((Math.max(...ys) - Math.min(...ys)) / C); if (nx * ny > 250000 || nx * ny < 16) continue;
    const x0 = Math.min(...xs), y0 = Math.min(...ys), res = new Float32Array(nx * ny).fill(NaN), X = i => x0 + (i + .5) * C, Y = j => y0 + (j + .5) * C, all = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = X(i), y = Y(j); if (!inside(x, y, h.p) || away(x, y, h.p) < .6) continue; const v = at(x, y); if (!v || isNaN(v[0])) continue; const d = v[0] - roofZ(h.roof, x, y); res[j * nx + i] = d; all.push(Math.abs(d)); }
    if (all.length < 12 || mid(all) > .22) continue; count.roofs++; // a roof that the plain face does not fit well enough cannot show its small things
    const [gx, gy] = slopeOf(h.roof, X(nx >> 1), Y(ny >> 1)), steep = Math.hypot(gx, gy), down = Math.atan2(-gy, -gx), model = !!h.rm, seen = new Uint8Array(nx * ny), bumps = [];
    for (let s = 0; s < res.length; s++) { if (seen[s] || !(res[s] >= .45)) continue; const g = [s]; seen[s] = 1; for (let k = 0; k < g.length; k++) { const c = g[k], i = c % nx; for (const q of [i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, c - nx, c + nx, i > 0 ? c - nx - 1 : -1, i < nx - 1 ? c + nx + 1 : -1, i > 0 ? c + nx - 1 : -1, i < nx - 1 ? c - nx + 1 : -1]) if (q >= 0 && q < res.length && !seen[q] && res[q] >= .45) { seen[q] = 1; g.push(q); } } bumps.push(g); }
    const things = [];
    for (const g of bumps) { // a tree that hangs over the roof is no chimney
      const A = g.length * C * C, tall = g.map(c => res[c]).sort((a, b) => a - b), top = tall[tall.length * .9 | 0], pts = g.map(c => [X(c % nx), Y(c / nx | 0)]), a = steep > .2 ? down : longest(h.p), b = boxOf(pts, a), l = b.l + C / 2, w = b.w + C / 2;
      if (top > 6 || Math.max(l, w) > 9 || trees.some(t => Math.hypot(t.x - b.x, t.y - b.y) < (t.r || 2) + 1)) continue; const base = Math.min(...pts.map(p => roofZ(h.roof, ...p))), peak = Math.max(...pts.map(p => roofZ(h.roof, ...p) + res[(Math.floor((p[1] - y0) / C)) * nx + Math.floor((p[0] - x0) / C)]));
      const fill = g.length * C * C / (4 * l * w), kind = A <= 3.5 && // on a flat roof a low small box is a vent or a fan more often than a chimney
         top >= .7 && top <= 3.5 && Math.max(l, w) <= 1.8 ? (steep <= .2 && top < 1.5 ? (A >= .8 ? 'vent' : null) : g.length > 1 || top >= 1 ? 'chimney' : null) : !model && steep > .35 && A >= 2 && A <= 30 && fill > .45 && top <= 3.5 && Math.min(l, w) >= .6 && Math.max(l, w) / Math.min(l, w) <= 4 ? 'dormer' : !model && steep <= .2 && A > 3.5 && A <= 60 && fill > .5 && top >= .8 ? 'other' : null;
      if (!kind) continue; things.push([kind, round(b.x), round(b.y), round(l), round(w), +a.toFixed(3), round(base - (kind === 'chimney' ? .3 : .05)), round(peak), 'laser']); count[kind === 'other' || kind === 'vent' ? 'other' : kind + 's']++;
    }
    // skylights: dark, even, small rectangles on a sloping roof, away from the bumps whose shadows would look the same
    if (photo && steep > .35) {
      const S = .25, mx = Math.ceil((Math.max(...xs) - x0) / S), my = Math.ceil((Math.max(...ys) - y0) / S), L = new Float32Array(mx * my).fill(NaN), lum = []; for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) { const x = x0 + (i + .5) * S, y = y0 + (j + .5) * S; if (!inside(x, y, h.p) || away(x, y, h.p) < .8 || things.some(t => Math.hypot(t[1] - x, t[2] - y) < Math.max(t[3], t[4]) + 1.5)) continue; const [r, gr, bl] = photo.rgb(x, y), v = .3 * r + .55 * gr + .15 * bl; L[j * mx + i] = v; lum.push(v); }
      if (lum.length > 60) { const m = mid(lum), spread = mid(lum.map(v => Math.abs(v - m))), dark = v => v < m * .55 && v < m - 4 * spread, done = new Uint8Array(L.length);
        for (let s = 0; s < L.length; s++) { if (done[s] || !dark(L[s])) continue; const g = [s]; done[s] = 1; for (let k = 0; k < g.length; k++) { const c = g[k], i = c % mx; for (const q of [i > 0 ? c - 1 : -1, i < mx - 1 ? c + 1 : -1, c - mx, c + mx]) if (q >= 0 && q < L.length && !done[q] && dark(L[q])) { done[q] = 1; g.push(q); } }
          const A = g.length * S * S; if (A < .4 || A > 3) continue; const pts = g.map(c => [x0 + (c % mx + .5) * S, y0 + ((c / mx | 0) + .5) * S]), b = boxOf(pts, down), l = b.l + S / 2, w = b.w + S / 2; if (g.length * S * S / (4 * l * w) < .6 || Math.max(l, w) / Math.min(l, w) > 3) continue;
          things.push(['skylight', round(b.x), round(b.y), round(l), round(w), +down.toFixed(3), round(roofZ(h.roof, b.x, b.y)), round(roofZ(h.roof, b.x, b.y) + .08), 'aerial']); count.skylights++; }
      }
    }
    if (things.length) h.gear = [...(h.gear || []), ...things]; h.looked = 1; // the roof was looked at: no made-up chimney goes on it
  }
  return count;
}
