// The parts of a front that stand out from it or divide it: bars of windows, what is over them, railings, balconies, steps, pillars and porches, and the frame of large buildings.
// design.js says which of them a front has and where; everything here is usual for such a building and not seen, so facade.js marks it as invented.
import { box, standBox } from './houseShapes.js';

const shade = (c, k) => c.map(v => v * k), STEP = [.42, .39, .35];

// The bars of a window in the hole o, whose glass lies d behind the wall. c: their colour
export function glaze(K, f, o, d, c) {
  const w = o.u1 - o.u0, t = o.v1 - o.v0, B = (a, e, p, q, out = .06) => box(K.trim2, f, a, e, p, q, -d, -d + out, c), up = (u, s = .022, p = o.v0, q = o.v1, out) => B(u - s, u + s, p, q, out), flat = (v, s = .022, a = o.u0, e = o.u1, out) => B(a, e, v - s, v + s, out), kind = o.win || 'casement';
  const parts = []; if (o.parts) { let u = o.u0; o.parts.forEach((p, i) => { const e = u + p * w; parts.push([u, e]); if (i < o.parts.length - 1) up(e, .06, o.v0, o.v1, .1); u = e; }); } else parts.push([o.u0, o.u1]);
  for (const [a, e] of parts) { const m = (a + e) / 2, l = e - a, half = o.v0 + t * .5;
    if (kind === 'sash6' || kind === 'sash1') { flat(half, .03, a, e, .1); if (l > .5 && kind === 'sash6') { for (const i of l > .8 ? [1 / 3, 2 / 3] : [.5]) up(a + l * i, .013); if (t > 1.2) for (const i of [.25, .75]) flat(o.v0 + t * i, .013, a, e); } else if (l > .75) up(m, .016); } // two sashes, the upper one in front
    else if (kind === 'french') { if (l > .7) up(m, .045, o.v0, o.v1, .08); const n = t > 2 ? 3 : 2, top = t > 2.2 ? o.v1 - .45 : o.v1; if (top < o.v1) flat(top, .035, a, e, .08); for (let i = 1; i <= n - 1 + (top < o.v1); i++) if (o.v0 + (top - o.v0) * i / n < top - .1) flat(o.v0 + (top - o.v0) * i / n, .014, a, e); if (t > 1.9) flat(o.v0 + .22, .14, a, e, .05); }
    else if (kind === 'cross') { const top = o.v0 + t * .68; flat(top, .04, a, e, .09); if (l > .8) up(m, .035, o.v0, top, .08); if (l > 1.1) for (const i of [1 / 3, 2 / 3]) up(a + l * i, .014, top, o.v1); else if (l > .6) up(m, .014, top, o.v1); }
    else if (kind === 'fixed') { const n = Math.max(1, Math.round(l / 1.25)); for (let i = 1; i < n; i++) up(a + l * i / n, .028, o.v0, o.v1, .1); if (t > 1.7) flat(o.v0 + t * (t > 2.3 ? .74 : .26), .025, a, e, .08); }
    else if (kind === 'tilt') { const full = t > 1.8, v = o.v0 + (full ? .75 : 0); if (full) flat(v, .03, a, e, .07); if (l > 1.15) up(a + l * .36, .035, v, o.v1, .08); }
    else if (kind === 'slide') { up(m, .045, o.v0, o.v1, .09); }
    else if (kind === 'stair') { for (let v = o.v0 + .7; v < o.v1 - .3; v += .7) flat(v, .025, a, e); }
    else if (kind === 'casement') { if (l > 1.3 && !o.parts) for (const i of [1 / 3, 2 / 3]) up(a + l * i, .03, o.v0, o.v1, .08); else if (l > .7) up(m, .035, o.v0, o.v1, .08); if (t > 1.45) flat(o.v0 + t * .72, .03, a, e, .08); }
  }
}

