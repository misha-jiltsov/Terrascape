// Crowns that are grown: limbs leave the trunk, branches leave the limbs, twigs leave the branches, and sprays of leaves hang on the twigs. Everything stays inside the crown,
// because it grows towards points that were spread over the inside of its outline first. All in crown space: from -1 to 1 wide and high, as treeShapes.js does it; a tree stretches it to its scanned size.
// A crown comes in four parts that fit on each other: close (folded sprays), fine (the same places, flat and fewer), simple (a few big clusters, for far away) and wood, with the thinnest twigs apart, as only the close part needs them.
import * as THREE from '../../three.module.js';

const random = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647, V = (...a) => new THREE.Vector3(...a);
const GOLDEN = 2.39996;
// where the trunk stands inside the crown: it goes up to here (trees.js makes it as high)
export const STEM = .3;

function store() {
  const P = [], N = [], T = [], C = [], I = []; return {
    P, I, add(p, n, u, v, c) { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); T.push(u, v); typeof c === 'number' ? C.push(c, c, c) : C.push(...c); return P.length / 3 - 1; },
    done(colour = true) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); if (colour) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.full = I.length; return g; },
  };
}
// One spray: a strip along its stem that hangs over, folded along the stem when across is 3. o foot, d the way it grows, s its side, l length, w half its width
function spray(to, o, d, s, l, w, out, shade, { along = 2, across = 3, hang = .35, fold = .3, tint = null } = {}) {
  const up = V().crossVectors(s, d).normalize(), first = to.P.length / 3, n = up.clone().multiplyScalar(up.dot(out) < 0 ? -.5 : .5).add(out).normalize();
  for (let k = 0; k <= along; k++) { const t = k / along, mid = o.clone().addScaledVector(d, l * t * (1 - .12 * t * hang)); mid.y -= l * hang * t * t; for (let i = 0; i < across; i++) { const e = i / (across - 1) * 2 - 1, p = mid.clone().addScaledVector(s, w * e).addScaledVector(up, -w * fold * Math.abs(e) ** 1.5), f = shade * (.72 + .28 * t), q = n.clone().addScaledVector(s, e * .25).normalize(); to.add(p, q, (e + 1) / 2, t, tint ? tint.map(v => v * f) : f); } }
  for (let k = 0; k < along; k++) for (let i = 0; i + 1 < across; i++) { const a = first + k * across + i; to.I.push(a, a + 1, a + across + 1, a, a + across + 1, a + across); }
}
// a bent tube for wood, from a to b by way of c
function limb(to, a, c, b, ra, rb, rings, sides) {
  const first = to.P.length / 3, at = t => a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(c, 2 * t * (1 - t)).addScaledVector(b, t * t), long = a.distanceTo(b);
  for (let k = 0; k <= rings; k++) { const t = k / rings, p = at(t), d = at(Math.min(1, t + .05)).sub(at(Math.max(0, t - .05))).normalize(), u = V(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0).cross(d).normalize(), w = V().crossVectors(d, u), r = ra + (rb - ra) * t; for (let i = 0; i <= sides; i++) { const q = i / sides * Math.PI * 2, o = u.clone().multiplyScalar(Math.cos(q)).addScaledVector(w, Math.sin(q)); to.add(p.clone().addScaledVector(o, r), o, 2 + i / sides, t * long, 1); } }
  for (let k = 0; k < rings; k++) for (let i = 0; i < sides; i++) { const o = first + k * (sides + 1) + i; to.I.push(o, o + 1, o + sides + 1, o + 1, o + sides + 2, o + sides + 1); }
  return at;
}
// directions spread evenly, leaving out the cone straight below
const spread = (n, r, low = -.8) => Array.from({ length: n }, (_, i) => { const y = 1 - (1 - low) * (i + .5) / n, q = Math.sqrt(1 - y * y), a = i * GOLDEN + r() * .5; return V(Math.cos(a) * q, y, Math.sin(a) * q); });

