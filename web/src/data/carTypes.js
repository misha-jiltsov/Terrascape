// Which type each parked car is, read from the laser scan by a small network (trained by tools/cars/train_types.mjs). Cars that are none of our types are left out.
export const ALONG = Array.from({ length: 15 }, (_, i) => i * .5 - 3.5), ACROSS = [-1, -.5, 0, .5, 1]; // where the heights around a car are read, in metres from its middle

// The heights around (x, y), looking along the angle a, as the network wants them. height(x, y): metres above the ground
export function readCar(x, y, a, height) {
  const c = Math.cos(a), s = Math.sin(a), r = new Float32Array(ALONG.length * ACROSS.length); let n = 0;
  for (const u of ALONG) for (const v of ACROSS) r[n++] = Math.max(0, Math.min(3, height(x + c * u - s * v, y + s * u + c * v))) - .9;
  return r;
}
// → { p: how likely each type is (the last one is "none of them"), front: how likely the car faces that way, shift: metres its middle lies further ahead, l: its length }
export function run({ types, sizes, W, B }, input) {
  let x = input; for (let k = 0; k < W.length; k++) { const I = sizes[k], O = sizes[k + 1], z = new Float32Array(O), w = W[k]; for (let o = 0; o < O; o++) { let q = B[k][o]; for (let i = 0, p = o * I; i < I; i++, p++) q += w[p] * x[i]; z[o] = k < W.length - 1 && q < 0 ? q * .05 : q; } x = z; }
  const K = types.length, top = Math.max(...x.subarray(0, K + 1)), e = Array.from(x.subarray(0, K + 1), v => Math.exp(v - top)), sum = e.reduce((a, b) => a + b); return { p: e.map(v => v / sum), front: 1 / (1 + Math.exp(-x[K + 1])), shift: x[K + 2], l: x[K + 3] + 4.5 };
}

// Gives every car its type, front, length and middle. Answers the cars that stay. Both ways of looking are asked and averaged, so that the answer does not depend on which way the finder happened to look
// lon: degrees east. Pickups are common in the Americas and rare elsewhere, so elsewhere the scan has to show one clearly
export function typeCars(net, cars, { S, G, N, C, HALF, lon = 0 }) {
  const height = (x, y) => { const i = Math.floor((x + HALF) / C), j = Math.floor((y + HALF) / C); return i < 0 || j < 0 || i >= N || j >= N ? 0 : S[j * N + i] - G[j * N + i]; }, keep = [], none = net.types.length, usual = net.types.map(t => t === 'pickup' && lon > -30 ? .12 : 1).concat(1);
  for (const c of cars) {
    if (c.guess) { keep.push(c); continue; }
    const a = run(net, readCar(c.x, c.y, c.a, height)), b = run(net, readCar(c.x, c.y, c.a + Math.PI, height)), w = a.p.map((v, i) => (v + b.p[i]) * usual[i]), sum = w.reduce((s, v) => s + v), p = w.map(v => v / sum), front = (a.front + 1 - b.front) / 2, shift = (a.shift - b.shift) / 2;
    let best = 0; for (let i = 1; i < none; i++) if (p[i] > p[best]) best = i; if (p[none] > .5 || p[best] < .25 * (1 - p[none])) continue; // a hedge, a shed, or nothing that can be told
    const m = Math.max(-1, Math.min(1, shift)); c.x += Math.cos(c.a) * m; c.y += Math.sin(c.a) * m; c.style = net.types[best]; c.sure = p[best] / (1 - p[none]); c.l = Math.round((a.l + b.l) * 50) / 100; if (front < .5) c.a += c.a > 0 ? -Math.PI : Math.PI; c.front = Math.max(front, 1 - front); keep.push(c);
  }
  return keep;
}
