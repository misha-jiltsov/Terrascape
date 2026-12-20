// Teaches a small network to tell from a laser scan which of our car types stands somewhere, which end is the front, how long it is and where its middle lies.
// There are no labelled scans of parked cars, so it learns from simulated ones: the heights of our own models (heights.json, from make_cars.py), seen through the grid of a scan, with noise,
// neighbours, walls and branches. What is not one of our types (hedges, sheds, trailers, bins) is a kind of its own, "other".
// node --max-old-space-size=1024 tools/cars/train_types.mjs heights.json web/cars/types.json [millions of examples]
import fs from 'node:fs';
import { ACROSS, ALONG, readCar, run } from '../../web/src/data/carTypes.js';

const [, , from, to, millions = '1.2'] = process.argv, maps = JSON.parse(fs.readFileSync(from)), types = Object.keys(maps), K = types.length, OUT = K + 1 + 3, IN = ALONG.length * ACROSS.length;
let seed = 7; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, span = (a, b) => a + (b - a) * rnd(), bell = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.28318 * rnd());
const LENGTH = { city: 3.62, hatch: 4.26, saloon: 4.72, estate: 4.72, suv: 4.5, mpv: 4.56, smallvan: 4.42, van: 5.2, bigvan: 5.75, pickup: 5.28 };
// how often each type is shown: common cars more, but none rarely
const SHARE = { city: 1, hatch: 1.5, saloon: 1.3, estate: 1.2, suv: 1.5, mpv: 1, smallvan: 1, van: 1, bigvan: .8, pickup: .8 }, total = Object.values(SHARE).reduce((a, b) => a + b);
const pick = () => { let r = rnd() * total; for (let i = 0; i < K; i++) if ((r -= SHARE[types[i]]) < 0) return i; return K - 1; };

const car = (k, x, y, a) => { const M = maps[types[k]], s = span(.95, 1.05), w = span(.97, 1.03), h = span(.96, 1.04), c = Math.cos(a), d = Math.sin(a); return { k, x, y, a, l: LENGTH[types[k]] * s, at: (X, Y) => { const u = ((X - x) * c + (Y - y) * d) / s, v = (-(X - x) * d + (Y - y) * c) / w, i = Math.floor((u + 3.5) * 10), j = Math.floor((v + 1.3) * 10); return i < 0 || j < 0 || i >= 70 || j >= 26 ? 0 : M[i][j] * h; } }; };
const block = (x, y, a, l, w, h, rough, round) => { const c = Math.cos(a), d = Math.sin(a), p = rnd() * 9, q = span(1, 4); return { l, at: (X, Y) => { const u = ((X - x) * c + (Y - y) * d) / l * 2, v = (-(X - x) * d + (Y - y) * c) / w * 2; if (Math.abs(u) > 1 || Math.abs(v) > 1) return 0; return Math.max(.1, h * (1 - round * (u * u + v * v) * .5) + rough * Math.sin(X * q + p) * Math.cos(Y * q * 1.3 + p)); } }; };