// Each branch ends in a clump of twigs, and between the clumps the sky shows. From below a crown is open: there the limbs can be seen.
// limbs, branches: how many; twigs: at each branch; sprays: on each twig; long: of a spray; clump: how wide; fine, simple: how many cards in those parts
export function growCrown({ seed, limbs = 10, branches = 44, twigs = 7, sprays = 6, long = .18, clump = .25, fine = 900, simple = 190, flat = 1, low = -.55 }) {
  const r = random(seed), wood = store(), fineWood = store(), close = store(), thin = store(), far = store(), tips = [], lines = [], any = k => V(r() - .5, r() - .5, r() - .5).multiplyScalar(k);
  const boughs = spread(limbs, r, -.3).map((d, i) => { const end = d.clone().multiplyScalar(.5 + .12 * r()).multiply(V(1, flat, 1)), y = Math.max(-.9, Math.min(STEM, end.y - .3 - .4 * Math.hypot(end.x, end.z))), a = V(0, y, 0), c = V(end.x * .5, y + (end.y - y) * .35, end.z * .5).add(any(.16)); return { at: limb(wood, a, c, end, .04 - .014 * i / limbs, .016, 5, 6) }; });
  const join = (list, p, lo) => { let best = 1e9, from = null; for (const l of list) for (let t = lo; t <= 1.001; t += .1) { const q = l.at(Math.min(1, t)), e = q.distanceTo(p) + .5 * Math.max(0, q.length() - p.length()); if (e < best) { best = e; from = q; } } return from; };
  const balls = spread(branches, r, low).map((d, i) => { const inner = i % 6 === 5, size = clump * (.8 + .45 * r()) * (inner ? .9 : 1), mid = d.multiplyScalar(inner ? .45 : .99 - size - .1 * r()).multiply(V(1, flat, 1)), a = join(boughs, mid, .35); lines.push({ at: limb(wood, a, a.clone().lerp(mid, .5).add(any(.14)), mid, .014, .007, 3, 4) }); return { mid, size, tone: .9 + .2 * r() }; });
  for (const b of balls) { const way = b.mid.clone().normalize(), turn = r() * 6; for (let k = 0; k < twigs; k++) { const y = 1 - 1.5 * (k + .5) / twigs, q = Math.sqrt(1 - y * y), e = k * GOLDEN + turn, d = V(Math.cos(e) * q, y, Math.sin(e) * q).addScaledVector(way, .45).normalize(), end = b.mid.clone().addScaledVector(d, b.size * (.7 + .3 * r())), a = b.mid.clone().addScaledVector(d, -.02); tips.push({ b, d, end, at: limb(fineWood, a, a.clone().lerp(end, .5).add(any(.05)), end, .005, .002, 2, 3) }); } }
  // the order is mixed, so that the first part of the list is a thinner crown everywhere
  const all = [], clamp1 = v => Math.min(1.1, v), light = (o, b) => { const rise = (o.y - b.mid.y) / b.size, out = Math.min(1, o.length()); return (.42 + .34 * out ** 2 + .14 * o.y + .16 * Math.max(-1, Math.min(1, rise))) * b.tone; }, round = (o, b) => o.clone().sub(b.mid).normalize().multiplyScalar(.8).addScaledVector(o.clone().normalize(), .6).add(V(0, .35, 0)).normalize(); // a clump is lit like a ball, and lies in the shade of the crown further in
  tips.forEach(t => { for (let i = 0; i < sprays; i++) all.push({ t, i, m: r() }); }); all.sort((a, b) => a.m - b.m);
  all.forEach(({ t, i }, k) => {
    const last = i === sprays - 1, o = t.at(.2 + .8 * (i + 1) / sprays), d = t.d.clone().multiplyScalar(last ? 1 : .45).add(any(last ? .4 : 2)); d.y = d.y * .7 - .08; d.normalize(); const s = V().crossVectors(d, V(0, 1, 0).add(any(2.2))).normalize(), l = long * (.75 + .5 * r()), shade = clamp1(light(o, t.b) * (.85 + .3 * r())), lit = round(o.clone().addScaledVector(d, l * .4), t.b);
    spray(close, o, d, s, l, l * .46, lit, shade, { hang: .1 + .3 * r(), fold: .25 + .4 * r() });
    if (k < fine) { const big = Math.sqrt(Math.max(1, all.length / fine)) * 1.05; spray(thin, o.clone().addScaledVector(d, l * .5 * (1 - big)), d, s, l * big, l * .48 * big, lit, shade, { along: 1, across: 2, hang: .15, fold: 0 }); }
  });
  for (let k = 0; k < simple; k++) { const t = tips[(k * 11 + (k / tips.length | 0)) % tips.length], o = t.b.mid.clone().lerp(t.end, .7), d = any(1).normalize(), s = V().crossVectors(d, any(1)).normalize(), w = (.8 + .4 * r()) * clump * 1.05 * Math.sqrt(Math.max(1, branches * 4 / simple)); spray(far, o.clone().addScaledVector(d, -w), d, s, w * 2, w, round(o, t.b), clamp1(light(o, t.b) * (.9 + .25 * r())), { along: 1, across: 2, hang: 0, fold: 0 }); }
  return { close: close.done(), fine: thin.done(), simple: far.done(), wood: wood.done(false), twigs: fineWood.done(false) };
}

