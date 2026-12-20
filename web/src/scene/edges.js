// The small parts that make a building hold up from close by: gutters and downpipes, the underside of eaves, door leaves with panels and a handle, and where rain leaves dirt.
// General rules only. Where a wall, a roof edge or a window is comes from the laser, the map or the photos; that these parts are there, and how they look, is usual for such a building, so they are marked invented.
import { INVENTED } from '../data/provenance.js';
import { roofAt, wallTop } from './styles.js';
import { box, frame } from './houseShapes.js';
import { PANE, STAIN } from '../render/rooms.js';

const PIPES = [[.035, .035, .04], [.06, .065, .07], [.55, .55, .52], [.2, .21, .22]], METAL = [.62, .56, .42];
const inside = (p, [x, y]) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
export const paneOf = (kind, use) => /office|government|civic|commercial|industrial|school|university|college|hospital|public/.test(use || '') ? PANE.office : kind === 'glass' || kind === 'tower' ? PANE.office : PANE.home;

// Dirt. f: the frame of a wall, strong: 0 new to 1 old. A foot follows the ground from z0 at one end to z1 at the other
export const stain = { sill: (K, f, a, e, v, deep, strong) => { if (deep > .12) K.stain.pane(f, a, e, v - deep, v, .006, [strong, 0, 0], STAIN.sill); },
  top: (K, f, a, e, v, deep, strong, w = .006) => { if (deep > .15 && e - a > .2) K.stain.pane(f, a, e, v - deep, v, w, [strong, 0, 0], STAIN.top); },
  foot: (K, f, a, e, z0, z1, high, strong, w) => { if (e - a < .12) return; const L = f.L, s = (z1 - z0) / L, lean = { L, at: (u, v, o) => { const p = f.at(u, v, o); p[2] += z0 + s * u; return p; } }; K.stain.pane(lean, a, e, -.04, high, w, [strong, 0, 0], STAIN.foot); } };