// What is over a window. stone: the colour of the trim, wall: of the wall
export function head(K, f, o, kind, stone, wall) {
  const { u0, u1, v1 } = o, w = u1 - u0, u = (u0 + u1) / 2;
  if (kind === 'stone') { box(K.trim2, f, u0 - .16, u1 + .16, v1, v1 + .24, 0, .035, stone, 2); box(K.trim2, f, u - .1, u + .1, v1 - .03, v1 + .29, 0, .065, stone, 2); }
  else if (kind === 'soldier' || kind === 'voussoir') box(K.trim2, f, u0 - .12, u1 + .12, v1, v1 + .24, 0, .022, [wall[0] * 1.12, wall[1] * .86, wall[2] * .8], 4);
  else if (kind === 'steel') box(K.trim2, f, u0 - .1, u1 + .1, v1 - .02, v1 + .2, 0, .03, [.12, .12, .125]);
  else if (kind === 'cap') { box(K.trim2, f, u0 - .12, u1 + .12, v1, v1 + .15, 0, .045, stone); box(K.trim2, f, u0 - .17, u1 + .17, v1 + .15, v1 + .2, 0, .1, stone); }
  if (!/band|cornice|pediment/.test(kind)) return; const s = .13; for (const a of [u0 - s, u1]) box(K.trim2, f, a, a + s, o.v0, v1 + s, 0, .055, stone, 2); box(K.trim2, f, u0, u1, v1, v1 + s, 0, .055, stone, 2); if (kind === 'band') return;
  const lo = v1 + s + .06, out = .24; box(K.trim2, f, u0 - s, u1 + s, v1 + s, lo, 0, .09, stone, 2); for (const a of [u0 - s, u1 + .01]) box(K.trim2, f, a, a + .12, lo - .26, lo, 0, out * .8, stone, 2); box(K.trim2, f, u0 - s - .1, u1 + s + .1, lo, lo + .1, 0, out, stone, 2);
  if (kind === 'pediment') gable(K.trim2, f, u0 - s - .1, u1 + s + .1, lo + .1, Math.min(.5, w * .3), out, stone, wall);
}
// A low triangle over a window, a door or a row of pillars
export function gable(B, f, u0, u1, v, high, out, c) {
  const u = (u0 + u1) / 2, a = f.at, t = Math.min(.14, high * .3), top = v + high, back = out * .55; B.tri(a(u0, v, back), a(u1, v, back), a(u, top - t, back), shade(c, .94)); // filled, in the stone of the frame
  for (const [p, q] of [[u0, u], [u, u1]]) { const left = p === u0, zp = left ? v : top, zq = left ? top : v, l = left ? v - .001 : top - t, r = left ? top - t : v - .001; B.quad(a(p, l, out), a(q, r, out), a(q, zq + (left ? 0 : .02), out), a(p, zp + (left ? .02 : 0), out), c); B.quad(a(p, zp + (left ? .02 : 0), out), a(q, zq + (left ? 0 : .02), out), a(q, zq + (left ? 0 : .02), 0), a(p, zp + (left ? .02 : 0), 0), shade(c, .9)); B.quad(a(q, r, out), a(p, l, out), a(p, l, back), a(q, r, back), shade(c, .7)); }
  B.quad(a(u0, v, 0), a(u0, v, out), a(u0, v + .02, out), a(u0, v + .02, 0), c); B.quad(a(u1, v, out), a(u1, v, 0), a(u1, v + .02, 0), a(u1, v + .02, out), c);
}