// A conifer: boughs in rings that hang a little and get shorter upwards, each a folded spray of needles with smaller ones beside it
export function growConifer({ seed, rings = 25, boughs = 12 }) {
  const r = random(seed), close = store(), thin = store(), far = store(); for (let k = 0; k < rings; k++) {
    const t = (k + .3) / rings, y = -1 + 1.94 * t, wide = (1 - t) ** .85 * (.9 + .2 * r()) + .04, n = Math.max(4, Math.round(boughs * (.45 + .55 * (1 - t)))); for (let i = 0; i < n; i++) {
      const a = k * 1.1 + (i + .35 * r()) / n * 6.283, d = V(Math.cos(a), .12 + .5 * t - .3 * (1 - t), Math.sin(a)).normalize(), s = V(-Math.sin(a), 0, Math.cos(a)), l = Math.max(.1, wide * (.85 + .3 * r())), o = V(0, y + .06 * r(), 0), out = V(Math.cos(a) * .6, .8, Math.sin(a) * .6).normalize(), shade = .74 + .3 * r(), w = Math.min(.17, .07 + l * .17);
      spray(close, o, d, s, l, w, out, shade, { along: 3, hang: .22, fold: .4 }); for (const [at, e] of [[.22, -1], [.3, 1], [.5, -1], [.56, 1]]) { const side = d.clone().addScaledVector(s, e * .8).normalize(); spray(close, o.clone().addScaledVector(d, l * at).add(V(0, -l * .22 * at * at, 0)), side, V().crossVectors(side, V(0, 1, 0)).normalize(), l * .62 * (1.15 - at), w * .75, out, shade * (.85 + .15 * r()), { hang: .3, fold: .4 }); }
      spray(thin, o, d, s, l, w * 1.7, out, shade, { along: 2, across: 2, hang: .22, fold: 0 }); if ((i + k) % 2 === 0) spray(far, o, d, s, l * 1.05, w * 2.6, out, shade, { along: 1, across: 2, hang: .2, fold: 0 });
    }
  }
  for (const g of [close, thin]) for (const s of [V(1, 0, 0), V(0, 0, 1)]) spray(g, V(0, .7, 0), V(0, 1, 0), s, .34, .11, V(0, 1, 0), .9, { hang: 0, fold: 0 }); return { close: close.done(), fine: thin.done(), simple: far.done(), wood: null };
}

// A palm: long feathered fronds that leave the head of the trunk all around, rise and bend over; the lowest are old and brown and hang along the trunk
export function growPalm({ seed, fronds = 30 }) {
  const r = random(seed), close = store(), thin = store(), far = store(); for (let i = 0; i < fronds; i++) {
    const t = i / (fronds - 1), old = t > .88, a = i * GOLDEN + r() * .3, e = 1.25 - 1.75 * t, d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).normalize(), s = V(-Math.sin(a), 0, Math.cos(a)), l = (old ? .75 : 1.12) * (.9 + .2 * r()), o = V(Math.cos(a) * .03, -.2 + .1 * (1 - t), Math.sin(a) * .03), out = V(Math.cos(a) * .4, .85, Math.sin(a) * .4).normalize(), shade = (.62 + .4 * (1 - t)) * (.9 + .2 * r()), tint = old ? [1.15, .68, .5] : null, hang = old ? .25 : .55 + .25 * r();
    spray(close, o, d, s, l, .2, out, shade, { along: 8, across: 5, hang, fold: .55, tint }); spray(thin, o, d, s, l, .2, out, shade, { along: 5, across: 3, hang, fold: .55, tint }); if (i % 2 === 0) spray(far, o, d, s, l, .26, out, shade, { along: 3, across: 3, hang, fold: .4, tint });
  } return { close: close.done(), fine: thin.done(), simple: far.done(), wood: null };
}

// A low bush: the same growth, as many limbs but from the ground, with leaves down to the foot
export const growBush = seed => growCrown({ seed, limbs: 7, branches: 13, twigs: 5, sprays: 5, long: .34, clump: .44, fine: 130, simple: 26, low: -.8 });

// A piece of the side of a trimmed hedge: sprays that lie like scales on a square of size metres, upright or leaning sideways, with their tips towards z. close: folded; fine: fewer, larger and flat
export function growPatch({ seed, size, sprays = 49 }) {
  const r = random(seed), close = store(), thin = store(), n = Math.ceil(Math.sqrt(sprays)), cells = Array.from({ length: n * n }, (_, i) => [i, r()]).sort((a, b) => a[1] - b[1]);
  cells.forEach(([c], k) => {
    const o = V(((c % n + r()) / n - .5) * size, ((Math.floor(c / n) + r()) / n - .5) * size, -.045 + .05 * r()), d = V((r() - .5) * 2, .75 * r() + .1, .12 + .5 * r()).normalize(), s = V().crossVectors(d, V(r() - .5, r() - .5, 1.2).normalize()).normalize(), l = .16 + .07 * r(), out = V(0, .3, 1).normalize(), shade = .62 + .42 * r();
    spray(close, o, d, s, l, l * .5, out, shade, { hang: .15 * r(), fold: .2 + .35 * r() }); if (k % 3 === 0) spray(thin, o.clone().addScaledVector(d, -.04), d, s, l * 1.6, l * .85, out, shade, { along: 1, across: 2, hang: 0, fold: 0 });
  });
  return { close: close.done(), fine: thin.done() };
}