// Gutters along the low edges of a sloping roof, the underside where the roof stands out, and a downpipe for each front. edge: the outline of the roof, out: how far it stands out over the walls.
// h.pipes, filled by facade.js: the walls with a free strip for a pipe, as { f, u, lo }
export function eaves({ K, h, edge, out, trim, own, as, wood }) {
  const n = h.p.length, pipe = PIPES[own() * PIPES.length | 0], half = .06, done = []; let pipes = 0;
  as(INVENTED, INVENTED, () => {
    for (let i = 0; i < n; i++) {
      const p = h.p[i], q = h.p[(i + 1) % n], a = out ? edge[i] : p, b = out ? edge[(i + 1) % n] : q, l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (!h.walls[i] || l < .6) continue;
      const T = wallTop(h, a, b); if (out) for (let k = 1; k < T.length; k++) { const on = (s, e, t) => [s[0] + (e[0] - s[0]) * t, s[1] + (e[1] - s[1]) * t], [t0, z0] = T[k - 1], [t1, z1] = T[k]; K.plain.quad([...on(p, q, t0), z0 - .11], [...on(p, q, t1), z1 - .11], [...on(a, b, t1), z1 - .11], [...on(a, b, t0), z0 - .11], wood || trim.map(v => v * .8)); }
      const za = T[0][1], zb = T.at(-1)[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), f = frame(a, b, 0), m = f.at(L / 2, 0, -.6); if (T.length > 2 || Math.abs(za - zb) > .02 * L + .03) { if (!out && T.length >= 2) { /* a slanting edge of the roof: a board along it */ for (let k = 1; k < T.length; k++) { const [t0, z0] = T[k - 1], [t1, z1] = T[k], w = f.L; const s = [w * t0, w * t1]; K.trim2.quad(f.at(s[0], z0 - .16, .035), f.at(s[1], z1 - .16, .035), f.at(s[1], z1 + .05, .035), f.at(s[0], z0 + .05, .035), wood || trim); K.trim2.quad(f.at(s[0], z0 + .05, .035), f.at(s[1], z1 + .05, .035), f.at(s[1], z1 + .05, -.12), f.at(s[0], z0 + .05, -.12), wood || trim); K.trim2.quad(f.at(s[0], z0 - .16, 0), f.at(s[1], z1 - .16, 0), f.at(s[1], z1 - .16, .035), f.at(s[0], z0 - .16, .035), wood || trim); } } continue; }
      const z = Math.min(za, zb); if (!inside(h.p, m) || roofAt(h, m) < z + .07) continue; // water runs to this edge only if the roof rises behind it
      K.trim2.trough(f, 0, L, z - .09, z + .02, .01, .01 + 2 * half, pipe); if (!out) box(K.trim2, f, 0, L, z - .2, z - .09, 0, .025, trim);
      done.push({ i, z });
    }
    for (const g of (h.pipes || []).sort((a, b) => b.street - a.street)) { const e = done.find(d => d.i === g.i); if (!e || pipes >= 2) continue; pipes++; down(K, g.f, g.u, g.lo, e.z - .07, out, pipe, own, g.zero); }
  });
  return { gutters: done.length, pipes };
}
// One downpipe on a wall: from the gutter back to the wall, down, with a bracket for every 1.8 m and a shoe at the foot
export function down(K, f, u, lo, hi, out, c, own, zero = 0) {
  lo -= zero; hi -= zero; if (hi - lo < 1.8) return; const r = .042, w = .066, t = hi - Math.max(.12, out * .8); K.trim2.tube(f, u - r, u + r, lo + .12, t, w, w + 2 * r, c); if (out > .08) K.trim2.quad(f.at(u - r, t - .04, w + r), f.at(u + r, t - .04, w + r), f.at(u + r, hi, out + .06), f.at(u - r, hi, out + .06), c), K.trim2.quad(f.at(u - r, t + .05, w + r), f.at(u - r, t - .06, w + r), f.at(u - r, hi - .05, out + .06), f.at(u - r, hi + .05, out + .06), c), K.trim2.quad(f.at(u + r, t - .06, w + r), f.at(u + r, t + .05, w + r), f.at(u + r, hi + .05, out + .06), f.at(u + r, hi - .05, out + .06), c); else K.trim2.tube(f, u - r, u + r, t, hi, w, w + 2 * r, c);
  box(K.trim2, f, u - r * .9, u + r * .9, lo, lo + .12, w, w + .15, c); for (let v = lo + 1 + own() * .5; v < t - .3; v += 1.8) box(K.trim2, f, u - r - .02, u + r + .02, v, v + .05, 0, w, c); // the pipe stands clear of the base of the wall, its brackets reach back to it
}

