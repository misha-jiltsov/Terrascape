// Two things the laser sees at ground level that a map outline hides.
// 1. Gaps: one outline on the map often covers several buildings with an alley, a passage or a light well between them. Where the laser sees open ground at least
//    WIDE m across running through an outline, the outline is cut there, and each side becomes a building of its own with its own height and roof.
// 2. Light wells: where the ground right along a front lies at least DROP m below the street a few metres out, that is a sunken area before a basement.
//    It gets a railing on its open sides at street level. Both are marked as worked out from the laser; nothing is added where the laser does not show it.
import { inside, signedArea } from './region.mjs';
import { slice } from './faces.mjs';
import { fitRoof } from './roofs.mjs';

const WIDE = 2, OPEN = 1, HIGH = 2, DROP = 1.5, size = p => Math.abs(signedArea(p)), round = v => Math.round(v * 1e4) / 1e4, mid = a => { const s = [...a].sort((p, q) => p - q); return s[s.length >> 1]; };
const directions = p => { const t = []; p.forEach((q, i) => { const r = p[(i + 1) % p.length], l = Math.hypot(r[0] - q[0], r[1] - q[1]), a = ((Math.atan2(r[1] - q[1], r[0] - q[0]) % Math.PI) + Math.PI) % Math.PI; const o = t.find(o => Math.min(Math.abs(o.a - a), Math.PI - Math.abs(o.a - a)) < .1); if (o) o.l += l; else t.push({ a, l }); }); return t.sort((a, b) => b.l - a.l); };

// The cells of one outline: 0 outside, 1 open ground, 2 something standing (a roof), 3 not known or in between
function cellsOf(p, at, C) {
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]), x0 = Math.min(...xs) - C, y0 = Math.min(...ys) - C, nx = Math.ceil((Math.max(...xs) - x0) / C) + 2, ny = Math.ceil((Math.max(...ys) - y0) / C) + 2, k = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + .5) * C, y = y0 + (j + .5) * C; if (!inside(x, y, p)) continue; const v = at(x, y), d = v ? v[0] - v[1] : NaN; k[j * nx + i] = d < OPEN ? 1 : d >= HIGH ? 2 : 3; }
  return { k, nx, ny, x0, y0, X: i => x0 + (i + .5) * C, Y: j => y0 + (j + .5) * C };
}
// Groups of cells that touch along a side. keep(c): which cells count
function groups(n, nx, keep) {
  const of = new Int32Array(n).fill(-1), list = []; for (let s = 0; s < n; s++) { if (of[s] >= 0 || !keep(s)) continue; const g = [s]; of[s] = list.length; for (let k = 0; k < g.length; k++) { const c = g[k], i = c % nx; for (const q of [i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, c - nx, c + nx]) if (q >= 0 && q < n && of[q] < 0 && keep(q)) { of[q] = list.length; g.push(q); } } list.push(g); }
  return { of, list };
}

// Cells at the edge of a gap hold part of a roof, so the open cells of a gap are about one cell narrower than the gap itself: both tests below allow for that.
// The gaps of WIDE m or more inside one outline that divide what stands there in two or more. Answers [{ cells, a, u, lo, hi }] in the frame of R
function gapsIn(R, C) {
  const { k, nx, ny } = R, n = nx * ny, r = Math.max(0, Math.round(WIDE / 2 / C - .01) - 1), core = new Uint8Array(n), gap = new Uint8Array(n);
  // open cells with open ground all around within r: the middle of a wide gap. Then grown back by r over open cells: the whole gap, but no narrow strips along walls
  for (let j = r; j < ny - r; j++) for (let i = r; i < nx - r; i++) { const c = j * nx + i; if (k[c] !== 1) continue; let all = true; for (let b = -r; b <= r && all; b++) for (let a = -r; a <= r; a++) if (a * a + b * b <= r * r + r && k[c + b * nx + a] !== 1) { all = false; break; } if (all) core[c] = 1; }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const c = j * nx + i; if (!core[c]) continue; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const q = c + b * nx + a; if (a * a + b * b <= r * r + r && j + b >= 0 && j + b < ny && i + a >= 0 && i + a < nx && k[q] === 1) gap[q] = 1; } }
  const rest = groups(n, nx, c => k[c] && !gap[c]), big = rest.list.filter(g => g.filter(c => k[c] === 2).length * C * C >= 15); if (big.length < 2) return [];
  const out = []; for (const g of groups(n, nx, c => gap[c]).list) {
    if (g.length * C * C < 6) continue; const pts = g.map(c => [R.X(c % nx), R.Y(c / nx | 0)]), m = [0, 1].map(d => pts.reduce((s, q) => s + q[d], 0) / pts.length);
    let xx = 0, xy = 0, yy = 0; for (const [x, y] of pts) { xx += (x - m[0]) ** 2; xy += (x - m[0]) * (y - m[1]); yy += (y - m[1]) ** 2; } const a = .5 * Math.atan2(2 * xy, xx - yy); out.push({ cells: g, m, a });
  }
  return out;
}