// A railing from u0 to u1, w metres out from the wall and h high, with feet at v. kind: iron bars, a solid front, or rails of steel
export function guard(K, f, u0, u1, v, h, w, c, kind = 'bars', gap = .125) {
  const L = u1 - u0; if (L < .15) return; box(K.trim2, f, u0, u1, v + h - .045, v + h, w - .025, w + .025, c); if (kind === 'panel') { box(K.trim, f, u0, u1, v - .02, v + h - .1, w - .02, w + .02, c); return; }
  if (kind === 'rails') { for (let i = 1; i < 4; i++) box(K.trim2, f, u0, u1, v + h * i / 4 - .012, v + h * i / 4 + .012, w - .012, w + .012, c); const n = Math.max(1, Math.round(L / 1.8)); for (let i = 0; i <= n; i++) box(K.trim2, f, u0 + L * i / n - .02, u0 + L * i / n + .02, v, v + h, w - .02, w + .02, c); return; }
  box(K.trim2, f, u0, u1, v + .07, v + .1, w - .015, w + .015, c); const n = Math.max(2, Math.round(L / gap)); for (let i = 0; i <= n; i++) { const u = u0 + L * i / n, s = i % 12 === 0 || i === n ? .016 : .008; box(K.trim2, f, u - s, u + s, v, v + h - .03, w - s, w + s, c); }
}
// the two short ends of something that stands out from the wall
const side = (K, f, u, v, h, w0, w1, c, kind) => { if (kind === 'panel') { box(K.trim, f, u - .02, u + .02, v - .02, v + h, w0, w1, c); return; } box(K.trim2, f, u - .02, u + .02, v + h - .045, v + h, w0, w1, c); if (kind === 'rails') { for (let i = 1; i < 4; i++) box(K.trim2, f, u - .012, u + .012, v + h * i / 4 - .012, v + h * i / 4 + .012, w0, w1, c); return; } const n = Math.max(1, Math.round((w1 - w0) / .13)); for (let i = 1; i < n; i++) { const w = w0 + (w1 - w0) * i / n; box(K.trim2, f, u - .008, u + .008, v, v + h - .03, w - .008, w + .008, c); } };
export function balcony(K, f, u0, u1, v, out, c, slab, kind, old) {
  box(K.trim, f, u0, u1, v - .17, v, 0, out, slab, old ? 2 : 0); if (old) { box(K.trim2, f, u0 - .04, u1 + .04, v - .07, v, 0, out + .05, slab, 2); for (const u of [u0 + .12, u1 - .3]) { box(K.trim2, f, u, u + .18, v - .5, v - .17, 0, out * .45, slab, 2); box(K.trim2, f, u, u + .18, v - .32, v - .17, 0, out * .8, slab, 2); } }
  guard(K, f, u0 + .03, u1 - .03, v, 1.02, out - .05, c, kind); for (const u of [u0 + .03, u1 - .03]) side(K, f, u, v, 1.02, .02, out - (kind === 'bars' ? .05 : .07), c, kind); /* the sides end where the front begins (0.9.42) */
}

// Steps from a landing at height v down to the ground at lo, in front of a door. room: how far they may reach. Answers how far they do
export function steps(K, h, f, zero, u0, u1, lo, v, land, room, c, rails, always = false) {
  const rise = v - lo; if (rise < .03) return 0; const n = Math.max(1, Math.ceil(rise / .18)), tr = n > 1 ? Math.max(.2, Math.min(.3, (room - land) / (n - 1))) : 0; let w = land;
  box(K.trim, f, u0, u1, lo - .4, v, 0, land, c, 2); standBox(h, f, zero, u0, u1, 0, land, v); for (let i = 1; i < n; i++) { const z = v - rise * i / n; box(K.trim, f, u0, u1, lo - .4, z, w, w + tr, c, 2); standBox(h, f, zero, u0, u1, w, w + tr + .02, z); w += tr; }
  if (rails && (n > 2 || always)) for (const u of [u0 + .06, u1 - .06]) { const a = f.at, q = (w0, z0, w1, z1) => { for (const s of [-.02, .02]) K.trim2.quad(a(u + s, z0, w0), a(u + s, z1, w1), a(u + s, z1 + .05, w1), a(u + s, z0 + .05, w0), rails); K.trim2.quad(a(u - .02, z0 + .05, w0), a(u + .02, z0 + .05, w0), a(u + .02, z1 + .05, w1), a(u - .02, z1 + .05, w1), rails); }; q(0, v + .92, land, v + .92); q(land, v + .92, w, lo + .95); for (let i = 0; i <= n; i++) { const t = i / n, ww = t * w, z = ww < land ? v : v - rise * (ww - land) / (w - land || 1); box(K.trim2, f, u - .01, u + .01, z - .1, z + .93, ww - .01, ww + .01, rails); } box(K.trim2, f, u - .03, u + .03, lo, lo + 1.05, w - .04, w + .02, rails); }
  return w;
}
// A round pillar with a foot and a head
export function pillar(K, f, u, v0, v1, w, r, c) { box(K.trim, f, u - r * 1.35, u + r * 1.35, v0, v0 + r * .7, w - r * 1.35, w + r * 1.35, c, 2); K.trim.tube(f, u - r * 1.15, u + r * 1.15, v0 + r * .7, v0 + r * 1.2, w - r * 1.15, w + r * 1.15, c); K.trim.tube(f, u - r, u + r, v0 + r * 1.2, v1 - r * .9, w - r, w + r, c); K.trim.tube(f, u - r * 1.15, u + r * 1.15, v1 - r * .9, v1 - r * .5, w - r * 1.15, w + r * 1.15, c); box(K.trim, f, u - r * 1.4, u + r * 1.4, v1 - r * .5, v1, w - r * 1.4, w + r * 1.4, c, 2); }