// one simulated scan: { input, kind, front, shift, l }. coarse: cells of 1 m, as in England
export function example(coarse = rnd() < .3) {
  const a = rnd() * 6.28318, other = rnd() < .2, front = rnd() < .5 ? 1 : -1, things = []; let kind = K, main;
  if (!other) { kind = pick(); main = car(kind, 0, 0, a); things.push(main); }
  else { const r = rnd(), tall = span(.8, 2.7); main = r < .45 ? block(0, 0, a, span(2.6, 6.8), span(1, 3.2), tall, span(.08, .45), span(.2, 1)) : r < .7 ? block(0, 0, a, span(2.6, 6.6), span(1.4, 2.6), tall, span(0, .05), span(0, .1)) : r < .85 ? block(0, 0, a, span(3, 14), span(.6, 1.6), span(.8, 2), span(.02, .2), 0) : { l: 4, at: () => 0 }; things.push(main); if (r >= .85) for (let i = 0; i < 5; i++) things.push(block(span(-2.5, 2.5), span(-1, 1), rnd() * 3, span(.5, 1.6), span(.5, 1.6), span(.5, 2.4), .1, 0)); }
  const u = [Math.cos(a), Math.sin(a)]; for (const s of [1, -1]) if (rnd() < .6) { const k = pick(), d = s * (main.l / 2 + LENGTH[types[k]] / 2 + span(.4, 1.8)), e = span(-.3, .3); things.push(car(k, u[0] * d - u[1] * e, u[1] * d + u[0] * e, a + (rnd() < .5 ? Math.PI : 0) + bell() * .04)); }
  if (rnd() < .3) { const s = rnd() < .5 ? 1 : -1, e = s * span(1.6, 3); things.push(block(-u[1] * e, u[0] * e, a, 30, span(.4, 1.2), span(.8, 6), span(0, .3), 0)); }
  if (rnd() < .14) { const d = span(-3, 3), e = span(-2, 2); things.push(block(u[0] * d - u[1] * e, u[1] * d + u[0] * e, 0, span(1.5, 4), span(1.5, 4), span(2.6, 8), 1, 0)); }
  // what the grid of the scan keeps: in each cell the highest of a few points, or their average
  const C = coarse ? 1 : .5, ox = rnd() * C, oy = rnd() * C, points = coarse ? 1 + (rnd() * 3 | 0) : 1 + (rnd() * 6 | 0), mean = rnd() < .4, noise = span(.01, .07), bias = bell() * .04, lost = rnd() < .3 ? .12 : .02, seen = new Map();
  const cell = (X, Y) => { const i = Math.floor((X + ox) / C), j = Math.floor((Y + oy) / C), key = i * 1000 + j; let v = seen.get(key); if (v === undefined) { let m = 0; for (let n = 0; n < points; n++) { const x = (i + (points === 1 ? .5 : rnd())) * C - ox, y = (j + (points === 1 ? .5 : rnd())) * C - oy; let h = 0; for (const t of things) h = Math.max(h, t.at(x, y)); if (rnd() < lost) h *= rnd(); m = mean ? m + h / points : Math.max(m, h); } v = Math.max(0, m + bias + bell() * noise); seen.set(key, v); } return v; };
  // the finder was nearly right about the place and the direction
  const shift = Math.max(-1.2, Math.min(1.2, bell() * .45)), off = bell() * .22, b = a + bell() * .06 + (front < 0 ? Math.PI : 0), x = u[0] * shift - u[1] * off, y = u[1] * shift + u[0] * off;
  return { input: readCar(x, y, b, cell), kind, front, shift: -shift * front, l: main.l, coarse }; // front: whether the car faces the way that was looked. shift: how far its middle lies ahead
}