// Cuts the outline of h along each gap. Answers the new outlines with the cells that lie in them, or null
function cutAtGaps(h, R, C) {
  const gaps = gapsIn(R, C); if (!gaps.length) return null; const ways = directions(h.p).slice(0, 4).map(t => t.a); let pieces = [h.p];
  for (const g of gaps) {
    let a = g.a; for (const w of ways) { const d = Math.abs(((a - w) % Math.PI + Math.PI * 1.5) % Math.PI - Math.PI / 2); if (d < .26) { a = w; break; } } // a gap runs along the walls when it nearly does
    const u = [Math.cos(a), Math.sin(a)], side = g.cells.map(c => -(R.X(c % R.nx) - g.m[0]) * u[1] + (R.Y(c / R.nx | 0) - g.m[1]) * u[0]).sort((p, q) => p - q), along = g.cells.map(c => (R.X(c % R.nx) - g.m[0]) * u[0] + (R.Y(c / R.nx | 0) - g.m[1]) * u[1]).sort((p, q) => p - q);
    const lo = side[side.length * .05 | 0] - C / 2, hi = side[side.length * .95 | 0] + C / 2, long = along.at(-1) - along[0]; if (hi - lo < Math.max(1.5, WIDE - C) || long < (hi - lo) * 1.5) continue; // a wide yard is not a gap
    const line = t => [g.m[0] - u[1] * t, g.m[1] + u[0] * t], next = []; let ok = true;
    for (const p of pieces) { let parts = [p]; for (const t of [lo, hi]) parts = parts.flatMap(q => slice(q, line(t), u) || [q]); next.push(...parts.filter(q => size(q) > .5)); }
    // each piece holds one side or the gap, never both: otherwise the line also crosses rooms that the gap does not reach, and the outline stays whole
    const inGap = new Set(g.cells); for (const q of next) { let gap = 0, high = 0; for (let c = 0; c < R.k.length; c++) if (R.k[c] && inside(R.X(c % R.nx), R.Y(c / R.nx | 0), q)) { if (inGap.has(c)) gap++; else if (R.k[c] === 2) high++; } q.gap = gap * C * C; q.high = high * C * C; if (gap > Math.max(2 / C / C, g.cells.length * .15) && high * C * C > 12 && high > gap * .5) ok = false; }
    if (ok && next.filter(q => q.high > 12).length > pieces.filter(q => (q.high ?? 99) > 12).length) pieces = next;
  }
  const kept = pieces.filter(q => q.high > 12), open = pieces.filter(q => q.gap > q.high); return kept.length > 1 ? { kept, open } : null;
}

// houses: from recognise(). at(x, y): [surface, ground] or null. C: side of a cell. Answers the houses with every split outline replaced by its parts
export function splitAtGaps(houses, { at, C }) {
  const out = [], count = { split: 0, parts: 0, open: 0 };
  for (const h of houses) {
    if (h.step || h.low || h.part || h.how || h.steps || h.tower || /^(slope|rings)$/.test(h.roof.k) || size(h.p) < 60 || size(h.p) > 60000) { out.push(h); continue; }
    const R = cellsOf(h.p, at, C), cut = cutAtGaps(h, R, C); if (!cut) { out.push(h); continue; } count.split++; count.open += Math.round(cut.open.reduce((s, q) => s + size(q), 0)); const n = h.p.length;
    cut.kept.forEach((q, k) => {
      const p = q.map(v => v.map(w => +w.toFixed(2))), walls = p.map((a, i) => { const b = p[(i + 1) % p.length], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; for (let j = 0; j < n; j++) { const c = h.p[j], d = h.p[(j + 1) % n], l = Math.hypot(d[0] - c[0], d[1] - c[1]) || 1, t = ((x - c[0]) * (d[0] - c[0]) + (y - c[1]) * (d[1] - c[1])) / l; if (t > -.05 && t < l + .05 && Math.abs((x - c[0]) * (d[1] - c[1]) - (y - c[1]) * (d[0] - c[0])) / l < .06) return h.walls[j]; } return 1; });
      const pts = []; for (let c = 0; c < R.k.length; c++) if (R.k[c] === 2) { const x = R.X(c % R.nx), y = R.Y(c / R.nx | 0); if (inside(x, y, p)) pts.push([x, y, at(x, y)[0]]); }
      const best = directions(p)[0].a, roof = Object.fromEntries(Object.entries(fitRoof(pts, best)).map(([k, v]) => [k, typeof v === 'number' ? round(v) : v]));
      count.parts++; out.push({ ...h, id: k ? (h.id + k * 6151) % 2147483647 : h.id, p, walls, roof, gap: 1, door: undefined });
    });
  }
  return { houses: out, count };
}