// What stands around a front door. loc: the ground, room: free metres in front, over: how high it may reach. Answers { half, high }: the part of the wall it takes
// How far each kind reaches to the sides of the door, and above it
export const PORCH = { columns: [.64, .62], posts: [1.2, .86], hood: [.33, .3], frame: [.21, .23], transom: [.21, .23], recess: [.51, .28], pilasters: [.35, .4], gate: [.43, .4], none: [0, 0] };
export function porch(K, f, o, kind, { loc, room, over, stone, trim, wall, D }) {
  const u = (o.u0 + o.u1) / 2, w = o.u1 - o.u0, top = o.v1; if (kind === 'none') return { half: w / 2, high: top };
  if (kind === 'columns' && room > 1.1 && over > top + .75) { const out = Math.min(1.25, room - .1), r = .15, e = u - w / 2 - .3, g = u + w / 2 + .3; for (const c of [e, g]) { pillar(K, f, c, o.v0, top + .12, out - .22, r, stone); box(K.trim, f, c - .15, c + .15, o.v0, top + .12, 0, .1, stone, 2); } box(K.trim, f, e - .22, g + .22, top + .12, top + .45, 0, out, stone, 2); box(K.trim, f, e - .32, g + .32, top + .45, top + .56, 0, out + .1, stone, 2); if (over > top + 1.8) { guard(K, f, e - .2, g + .2, top + .56, .85, out - .04, D.iron); for (const c of [e - .2, g + .2]) side(K, f, c, top + .56, .85, 0, out - .04, D.iron); } return { half: w / 2 + .62, high: top + .56, land: out + .1 }; }
  if (kind === 'posts' && room > 1.6 && over > top + .7) { const out = Math.min(1.9, room - .3), e = u - Math.min(1.9, w / 2 + .95), g = 2 * u - e, a = f.at; for (const c of [e + .08, g - .08]) { box(K.trim, f, c - .07, c + .07, o.v0, top + .2, out - .2, out - .06, trim); } box(K.trim, f, e, g, top + .2, top + .42, out - .22, out - .04, trim); for (const c of [e, g - .1]) box(K.trim, f, c, c + .1, top + .2, top + .42, 0, out - .1, trim); K.trim.quad(a(e - .15, top + .4, out + .12), a(g + .15, top + .4, out + .12), a(g + .15, top + .85, 0), a(e - .15, top + .85, 0), [.11, .105, .1]); K.trim.quad(a(g + .15, top + .4, out + .12), a(e - .15, top + .4, out + .12), a(e - .15, top + .36, out + .12), a(e - .15, top + .36, 0), trim); box(K.trim2, f, e - .15, g + .15, top + .33, top + .42, out + .08, out + .13, trim); for (const [p, q] of [[e + .15, u - w / 2 - .12], [u + w / 2 + .12, g - .15]]) guard(K, f, p, q, o.v0, .9, out - .13, trim); for (const c of [e + .08, g - .08]) side(K, f, c, o.v0, .9, .02, out - .13, trim); return { half: (g - e) / 2 + .16, high: top + .85, land: out, wide: (g - e) / 2 }; }
  if (kind === 'hood') { const out = Math.min(.8, Math.max(.35, room * .5)); box(K.trim, f, o.u0 - .26, o.u1 + .26, top + .15, top + .25, 0, out, trim); box(K.trim2, f, o.u0 - .3, o.u1 + .3, top + .25, top + .28, 0, out + .04, [.1, .1, .105]); for (const s of [o.u0 - .16, o.u1 + .1]) { box(K.trim2, f, s, s + .06, top - .25, top + .15, 0, .07, trim); box(K.trim2, f, s, s + .06, top + .04, top + .15, 0, out * .75, trim); } return { half: w / 2 + .32, high: top + .3 }; }
  if (kind === 'frame' || kind === 'transom') { for (const s of [o.u0 - .14, o.u1]) box(K.trim2, f, s, s + .14, Math.max(loc, o.v0 - .05), top + .14, 0, .05, kind === 'frame' ? stone : trim, 2); box(K.trim2, f, o.u0, o.u1, top, top + .14, 0, .05, kind === 'frame' ? stone : trim, 2); box(K.trim2, f, o.u0 - .2, o.u1 + .2, top + .14, top + .22, 0, .12, kind === 'frame' ? stone : trim, 2); return { half: w / 2 + .2, high: top + .22 }; }
  if (kind === 'recess') { box(K.trim, f, o.u0 - .5, o.u1 + .5, top + .1, top + .26, 0, Math.min(1.5, room), D.slate); for (const s of [o.u0 - .14, o.u1]) box(K.trim, f, s, s + .14, loc, top + .1, 0, .1, D.slate); return { half: w / 2 + .5, high: top + .26 }; }
  // pillars against the wall, with a ledge over them, and on the widest doors of old blocks a low triangle
  const s = kind === 'gate' ? .3 : .22; for (const c of [o.u0 - s, o.u1]) { box(K.trim, f, c, c + s, Math.max(loc, o.v0 - .05), top, 0, .12, stone, 2); box(K.trim2, f, c - .03, c + s + .03, Math.max(loc, o.v0 - .05), Math.max(loc, o.v0) + .3, 0, .16, stone, 2); box(K.trim2, f, c - .03, c + s + .03, top - .16, top, 0, .17, stone, 2); } box(K.trim, f, o.u0 - s, o.u1 + s, top, top + .28, 0, .14, stone, 2); box(K.trim2, f, o.u0 - s - .12, o.u1 + s + .12, top + .28, top + .38, 0, .32, stone, 2); if (kind === 'pilasters' && D.z > .55 && over > top + .9) { gable(K.trim2, f, o.u0 - s - .12, o.u1 + s + .12, top + .38, .34, .32, stone, wall); return { half: w / 2 + s + .12, high: top + .74 }; } return { half: w / 2 + s + .12, high: top + .4 };
}

