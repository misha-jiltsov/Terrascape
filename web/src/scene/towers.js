// Very high buildings and glass ones. Their windows are painted by the shader (plainHouses.js), because there are thousands of them; what gives such a building its shape is built here:
// a base of one or two floors with pillars, deep panes and an entrance set back, a frame of posts and floor edges over it, and a top that differs from the rest. Outline and height stay as measured; all of this is invented.
import { roomAt } from '../data/forecourt.js';
import { INVENTED } from '../data/provenance.js';
import { seedOf, wallTop } from './styles.js';
import { box, frame, rng, setSkin, standBox } from './houseShapes.js';
import { cutWall } from './facade.js';
import { balcony } from './fittings.js';
import { PANE } from '../render/rooms.js';

const GLASS = [.5, .56, .62], DARK = [.045, .05, .055], mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), PALE = [.6, .59, .56];

// Answers how high the base is above gF, so that the painted windows start there. bay: how wide one painted window is
export function towerForm({ K, h, W, front, kind, gF, H, fh, floors, bay, wallC, as, wallFrom, roadAt, eachShop }) {
  const own = rng(seedOf(h) ^ 2203), z = own(), glass = kind === 'glass', low = !!h.low, homes = !glass && (!h.use || /apartments|residential|dormitory/.test(h.use)), pod = low || floors < 3 ? 0 : fh * (floors > 11 && fh < 4.2 ? 2 : 1), from = low ? h.low : pod, step = glass ? 4 : 2, metal = glass ? mix(wallC, [.5, .52, .54], .6) : mix(wallC, PALE, .35), stone = mix(wallC, PALE, .5).map(v => v * .8), busy = h.shops?.length > 0;
  as(INVENTED, INVENTED, () => { for (const w of W) {
    if (!w.t || w.f.L < .8) continue; const f = frame(w.p, w.q, gF), L = f.L, B = Math.max(1, Math.round(L / bay)), b = L / B, T = wallTop(h, w.p, w.q), top = Math.min(...T.map(t => t[1])) - gF, loc = w.g - gF, lo = Math.min(h.g, w.g) - 1 - gF; K.near?.(...f.at(L / 2, 0)); if (top - from < fh) continue;
    const band = (B2, v0, v1, out, c, s = 0) => box(B2, f, -out + .004, L + out - .004, v0, v1, 0, out, c, s), N = Math.max(1, Math.ceil(B / step)), edge = []; for (let i = 0; i <= N; i++) edge.push(Math.min(L, i * step * b)); if (edge.length > 2 && L - edge.at(-2) < b * 1.5) edge.splice(-2, 1);
    if (pod) { // the base: a wall with deep openings between pillars
      const holes = []; for (let i = 1; i < edge.length; i++) { const a = edge[i - 1] + .42, e = edge[i] - .42, door = w === front && i === edge.length >> 1; if (e - a < .7) continue; holes.push({ u0: a, u1: e, v0: Math.max(loc, lo + .5) + (door ? .03 : .22), v1: pod - .75, door }); }
      const open = holes.filter(o => o.v1 - o.v0 > 1.4); setSkin('stone'); as(INVENTED, wallFrom, () => cutWall(K.wall, f, lo, [[0, pod], [L, pod]], open, [[-1e9, stone]]));
      for (const o of open) { const d = o.door ? 1.7 : .55, wide = o.u1 - o.u0, t = o.v1 - o.v0, n = Math.max(1, Math.round(wide / 1.6)), v = o.v0 + Math.min(2.5, t * .66); K.wall.niche(f, o.u0, o.u1, o.v0, o.v1, -d, 0, stone.map(q => q * .75)); K.trim.pane(f, o.u0, o.u1, o.v0, o.v1, -d, DARK);
        for (let i = 0; i < n; i++) { const a = o.u0 + wide * i / n + .04, e = o.u0 + wide * (i + 1) / n - .04; for (const [p, q] of [[o.v0 + .05, v - .04], [v + .04, o.v1 - .05]]) { K.glass.pane(f, a, e, p, q, -d + .03, GLASS, busy && p < v && !o.door ? PANE.shop : PANE.office); if (own() < .8) K.lit.pane(f, a, e, p, q, -d + .045, [1, .86, .64], busy && p < v && !o.door ? PANE.shop : PANE.office); } box(K.trim2, f, e, e + .08, o.v0, o.v1, -d, -d + .12, DARK); if (o.door) { box(K.trim2, f, (a + e) / 2 - .02, (a + e) / 2 + .02, o.v0, v, -d, -d + .07, DARK); for (const s of [-.1, .07]) box(K.trim2, f, (a + e) / 2 + s, (a + e) / 2 + s + .03, o.v0 + .8, o.v0 + 1.5, -d + .05, -d + .1, [.6, .6, .58]); } }
        box(K.trim2, f, o.u0, o.u1, v - .04, v + .04, -d, -d + .12, DARK); box(K.trim2, f, o.u0, o.u1, o.v0 - .02, o.v0 + .05, -d, -d + .12, DARK);
        if (o.door) { const s = f.at((o.u0 + o.u1) / 2, 0), room = roadAt ? roomAt(f, f.L, roadAt) : 2, out = Math.max(.6, Math.min(2.4, room)); box(K.trim, f, o.u0 - .5, o.u1 + .5, v + .1, v + .34, -.1, out, DARK); box(K.trim2, f, o.u0 - .53, o.u1 + .53, v + .16, v + .28, -.1, out + .03, [.5, .51, .52]); }
        else if (busy) box(K.trim2, f, o.u0 + .05, o.u1 - .05, v + .1, v + .65, -d + .13, -d + .2, mix(DARK, h.shops.length > 2 && own() < .5 ? [.2, .06, .05] : [.05, .09, .12], .7)); }
      for (const u of edge) { const a = Math.max(.36, Math.min(L - .36, u)); if (L > 1.5) box(K.trim, f, a - .36, a + .36, lo, pod - .55, 0, .22, stone, 2); } band(K.trim, pod - .6, pod - .05, .3, stone, 2); band(K.trim2, pod - .05, pod + .06, .42, stone, 2); setSkin('plain');
    }
    const foot = from + .06, roof = top - .05, tall = floors > 7 && !low, crown = tall ? roof - fh * (floors > 20 ? 1.6 : .9) : roof, first = Math.ceil((foot - .1) / fh + .01), post = (u, half, out, c = metal, hi = roof) => { const a = Math.max(half, Math.min(L - half, u)); if (L > half * 2) box(K.trim, f, a - half, a + half, foot, hi, 0, out, c); };
    if (glass) { // posts and floor edges of metal in three ways
      if (z < .4) { for (let i = 0; i <= B; i++) post(i * b, i % step ? .035 : .07, i % step ? .2 : .34); for (let k = first; k * fh < crown; k += 4) band(K.trim, k * fh - .16, k * fh + .16, .1, metal); }
      else if (z < .75) { for (const u of edge) post(u, .2, .26); for (let k = first; k * fh < crown; k++) band(K.trim, k * fh - .2, k * fh + .12, k % 4 ? .08 : .2, metal); for (let i = 0; i <= B; i++) if (i % step) post(i * b, .03, .07, DARK); }
      else { for (let k = first; k * fh < crown; k++) band(K.trim, k * fh - .5, k * fh + .14, .16, metal); for (let i = 0; i <= B; i++) post(i * b, .03, .1, DARK); }
    } else { // pillars of wall between the windows, ledges, and balconies on flats
      const out = z < .5 ? .26 : .14; for (let i = 0; i <= B; i++) { const corner = i === 0 || i === B; if (corner || (z < .5 ? i % 2 === 0 : i % 4 === 0)) post(i * b, corner ? .42 : .3, corner ? out + .05 : out, metal); }
      for (let k = first; k * fh < crown; k++) if (z >= .5 || k % 8 === 0) band(K.trim, k * fh - .16, k * fh + .1, z >= .5 ? .1 : .2, metal); else for (let i = 0; i < B; i++) if (i % 2 === 0 || z < .25) box(K.trim2, f, i * b + .32, (i + 1) * b - .32, k * fh + .03, k * fh + fh * .19, 0, .04, mix(wallC, DARK, .35));
      if (homes && !busy && B > 3 && w.t === 2) for (let k = Math.max(first, 2); (k + 1) * fh < crown; k++) for (let i = 1; i < B - 1; i++) if (i % 4 === 2) balcony(K, f, i * b + .34, (i + 1) * b - .34, k * fh + .1, 1.2, z < .25 ? mix(wallC, PALE, .6) : [.1, .1, .105], [.5, .49, .47], z < .6 ? 'panel' : 'rails');
    }
    if (tall) { band(K.trim, crown, crown + .35, .42, metal); const n = Math.max(2, Math.round((roof - crown - .4) / .42)); box(K.trim, f, 0, L, crown + .35, roof, 0, .05, mix(wallC, DARK, .6)); for (let i = 0; i < n; i++) { const v = crown + .42 + (roof - crown - .45) * i / n; box(K.trim2, f, 0, L, v, v + .16, .05, .2, metal); } } // where the machines are: slats instead of windows
    band(K.trim, roof, roof + .35, .3, metal);
  } });
  h.drawn.form = { base: pod > 0, posts: true }; return pod;
}