// Sunken areas along the fronts of houses. Answers how many; each house that has one gets .wells: [{ p: four corners, top, depth }] and railings in .gear
export function lightWells(houses, { at, C, inHouse }) {
  const count = { wells: 0, length: 0 }, tally = { blocked: 0, farOff: 0, seen: 0, dip: 0, deep: 0 }, open = (x, y, any) => { const v = at(x, y); return v && (any || v[0] - v[1] < .5) && !inHouse(x, y) ? (any ? v[1] : Math.min(v[0], v[1])) : NaN; }; // the bare ground; right by the front nothing may stand over it, further out cars and trees may
  for (const h of houses) {
    if (h.step || h.low || h.part || h.boat) continue; const ccw = signedArea(h.p) > 0, wells = [];
    h.p.forEach((a, i) => {
      if (!h.walls[i]) return; const b = h.p[(i + 1) % h.p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 2.5) return; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], o = ccw ? [u[1], -u[0]] : [-u[1], u[0]]; // o points out of the house
      const run = []; for (let t = .5; t <= L - .5; t += Math.max(.5, C)) {
        const P = d => [a[0] + u[0] * t + o[0] * d, a[1] + u[1] * t + o[1] * d], near = [.4, .8, 1.2].map(d => open(...P(d))).filter(v => !isNaN(v)), far = [4, 5, 6, 7, 8].map(d => open(...P(d), 1)).filter(v => !isNaN(v)).slice(0, 3);
        if (near.length < (C > .75 ? 1 : 2) || far.length < 2) { tally.blocked++; if (far.length < 2) tally.farOff++; run.push(null); continue; } tally.seen++; const street = mid(far), low = Math.max(...near), drop = street - low; if (Math.max(...far) - Math.min(...far) > .6) { tally.sloped = (tally.sloped || 0) + 1; run.push(null); continue; } /* on a slope the ground further out says nothing about the street level here */ if (drop > .7) tally.dip++; if (process.env.RP_DEBUG) (tally.h ||= {})[Math.round(drop * 2) / 2] = (tally.h[Math.round(drop * 2) / 2] || 0) + 1; if (drop < DROP || drop > 4) { run.push(null); continue; } tally.deep++;
        let w = 1.2; for (let d = 1.6; d <= 3.2; d += .4) { const v = open(...P(d)); if (isNaN(v) || street - v < DROP * .8) break; w = d; } run.push({ t, street, low, w });
      }
      // stretches of at least 1.5 m, with a gap of one sample allowed
      let s = null; const close = e => { if (s && e.t1 - s.t0 >= 1.5) { const list = s.list, t0 = s.t0 - .25, t1 = e.t1 + .25, w = mid(list.map(q => q.w)) + .1, top = mid(list.map(q => q.street)), depth = top - mid(list.map(q => q.low)), c = (t, d) => [+(a[0] + u[0] * t + o[0] * d).toFixed(2), +(a[1] + u[1] * t + o[1] * d).toFixed(2)];
        wells.push({ p: [c(t0, 0), c(t1, 0), c(t1, w), c(t0, w)], top: round(top), depth: +depth.toFixed(2) }); const mm = (t, d) => c(t, d), dir = Math.atan2(u[1], u[0]), rail = (m, l, d) => ['railing', ...m, +l.toFixed(2), .03, +d.toFixed(3), round(top), round(top + 1), 'laser'];
        (h.gear ||= []).push(rail(mm((t0 + t1) / 2, w), (t1 - t0) / 2, dir), rail(mm(t0, w / 2), w / 2, dir + Math.PI / 2), rail(mm(t1, w / 2), w / 2, dir + Math.PI / 2)); count.length += t1 - t0; } s = null; };
      run.forEach((q, k) => { if (q) { if (!s) s = { t0: q.t, list: [] }; s.list.push(q); s.t1 = q.t; s.miss = 0; } else if (s && ++s.miss > 1) close({ t1: s.t1 }); }); if (s) close({ t1: s.t1 });
    });
    if (wells.length) { h.wells = wells; count.wells += wells.length; }
  }
  count.length = Math.round(count.length); if (process.env.RP_DEBUG) console.log('light wells, samples:', JSON.stringify(tally)); return count;
}
