// Shapes one square of street: carriageway, raised pavements with their kerbs, driveways, paths, car parks, traffic islands, the lines painted on them, steps, courts, pools and ponds, walls and fences.
// Runs in a worker. The edges are found on a grid of half a metre; between its points they run straight, so corners stay round and kerbs stay sharp.
import * as THREE from '../../three.module.js';
import { clamp } from '../core/util.js';
import { S, KERB, liftAt, edgeOf, readStreets } from '../data/streets.js';
import { wellEdge } from '../data/wells.js';

export const TILE = 64; const STEP = .5, n = TILE / STEP, B = 4, W = n + 1;
// Collects corners and triangles. look: kind of surface, distance to the edge, and two lengths for patterns
class Mesh3 {
  P = []; N = []; L = []; T = []; V = []; I = [];
  add(x, y, z, nx, ny, nz, look, tint, prov) { this.P.push(x, z, -y); this.N.push(nx * 127, nz * 127, -ny * 127); this.L.push(look[0], look[1], look[2] || 0, look[3] || 0); this.T.push(tint[0], tint[1], tint[2]); this.V.push(prov[0], prov[1]); return this.P.length / 3 - 1; }
  tri(a, b, c) { this.I.push(a, b, c); }
  // Four corners, counter-clockwise as seen from outside
  quad(p, nm, looks, tint, prov) { const q = p.map((v, i) => this.add(...v, ...nm, Array.isArray(looks[0]) ? looks[i] : looks, tint, prov)); this.I.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
  box(c, u, l, w, z0, z1, look, tint, prov, top = look) { const v = [-u[1], u[0]], at = (s, t, z) => [c[0] + u[0] * s * l / 2 + v[0] * t * w / 2, c[1] + u[1] * s * l / 2 + v[1] * t * w / 2, z], L = (a, b) => (look.length > 2 ? look : [look[0], look[1], a, b]); for (const [s, t, m] of [[1, 0, w], [-1, 0, w], [0, 1, l], [0, -1, l]]) { const nm = s ? [u[0] * s, u[1] * s, 0] : [v[0] * t, v[1] * t, 0], a = s ? [s, -s] : [t, t], b = s ? [s, s] : [-t, t]; this.quad([at(a[0], a[1], z0), at(b[0], b[1], z0), at(b[0], b[1], z1), at(a[0], a[1], z1)], nm, [L(0, 0), L(m, 0), L(m, z1 - z0), L(0, z1 - z0)], tint, prov); } this.quad([at(-1, -1, z1), at(1, -1, z1), at(1, 1, z1), at(-1, 1, z1)], [0, 0, 1], top, tint, prov); }
  done(hand) { if (!this.I.length) return null; const count = this.P.length / 3, r = { p: new Float32Array(this.P), n: new Int8Array(this.N), l: new Float32Array(this.L), t: new Uint8Array(this.T), v: new Uint8Array(this.V), i: count > 65535 ? new Uint32Array(this.I) : new Uint16Array(this.I) }; for (const k in r) hand.push(r[k].buffer); return r; }
}
const GREY = [128, 128, 128];

// given: the details, the smoothed ground and everything laid out by scene/streets.js
export function createStreetShaper({ details, base, N, C, HALF, extra, marks, steps, wells = [], flats, fences }) {
  const st = readStreets(details), kerb = KERB[st.land], height = (x, y) => { const u = clamp((x + HALF) / C - .5, 0, N - 1.001), v = clamp((y + HALF) / C - .5, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * N + i; return (base[o] * (1 - a) + base[o + 1] * a) * (1 - b) + (base[o + N] * (1 - a) + base[o + N + 1] * a) * b; };
  const sort = list => { const m = new Map(); for (const o of list) { const k = Math.floor(o.x / TILE) * 100003 + Math.floor(o.y / TILE); (m.get(k) || m.set(k, []).get(k)).push(o); } return m; }, mid = (a, b) => ({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }), M = sort(marks.map(m => ({ ...m, ...mid(m.a, m.b) }))), ST = sort(steps.map(s => ({ ...s, ...mid(s.p[0], s.p.at(-1)) }))), FL = sort(flats.map(f => ({ ...f, x: f.c[0], y: f.c[1] }))), FE = sort(fences.map(f => ({ ...f, ...mid(f.a, f.b) })));
  // extra: land from world-wide heights is drawn coarser than it is known, so streets lie a little higher there

  // the kerbs round car parks, in pieces of about a metre, by square
  const KB = new Map(); for (const park of st.areas) { if (park.k !== 'parking') continue; const p = park.p, turn = Math.sign(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0)) || 1, ring = turn > 0 ? p : [...p].reverse(), all = []; let shut = true, gate = [1e9];
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .3) return; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], m = Math.max(1, Math.round(l / 1.2)), at = t => [a[0] + u[0] * l * t, a[1] + u[1] * l * t], free = []; for (let j = 0; j < m; j++) { const c = at((j + .5) / m), o = { ...st.at(c[0] + u[1] * .4, c[1] - u[0] * .4) }, q = st.at(c[0] - u[1] * .3, c[1] + u[0] * .3) /* it answers with one and the same object each time */; const yes = Math.min(o.R, o.P, o.V, o.F) > .3 && !(o.A < 0) && Math.min(q.R, q.P, q.V, q.F) > .1; free.push(yes); if (!yes) shut = false; const far = Math.min(o.R, o.V); if (far < gate[0]) gate = [far, c]; }
      free.forEach((yes, j) => { if (!yes) return; const c = at((j + .5) / m), key = Math.floor(c[0] / TILE) * 100003 + Math.floor(c[1] / TILE); all.push({ key, c, a: at(j / m), b: at((j + 1) / m), u, ends: [!free[j - 1], !free[j + 1]] }); }); });
    for (const q of all) { if (shut && gate[1] && Math.hypot(q.c[0] - gate[1][0], q.c[1] - gate[1][1]) < 2.8) continue; (KB.get(q.key) || KB.set(q.key, []).get(q.key)).push(q); } } // nobody drives over a kerb into a car park: where the map shows no way in, it is open nearest to the street
  // streets and pavements lie on the ground evened over 2 m, so that the bumps of a laser scan (bins, cars, hedges cut off) do not warp them
  const even = (x, y) => (height(x, y) * 4 + height(x + 2, y) + height(x - 2, y) + height(x, y + 2) + height(x, y - 2) + height(x + 1.4, y + 1.4) + height(x - 1.4, y - 1.4) + height(x + 1.4, y - 1.4) + height(x - 1.4, y + 1.4)) / 12;
  return function shape(tx, ty, hand) {
    const x0 = tx * TILE, y0 = ty * TILE, k = tx * 100003 + ty, g = new Mesh3(), paint = new Mesh3(), fence = new Mesh3(), F = {}; let any = false;
    for (let j = 0; j < TILE / 16 && !any; j++) for (let i = 0; i < TILE / 16; i++) if (st.cells.has((tx * 4 + i) * 100003 + ty * 4 + j)) { any = true; break; }
    const open = wells.filter(w => Math.abs(w.c[0] - x0 - TILE / 2) < TILE / 2 + w.l + w.w && Math.abs(w.c[1] - y0 - TILE / 2) < TILE / 2 + w.l + w.w), cut = new Float32Array(W * W).fill(-1e9); for (const w of open) for (let o = 0; o < W * W; o++) cut[o] = Math.max(cut[o], -wellEdge(w, x0 + (o % W) * STEP, y0 + (o / W | 0) * STEP));
    if (any) {
      for (const f of ['R', 'P', 'V', 'F', 'I', 'A', 'R2', 'V2', 'F2']) F[f] = new Float32Array(W * W); const road = new Array(W * W), path = new Array(W * W), area = new Array(W * W), drive = new Array(W * W), others = { R: new Array(W * W), V: new Array(W * W), F: new Array(W * W) }, Z = new Float32Array(W * W), K = new Float32Array(W * W), H = new Float32Array(W * W), UX = new Float32Array(W * W), UY = new Float32Array(W * W);
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const o = j * W + i, x = x0 + i * STEP + (i === n ? -1e-6 : 0), y = y0 + j * STEP + (j === n ? -1e-6 : 0), q = st.at(x, y); for (const f in F) F[f][o] = q[f]; road[o] = q.road; path[o] = q.path; area[o] = q.area; drive[o] = q.drive; UX[o] = q.ux; UY[o] = q.uy; others.R[o] = q.road2; others.V[o] = q.drive2; others.F[o] = q.path2; if (Math.min(q.R, q.P, q.V, q.F, q.I, q.A) < 1) { Z[o] = even(x, y) + extra; if (q.P < 1) K[o] = st.kerbAt(x, y, q); if (q.R < 1) H[o] = st.humpAt(x, y); } }
      // One layer: the part of the square where f is below zero. skirt: height of the side that closes the layer at its edge
      const layer = (f, lift, style, skirt) => {
        const v = new Float32Array(W * W); let some = false; for (let o = 0; o < W * W; o++) { v[o] = open.length ? Math.max(f(o), cut[o]) : f(o); if (v[o] < 0) some = true; } if (!some) return;
        const corner = (i, j, r = j * W + i) => { const o = j * W + i, s = style(o), X = x0 + i * STEP, Y = y0 + j * STEP; return g.add(X, Y, Z[o] + lift(o), ...slope(i, j), [s.k, v[o], ...lay(r, X, Y)], s.t || GREY, s.v); };
        for (let J = 0; J < n; J += B) for (let I = 0; I < n; I += B) {
          let whole = true, none = true; for (let j = J; j <= J + B; j++) for (let i = I; i <= I + B; i++) v[j * W + i] < 0 ? none = false : whole = false; if (none) continue;
          // all four corners must be alike, or a change of height inside the block would be lost
          if (whole) { const p = Z[J * W + I], q = Z[J * W + I + B], r = Z[(J + B) * W + I], s = Z[(J + B) * W + I + B]; for (let j = 0; j <= B && whole; j++) for (let i = 0; i <= B; i++) { const u = i / B, v = j / B; if (Math.abs(Z[(J + j) * W + I + i] - (p * (1 - u) + q * u) * (1 - v) - (r * (1 - u) + s * u) * v) > .02) { whole = false; break; } } } // a step between two streets stays sharp
          if (whole) { const a = lift(J * W + I); for (let j = J; j <= J + B && whole; j++) for (let i = I; i <= I + B; i++) if (Math.abs(lift(j * W + i) - a) > .004 || style(j * W + i).k !== style(J * W + I).k || Math.abs(UX[j * W + i] - UX[J * W + I]) + Math.abs(UY[j * W + i] - UY[J * W + I]) > .001) { whole = false; break; } }
          if (whole) { const r = J * W + I, a = corner(I, J, r), b = corner(I + B, J, r), c = corner(I + B, J + B, r), d = corner(I, J + B, r); g.tri(a, b, c); g.tri(a, c, d); continue; }
          for (let j = J; j < J + B; j++) for (let i = I; i < I + B; i++) {
            const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], val = c.map(([a, b]) => v[b * W + a]); if (val.every(q => q >= 0)) continue; const poly = []; let cut = null;
            for (let e = 0; e < 4; e++) { const a = c[e], b = c[(e + 1) % 4], p = val[e], q = val[(e + 1) % 4]; if (p < 0) poly.push(corner(...a, j * W + i)); if (p < 0 !== q < 0) { const t = p / (p - q), oa = a[1] * W + a[0], ob = b[1] * W + b[0], inn = p < 0 ? oa : ob, s = style(inn), X = x0 + (a[0] + (b[0] - a[0]) * t) * STEP, Y = y0 + (a[1] + (b[1] - a[1]) * t) * STEP, z = Z[oa] + (Z[ob] - Z[oa]) * t, l = lift(inn), id = g.add(X, Y, z + l, 0, 0, 1, [s.k, 0, ...lay(j * W + i, X, Y)], s.t || GREY, s.v); poly.push(id); cut ||= []; cut.push([X, Y, z + l, p < 0 ? 0 : 1, s]); } }
            for (let e = 2; e < poly.length; e++) g.tri(poly[0], poly[e - 1], poly[e]);
            if (skirt && cut?.length === 2) { let [a, b] = cut; if (a[3]) [a, b] = [b, a]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, s = a[4]; g.quad([[b[0], b[1], b[2]], [a[0], a[1], a[2]], [a[0], a[1], a[2] - skirt], [b[0], b[1], b[2] - skirt]], [dy / l, -dx / l, 0], [S.kerb, 1], s.t || GREY, s.v); }
          }
        }
      }, lay = (o, X, Y) => UX[o] || UY[o] ? [X * UX[o] + Y * UY[o] + 1e-3, Y * UX[o] - X * UY[o]] : [0, 0] /* paving runs along the street and across it; one direction for each piece, or the joints would bend */, slope = (i, j) => { const a = Math.max(0, i - 1), b = Math.min(n, i + 1), c = Math.max(0, j - 1), d = Math.min(n, j + 1), o = j * W, p = Z[o + a], q = Z[o + b], r = Z[c * W + i], s = Z[d * W + i]; if (!p || !q || !r || !s) return [0, 0, 1]; const u = -(q - p) / ((b - a) * STEP), w = -(s - r) / ((d - c) * STEP), l = Math.hypot(u, w, 1); return [u / l, w / l, 1 / l]; };
      const memo = new Map(), kind = (k, v, t) => { const q = `${k},${v},${t}`; return memo.get(q) || memo.set(q, { k, v, t }).get(q); }, own = { [S.brick]: 1 }, REDDISH = [165, 78, 62];
      // where the edge of a pavement jumps, at the end of one street and the start of another, the jump is rounded off, or it would show as steps of half a metre
      { const p = F.P, q = p.slice(), hold = v => clamp(v, -.8, .8); for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) { const o = j * W + i; if (Math.max(Math.abs(p[o] - p[o + 1]), Math.abs(p[o] - p[o - 1]), Math.abs(p[o] - p[o + W]), Math.abs(p[o] - p[o - W])) < 1.1 || Math.min(p[o], p[o + 1], p[o - 1], p[o + W], p[o - W]) > 0) continue; let s = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) s += hold(p[o + b * W + a]) * (2 - Math.abs(a)) * (2 - Math.abs(b)); q[o] = s / 16; } F.P = q; }
      const R = F.R, P = F.P, V = F.V;
      // Under all paving lies one plain layer. Where two kinds of paving only just touch, or their triangles leave a hair between them, this shows and not the sky
      layer(o => Math.min(R[o], P[o], V[o], F.F[o], F.A[o], F.I[o]) + .12, () => -.05, () => kind(S.asphalt, [1, 3]));
      // one layer for each kind of surface, so that the line between two kinds is as sharp as any other edge
      const each = (f, ways, shape, lift, style) => { const second = others[f], d1 = F[f], d2 = F[f + '2'], kinds = new Set(); for (let o = 0; o < W * W; o++) { if (d1[o] < 1 && ways[o]) kinds.add(ways[o].surface); } for (const k of kinds) layer(o => { const a = ways[o]?.surface === k, b = second[o]?.surface === k, mine = a ? d1[o] : b ? d2[o] : 99, not = a ? d2[o] : d1[o]; return Math.max(shape(o, mine), mine - not); }, lift, o => style(ways[o]?.surface === k ? ways[o] : second[o]?.surface === k ? second[o] : { surface: k })); };
      each('R', road, (o, d) => d, o => .04 + H[o], r => kind(r.surface, r.from ? [1, r.s ? 1 : 3] : [0, 1]));
      layer(o => F.I[o] < 0 ? 1 : Math.max(P[o], -R[o]), o => .05 + (kerb - .01) * K[o], o => kind(st.walk, road[o]?.guess ? [3, 3] : [1, 3]), kerb + .3);
      const mound = o => .04 + kerb + .3 * clamp((R[o] - .4) / 5); layer(o => Math.max(F.I[o], -R[o], R[o] - .35), mound, () => kind(S.kerb, [1, 3]), kerb + .3); layer(o => Math.max(F.I[o], .35 - R[o]), mound, () => kind(S.grass, [1, 3]));
      each('V', drive, (o, d) => Math.max(d, -Math.min(R[o], P[o])), () => .05, r => kind(r.surface, [1, r.s ? 1 : 3]));
      { const kinds = new Set(); for (let o = 0; o < W * W; o++) if (F.A[o] < 1 && area[o]) kinds.add(area[o].surface ?? 0); for (const k of kinds) layer(o => (area[o]?.surface ?? 0) === k ? Math.max(F.A[o], -Math.min(R[o], P[o], V[o])) : STEP / 2, () => .045, o => kind(k, [0, area[o]?.s ? 1 : 3])); }
      each('F', path, (o, d) => Math.max(d, -Math.min(R[o], P[o], V[o], F.A[o])), () => .05, r => kind(r.surface, [1, r.s ? 1 : 3], r.red ? REDDISH : undefined));
    }
    // ---------- painted lines, a little above the surface, in pieces short enough to follow it
    for (const m of M.get(k) || []) {
      if (m.disc) { const [X, Y] = m.a, R = m.disc, n = 36, z = (x, y) => { const q = liftAt(st, x, y); return even(x, y) + extra + (q === q ? q : .05) + .01; }, ring = [1, .9, .6, .3].map(f => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, x = X + Math.cos(a) * R * f, y = Y + Math.sin(a) * R * f, up = .07 * (1 - f * f); return paint.add(x, y, z(x, y) + up, Math.cos(a) * .1 * f, Math.sin(a) * .1 * f, .99, [S.paint, 1], m.c, [m.from, m.from]); })), top = paint.add(X, Y, z(X, Y) + .07, 0, 0, 1, [S.paint, 1], m.c, [m.from, m.from]); for (let i = 0; i < n; i++) { const e = (i + 1) % n; for (let r = 0; r < 3; r++) { paint.tri(ring[r][i], ring[r][e], ring[r + 1][e]); paint.tri(ring[r][i], ring[r + 1][e], ring[r + 1][i]); } paint.tri(ring[3][i], ring[3][e], top); } continue; }
      const l = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]) || 1, u = [(m.b[0] - m.a[0]) / l, (m.b[1] - m.a[1]) / l], v = [-u[1] * m.w / 2, u[0] * m.w / 2], cuts = Math.max(1, Math.ceil(l / 2)), z = (x, y) => { const q = liftAt(st, x, y); return even(x, y) + extra + (q === q ? q : .05) + .008; }; for (let i = 0; i < cuts; i++) { const a = [m.a[0] + u[0] * l * i / cuts, m.a[1] + u[1] * l * i / cuts], b = [m.a[0] + u[0] * l * (i + 1) / cuts, m.a[1] + u[1] * l * (i + 1) / cuts], p = [[a[0] - v[0], a[1] - v[1]], [b[0] - v[0], b[1] - v[1]], [b[0] + v[0], b[1] + v[1]], [a[0] + v[0], a[1] + v[1]]]; paint.quad(p.map(q => [...q, z(...q)]), [0, 0, 1], [S.paint, 1], m.c, [m.from, m.from]); } }
    // ---------- a kerb round car parks, left out where a street, a pavement, a way in or the next car park meets it
    for (const { a, b, u, ends } of KB.get(k) || []) {
      const v = [-u[1] * .15, u[0] * .15], c = [a, b, [b[0] + v[0], b[1] + v[1]], [a[0] + v[0], a[1] + v[1]]], z = c.map(q => even(...q) + extra), up = z.map(h => h + .15), low = z.map(h => h - .25), look = [S.kerb, 1], at = (i, h) => [...c[i], h[i]];
      g.quad([at(0, up), at(1, up), at(2, up), at(3, up)], [0, 0, 1], look, GREY, [1, 3]); g.quad([at(0, low), at(1, low), at(1, up), at(0, up)], [u[1], -u[0], 0], look, GREY, [1, 3]); g.quad([at(2, low), at(3, low), at(3, up), at(2, up)], [-u[1], u[0], 0], look, GREY, [1, 3]);
      if (ends[0]) g.quad([at(3, low), at(0, low), at(0, up), at(3, up)], [-u[0], -u[1], 0], look, GREY, [1, 3]); if (ends[1]) g.quad([at(1, low), at(2, low), at(2, up), at(1, up)], [u[0], u[1], 0], look, GREY, [1, 3]);
    }
    // ---------- steps: as many as the height asks for, each 14 to 18 cm
    for (const s of ST.get(k) || []) {
      const a = s.p[0], b = s.p.at(-1), za = height(...a) + extra + .05, zb = height(...b) + extra + .05, rise = zb - za, count = Math.min(60, Math.max(2, Math.round(Math.abs(rise) / .16))); let len = 0; const at = [0]; for (let i = 1; i < s.p.length; i++) at.push(len += Math.hypot(s.p[i][0] - s.p[i - 1][0], s.p[i][1] - s.p[i - 1][1])); if (len < .5) continue;
      const spot = t => { let i = 1; while (i < at.length - 1 && at[i] < t) i++; const q = clamp((t - at[i - 1]) / (at[i] - at[i - 1] || 1)), c = s.p[i - 1], d = s.p[i], l = Math.hypot(d[0] - c[0], d[1] - c[1]) || 1; return [[c[0] + (d[0] - c[0]) * q, c[1] + (d[1] - c[1]) * q], [(d[0] - c[0]) / l, (d[1] - c[1]) / l]]; };
      for (let i = 0; i < count; i++) { const [c, u] = spot(len * (i + .5) / count), top = za + rise * (rise > 0 ? i + 1 : i) / count; g.box(c, u, len / count + .01, s.half * 2, Math.min(za, zb, height(...c)) - .3, top, [S.kerb, 1], GREY, [1, 3], [s.k, -1]); }
      if (s.rail) for (const side of [-1, 1]) { const q = [spot(0), spot(len)].map(([c, u]) => [c[0] - u[1] * side * (s.half + .04), c[1] + u[0] * side * (s.half + .04)]); fence.quad([[...q[0], za], [...q[1], zb], [...q[1], zb + .95], [...q[0], za + .95]], [0, 0, 1], [[1, .95, 0, 0], [1, .95, len, 0], [1, .95, len, .95], [1, .95, 0, .95]], [52, 56, 58], [3, 3]); }
    }
    for (const w of open) if (Math.floor(w.c[0] / TILE) === tx && Math.floor(w.c[1] / TILE) === ty) well(w, g);
    // ---------- courts, pools and other level surfaces: each lies on one plane, z = c + ax + by
    for (const f of FL.get(k) || []) flat(f, g, paint);
    for (const f of FE.get(k) || []) wall(f, f.solid ? g : fence);
    return { ground: g.done(hand), paint: paint.done(hand), fence: fence.done(hand) };
  };
  function cover(p, z, look, tint, prov, g, holes = []) { const pts = [...p, ...holes.flat()], T = THREE.ShapeUtils.triangulateShape(p.map(q => new THREE.Vector2(...q)), holes.map(h => h.map(q => new THREE.Vector2(...q)))), ids = pts.map(q => g.add(q[0], q[1], z(...q), 0, 0, 1, look, tint, prov)); for (const t of T) { const [a, b, c] = t.map(i => pts[i]), up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0; up ? g.tri(ids[t[0]], ids[t[1]], ids[t[2]]) : g.tri(ids[t[0]], ids[t[2]], ids[t[1]]); } }
  function side(p, zt, zb, look, tint, prov, g, inward = false) { for (let i = 0; i < p.length; i++) { let a = p[i], b = p[(i + 1) % p.length]; if (inward) [a, b] = [b, a]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .01) continue; g.quad([[...a, zb(...a)], [...b, zb(...b)], [...b, zt(...b)], [...a, zt(...a)]], [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0], look, tint, prov); } }
  // Stairs down into the ground: a stone border, lined walls, the steps, and a floor with a door at the end
  function well(w, g) {
    const { u } = w, v = [-u[1], u[0]], at = (t, s) => [w.c[0] + u[0] * (t - w.l / 2) + v[0] * s, w.c[1] + u[1] * (t - w.l / 2) + v[1] * s], h = w.w / 2, rim = (x, y) => { const q = liftAt(st, x, y); return height(x, y) + extra + (q === q ? q : .05) + .03; }, low = w.z - w.depth, n = Math.max(3, Math.round(w.depth / .165)), tile = [196, 192, 182], E = .34;
    const inner = [at(0, h), at(0, -h), at(w.l, -h), at(w.l, h)], lip = [at(0, h + E), at(0, h), at(w.l, h), at(w.l, -h), at(0, -h), at(0, -h - E), at(w.l + E, -h - E), at(w.l + E, h + E)];
    cover(lip, rim, [S.slabs, -1], [188, 184, 174], w.v, g); side([...lip].reverse(), rim, (x, y) => rim(x, y) - .2, [S.kerb, 1], [188, 184, 174], w.v, g, THREE.ShapeUtils.area(lip.map(q => new THREE.Vector2(...q))) > 0);
    for (const [a, b] of [[inner[0], inner[3]], [inner[3], inner[2]], [inner[2], inner[1]]]) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = [(a[0] + b[0]) / 2 - w.c[0], (a[1] + b[1]) / 2 - w.c[1]], q = Math.hypot(...m) || 1; g.quad([[...a, low - .1], [...b, low - .1], [...b, rim(...b)], [...a, rim(...a)]], [-m[0] / q, -m[1] / q, 0], [[24, 1, 0, 0], [24, 1, l, 0], [24, 1, l, w.depth], [24, 1, 0, w.depth]], tile, w.foot); }
    for (let i = 0; i < n; i++) g.box(at(w.run * (i + .5) / n, 0), u, w.run / n + .01, w.w, low - .1, w.z - w.depth * (i + .6) / n, [S.kerb, 1], GREY, w.v);
    if (w.l > w.run + .05) g.box(at((w.run + w.l) / 2, 0), u, w.l - w.run, w.w, low - .3, low, [S.kerb, 1], [120, 118, 112], w.foot);
  }
  function flat(f, g, paint) {
    const z = (x, y) => f.z + f.ax * (x - f.c[0]) + f.ay * (y - f.c[1]) + extra;
    if (f.pool) { // a border of stone, the water a hand below it
      const rim = (x, y) => z(x, y) + .1, water = f.pond ? () => f.z + extra + .02 : (x, y) => z(x, y) - .06; if (!f.pond) { cover(f.outer, rim, [S.slabs, -1], [214, 208, 196], [f.from, 2], g, [f.p]); side(f.outer, rim, (x, y) => z(x, y) - .6, [S.kerb, 1], [214, 208, 196], [f.from, 2], g); side(f.p, rim, (x, y) => z(x, y) - .4, [S.kerb, 1], [190, 214, 222], [f.from, 2], g, true); } else side(f.p, (x, y) => Math.max(height(x, y) + extra + .04, f.z + .06), () => f.z - .8, [S.kerb, 1], [150, 144, 134], [1, 2], g, true); cover(f.p, water, [f.pond ? S.water : S.pool, -1], GREY, [f.from, 2], g); return;
    }
    cover(f.p, (x, y) => z(x, y) + .05, [f.k, -1], f.t || GREY, [0, f.s ? 1 : 3], g, f.hole ? [f.hole] : []); side(f.p, (x, y) => z(x, y) + .05, (x, y) => z(x, y) - .5, [f.k, 1], f.t || GREY, [0, 3], g);
    for (const m of f.marks || []) { const l = Math.hypot(m[2] - m[0], m[3] - m[1]) || 1, u = [(m[2] - m[0]) / l, (m[3] - m[1]) / l], w = (m[4] || .06) / 2, v = [-u[1] * w, u[0] * w], e = m[5] ? 0 : w, p = [[m[0] - u[0] * e - v[0], m[1] - u[1] * e - v[1]], [m[2] + u[0] * e - v[0], m[3] + u[1] * e - v[1]], [m[2] + u[0] * e + v[0], m[3] + u[1] * e + v[1]], [m[0] - u[0] * e + v[0], m[1] - u[1] * e + v[1]]]; paint.quad(p.map(q => [...q, z(...q) + .06]), [0, 0, 1], [S.paint, 1], m[6] || [236, 236, 230], [1, 1]); }
  }
  // The body of a trimmed hedge: upright sides that are not quite even, round shoulders and a flat top. The leaves on it come from scene/hedges.js
  function hedge(f, g) {
    const [a, b] = [f.a, f.b], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .05) return; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], T = f.thick / 2 - .05, H = f.h - .05, r = Math.min(.14, T * .7), cuts = Math.max(1, Math.ceil(l / .8)), D = Math.SQRT1_2, look = (s, e) => [25, 1, s, e];
    const half = [[T * .94, -.3, 1, 0], [T, H * .45, 1, 0], [T, H - r, 1, 0], [T - r * .3, H - r * .3, D, D], [T - r, H, 0, 1]], shape = [...half, ...[...half].reverse().map(([s, z, n, m]) => [-s, z, -n, m])], m = shape.length, arc = shape.map((q, k) => shape.slice(1, k + 1).reduce((v, p, i) => v + Math.hypot(p[0] - shape[i][0], p[1] - shape[i][1]), 0)), wave = (x, y, z) => .028 * (Math.sin(x * 3.1 + z * 4.3) + Math.sin(y * 3.7 - z * 2.9 + 1.3)), rows = [];
    for (let i = 0; i <= cuts; i++) { const s = clamp(l * i / cuts, Math.min(.05, l / 4), l - Math.min(.05, l / 4)), x = a[0] + u[0] * s, y = a[1] + u[1] * s, q = liftAt(st, x, y), z = f.z !== undefined ? f.z : height(x, y) + extra + (f.up || 0) + (q === q ? q : 0); rows.push(shape.map(([w, h, n, up], k) => { const e = h > 0 ? wave(x, y, h) : 0, t = w + Math.sign(w) * e * Math.abs(n), X = x - u[1] * t, Y = y + u[0] * t, Z = z + h + e * up; return { p: [X, Y, Z], i: g.add(X, Y, Z, -u[1] * n, u[0] * n, up, look(s, arc[k]), f.t, f.v) }; })); }
    for (let i = 0; i < cuts; i++) for (let k = 0; k + 1 < m; k++) { const [A, B, C, E] = [rows[i][k].i, rows[i + 1][k].i, rows[i + 1][k + 1].i, rows[i][k + 1].i]; g.tri(A, C, B); g.tri(A, E, C); }
    for (const [row, way] of [[rows[0], -1], [rows[cuts], 1]]) { const c = row.map((q, k) => g.add(...q.p, u[0] * way, u[1] * way, 0, look(shape[k][0] + 9, shape[k][1]), f.t, f.v)); for (let k = 1; k + 1 < m; k++) way < 0 ? g.tri(c[0], c[k + 1], c[k]) : g.tri(c[0], c[k], c[k + 1]); }
  }
  // A piece of wall, hedge or fence. kind 1 railings, 2 wire mesh, 3 boards, 4 wall, 5 hedge, 6 guard rail, 7 net
  function wall(f, g) {
    if (f.kind === 5) return hedge(f, g);
    const [a, b] = [f.a, f.b], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .05) return; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], cuts = Math.max(1, Math.ceil(l / 4)), on = (x, y) => { const q = liftAt(st, x, y); return f.z !== undefined ? f.z : height(x, y) + extra + (f.up || 0) + (q === q ? q : 0); };
    for (let i = 0; i < cuts; i++) {
      const p = [a[0] + u[0] * l * i / cuts, a[1] + u[1] * l * i / cuts], q = [a[0] + u[0] * l * (i + 1) / cuts, a[1] + u[1] * l * (i + 1) / cuts], zp = on(...p), zq = on(...q), s0 = l * i / cuts, s1 = l * (i + 1) / cuts, nm = [-u[1], u[0], 0];
      if (f.thick) { const t = f.thick / 2, v = [-u[1] * t, u[0] * t], e = [[p[0] + v[0], p[1] + v[1]], [q[0] + v[0], q[1] + v[1]], [q[0] - v[0], q[1] - v[1]], [p[0] - v[0], p[1] - v[1]]], lo = [zp - .3, zq - .3, zq - .3, zp - .3], hi = [zp + f.h, zq + f.h, zq + f.h, zp + f.h], L = (w, h) => [f.look ?? 20 + f.kind, 1, w, h]; for (const [i1, i2, nn] of [[1, 0, nm], [3, 2, nm.map(x => -x)]]) g.quad([[...e[i1], lo[i1]], [...e[i2], lo[i2]], [...e[i2], hi[i2]], [...e[i1], hi[i1]]], nn, [L(i1 === 1 ? s1 : s0, 0), L(i1 === 1 ? s0 : s1, 0), L(i1 === 1 ? s0 : s1, f.h), L(i1 === 1 ? s1 : s0, f.h)], f.t, f.v); g.quad([3, 2, 1, 0].map(o => [...e[o], hi[o]]), [0, 0, 1], [S.kerb, 1], f.t, f.v); if (i === 0) g.quad([[...e[0], lo[0]], [...e[3], lo[3]], [...e[3], hi[3]], [...e[0], hi[0]]], [-u[0], -u[1], 0], [20 + f.kind, 1, 0, 0], f.t, f.v); if (i === cuts - 1) g.quad([[...e[2], lo[2]], [...e[1], lo[1]], [...e[1], hi[1]], [...e[2], hi[2]]], [u[0], u[1], 0], [20 + f.kind, 1, 0, 0], f.t, f.v); }
      else g.quad([[...p, zp], [...q, zq], [...q, zq + f.h], [...p, zp + f.h]], nm, [[f.kind, f.h, s0, 0], [f.kind, f.h, s1, 0], [f.kind, f.h, s1, f.h], [f.kind, f.h, s0, f.h]], f.t, f.v);
    }
  }
}