// The leaf of a door between u - s and u + s: one of four usual kinds, with a letter plate and a handle. w: how far out its face lies
export function leaf(K, f, u, s, v0, v1, w, c, own, house) {
  const t = v1 - v0, kind = house ? own() * 4 | 0 : 2 + (own() * 2 | 0), wide = 2 * s, two = wide > 1.15, deep = c.map(v => v * .72), lift = c.map(v => Math.min(1, v * 1.35 + .012)), door = PANE.door; box(K.trim, f, u - s, u + s, v0, v1, w - .05, w, c);
  const leaves = two ? [[u - s, u - .012], [u + .012, u + s]] : [[u - s, u + s]]; if (two) box(K.trim2, f, u - .012, u + .012, v0, v1, w - .01, w + .004, deep);
  for (const [a, e] of leaves) { const W = e - a, b = Math.min(.12, W * .16), glass = (g0, g1, x0 = a + b, x1 = e - b) => { box(K.trim2, f, x0 - .025, x1 + .025, g0 - .025, g1 + .025, w, w + .012, lift); K.glass.pane(f, x0, x1, g0, g1, w + .016, [.5, .56, .62], door); }, panel = (g0, g1, x0, x1) => { box(K.trim2, f, x0, x1, g0, g1, w, w + .006, deep); box(K.trim2, f, x0 + .035, x1 - .035, g0 + .035, g1 - .035, w + .006, w + .018, lift); }, mid = (a + e) / 2, cols = W > .62 ? [[a + b, mid - .045], [mid + .045, e - b]] : [[a + b, e - b]];
    if (kind === 0) for (const [x0, x1] of cols) { panel(v0 + .2, v0 + t * .38, x0, x1); panel(v0 + t * .48, v1 - .14, x0, x1); } // four panels
    else if (kind === 1) for (const [x0, x1] of cols) { panel(v0 + .2, v0 + t * .4, x0, x1); glass(v0 + t * .5, v1 - .15, x0, x1); } // glass above, panels below
    else if (kind === 2) { panel(v0 + .18, v0 + t * .36, a + b, e - b); glass(v0 + t * .44, v1 - .14); } // one large pane
    else if (house) { for (let i = 1; i < 6; i++) box(K.trim2, f, a + W * i / 6 - .004, a + W * i / 6 + .004, v0 + .02, v1 - .02, w, w + .003, deep); glass(v0 + t * .68, v0 + t * .84, mid - .12, mid + .12); } // boards with a small window
    else glass(v0 + .12, v1 - .1);
  }
  const x = two ? u + .07 : u + s - .09; box(K.trim2, f, x - .018, x + .018, v0 + .95, v0 + 1.13, w, w + .018, METAL); box(K.trim2, f, x - .1, x + .012, v0 + 1.03, v0 + 1.055, w + .03, w + .055, METAL); if (house && !two) box(K.trim2, f, u - .13, u + .13, v0 + t * .43 - .025, v0 + t * .43 + .025, w, w + .02, METAL);
}

// Churches, halls and very high buildings: their walls have no holes (facade.js), but rain leaves dirt on them too, halls stand on a low base, and their roofs drain through pipes
export function weather({ K, h, W, front, kind, gF, H, drawn, groundAt, as, own }) {
  const worn = Math.max(.15, Math.min(1, h.year ? (2025 - h.year) / 90 : kind === 'church' ? .9 : drawn ? .4 : .6)) * (.75 + .5 * own()), shed = kind === 'shed'; h.pipes = [];
  as(INVENTED, INVENTED, () => W.forEach((w, i) => { if (!w.t || w.f.L < 1.2) return; const f = frame(w.p, w.q, gF), L = f.L, z = u => { const g = groundAt(...f.at(u, 0, .4).slice(0, 2)) - gF, m = w.g - gF; return Math.max(m - 1, Math.min(m + 1, g)); }, half = w === front ? shed ? Math.min(L * .6, H > 3.4 ? 4 : 2.5) / 2 + .1 : drawn ? 4.2 : 1.05 : 0, many = shed && w === front && L > 26; // the gate or the door
    for (const [a, e] of half && !many ? [[0, L / 2 - half], [L / 2 + half, L]] : many ? [] : [[0, L]]) { if (e - a < .3) continue; if (shed) box(K.trim2, f, a, e, w.g - gF - .5, w.g - gF + .3, 0, .04, [.3, .29, .27], 2); stain.foot(K, f, a, e, z(0), z(L), shed ? .6 : 1, worn, kind === 'church' ? .108 : shed ? .048 : .01); }
    const T = wallTop(h, w.p, w.q); if (T.length < 3 && Math.abs(T[0][1] - T.at(-1)[1]) < .1 && !drawn) stain.top(K, f, 0, L, T[0][1] - gF - (kind === 'church' ? .45 : .1), Math.min(1.3, H * .2), worn);
    if (!drawn && !h.low && L > 4) h.pipes.push({ i, f, u: own() < .5 ? .3 : L - .3, lo: w.g, zero: gF, street: +(w !== front) }); }));
}