if (process.argv[1].endsWith('train_types.mjs')) {
  const sizes = [IN, 72, 40, OUT], W = [], B = []; for (let i = 0; i < 3; i++) { W.push(Float32Array.from({ length: sizes[i] * sizes[i + 1] }, () => bell() * Math.sqrt(2 / sizes[i]))); B.push(new Float32Array(sizes[i + 1])); }
  const all = [...W, ...B], G = all.map(a => new Float32Array(a.length)), M = all.map(a => new Float32Array(a.length)), V = all.map(a => new Float32Array(a.length)), batch = 64, steps = Math.round(+millions * 1e6 / batch); let loss = 0; const t0 = Date.now();
  const net = { types, sizes, W, B };
  for (let s = 1; s <= steps; s++) {
    for (const g of G) g.fill(0);
    for (let n = 0; n < batch; n++) {
      const e = example(), A = [e.input]; for (let k = 0; k < 3; k++) { const I = sizes[k], O = sizes[k + 1], z = new Float32Array(O), x = A[k], w = W[k]; for (let o = 0; o < O; o++) { let q = B[k][o]; for (let i = 0, p = o * I; i < I; i++, p++) q += w[p] * x[i]; z[o] = k < 2 && q < 0 ? q * .05 : q; } A.push(z); }
      const y = A[3], d = new Float32Array(OUT); let top = -1e9; for (let i = 0; i <= K; i++) top = Math.max(top, y[i]); let sum = 0; for (let i = 0; i <= K; i++) sum += Math.exp(y[i] - top); for (let i = 0; i <= K; i++) d[i] = Math.exp(y[i] - top) / sum - (i === e.kind ? 1 : 0); loss -= Math.log(Math.max(1e-9, Math.exp(y[e.kind] - top) / sum));
      if (e.kind < K) { d[K + 1] = 1 / (1 + Math.exp(-y[K + 1])) - (e.front > 0 ? 1 : 0); d[K + 2] = (y[K + 2] - e.shift) * .8; d[K + 3] = (y[K + 3] - (e.l - 4.5)) * .8; }
      let g = d; for (let k = 2; k >= 0; k--) { const I = sizes[k], O = sizes[k + 1], x = A[k], back = new Float32Array(I), w = W[k], gw = G[k], gb = G[3 + k]; for (let o = 0; o < O; o++) { const q = g[o] * (k < 2 && A[k + 1][o] < 0 ? .05 : 1); if (!q) continue; gb[o] += q; for (let i = 0, p = o * I; i < I; i++, p++) { gw[p] += q * x[i]; back[i] += q * w[p]; } } g = back; }
    }
    const rate = .002 * (s < 200 ? s / 200 : .5 + .5 * Math.cos(Math.PI * s / steps)) + 1e-5, c1 = 1 - .9 ** s, c2 = 1 - .999 ** s; all.forEach((a, k) => { const g = G[k], m = M[k], v = V[k]; for (let i = 0; i < a.length; i++) { const q = g[i] / batch; m[i] = .9 * m[i] + .1 * q; v[i] = .999 * v[i] + .001 * q * q; a[i] -= rate * m[i] / c1 / (Math.sqrt(v[i] / c2) + 1e-8); } });
    if (s % 2500 === 0) { console.log(`${s}/${steps} loss ${(loss / batch / 2500).toFixed(3)} ${((Date.now() - t0) / 1000).toFixed(0)} s`); loss = 0; }
  }
  // how good it is on new examples that it has not seen
  seed = 991; const report = {}; for (const coarse of [false, true]) { const T = Array.from({ length: K + 1 }, () => new Array(K + 1).fill(0)); let facing = 0, cars = 0, off = 0, long = 0; for (let i = 0; i < 12000; i++) { const e = example(coarse), r = run(net, e.input), best = r.p.indexOf(Math.max(...r.p)); T[e.kind][best]++; if (e.kind < K) { cars++; facing += (r.front > .5) === e.front > 0; off += Math.abs(r.shift - e.shift); long += Math.abs(r.l - e.l); } }
    const names = [...types, 'other'], right = T.reduce((s, r, i) => s + r[i], 0) / 12000; report[coarse ? '1 m' : '0.5 m'] = { right: +right.toFixed(3), front: +(facing / cars).toFixed(3), middle: +(off / cars).toFixed(2), length: +(long / cars).toFixed(2), each: Object.fromEntries(names.map((n, i) => [n, +(T[i][i] / T[i].reduce((a, b) => a + b)).toFixed(2)])) };
    console.log(coarse ? '\ncells of 1 m' : '\ncells of 0.5 m', JSON.stringify(report[coarse ? '1 m' : '0.5 m'])); console.log('is \\ taken for'.padEnd(16) + names.map(n => n.slice(0, 6).padStart(7)).join('')); T.forEach((r, i) => console.log(names[i].padEnd(16) + r.map(v => String(Math.round(v / r.reduce((a, b) => a + b) * 100)).padStart(7)).join(''))); }
  const short = a => Array.from(a, v => +v.toFixed(4)); fs.writeFileSync(to, JSON.stringify({ note: 'Made by tools/cars/train_types.mjs from simulated scans. tested: share of new simulated scans it gets right.', types, sizes, tested: report, W: W.map(short), B: B.map(short) })); console.log('wrote', to, fs.statSync(to).size);
}