// Iron railings along the pavement in front of a town house, with a gap for the door
export function areaRails(K, h, f, zero, L, loc, gaps, out, c) {
  let from = .05; for (const [a, e] of [...gaps, [L - .05, L]]) { if (a - from > .5) { box(K.trim2, f, from, a, loc - .3, loc + .12, out - .09, out + .09, STEP, 2); guard(K, f, from, a, loc + .1, .98, out, c, 'bars', .14); for (const u of [from + .03, a - .03]) box(K.trim2, f, u - .03, u + .03, loc, loc + 1.2, out - .03, out + .03, c); standBox(h, f, zero, from, a, out - .06, out + .06, loc + 1.08); } from = Math.max(from, e); }
}

// A row of high pillars with a triangle on top, in front of the middle of a public building
export function portico(K, h, f, zero, u, wide, loc, lo, top, out, c, wall) {
  const n = wide > 11 ? 6 : 4, r = Math.min(.42, (top - lo) / 18), a = u - wide / 2, e = u + wide / 2; for (let i = 0; i < n; i++) pillar(K, f, a + .45 + (wide - .9) * i / (n - 1), lo, top - .02, out - r * 1.6, r, c); for (const s of [a + .45, e - .45]) box(K.trim, f, s - r, s + r, lo, top, 0, .14, c, 2);
  box(K.trim, f, a, e, top, top + .7, 0, out, c, 2); box(K.trim, f, a - .18, e + .18, top + .7, top + .92, 0, out + .18, c, 2); gable(K.trim, f, a - .18, e + .18, top + .92, wide * .16, out + .18, c, wall); const n2 = Math.max(1, Math.ceil((lo - loc) / .17)); box(K.trim, f, a - .1, e + .1, loc - .4, lo, 0, out + .1, STEP, 2); standBox(h, f, zero, a - .1, e + .1, 0, out + .1, lo); for (let i = 1; i < n2; i++) { const z = lo - (lo - loc) * i / n2; box(K.trim, f, a - .1, e + .1, loc - .4, z, out + .1 + (i - 1) * .3, out + .1 + i * .3, STEP, 2); standBox(h, f, zero, a - .1, e + .1, out + .1 + (i - 1) * .3, out + .12 + i * .3, z); }
}

