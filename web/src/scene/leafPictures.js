// Pictures of twigs with leaves, one for each kind of tree, drawn on this computer in greys; the colour comes from the tree. A picture gets its smaller versions here as well:
// left to the graphics card, leaves melt away in them and a crown gets thinner with distance. Here each smaller version keeps as much leaf as the first.
import * as THREE from '../../three.module.js';

const CUT = .42, SIZE = 512, random = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
// outlines of a leaf of length 1 that grows from 0,0 along y
const SHAPES = {
  oval: g => { g.moveTo(0, 0); g.bezierCurveTo(.36, .22, .33, .72, 0, 1); g.bezierCurveTo(-.33, .72, -.36, .22, 0, 0); },
  round: g => { g.moveTo(0, 0); g.bezierCurveTo(.5, .12, .5, .7, 0, 1); g.bezierCurveTo(-.5, .7, -.5, .12, 0, 0); },
  // five pointed lobes, as of a plane or a maple
  lobed: g => { g.moveTo(0, 0); for (const [x, y] of [[.16, .1], [.46, .06], [.36, .3], [.6, .52], [.3, .56], [.2, .72], [0, 1], [-.2, .72], [-.3, .56], [-.6, .52], [-.36, .3], [-.46, .06], [-.16, .1]]) g.lineTo(x, y); g.closePath(); },
  // a small leaf with a broad foot, as of a birch
  heart: g => { g.moveTo(0, 0); g.bezierCurveTo(.5, .05, .42, .5, 0, 1); g.bezierCurveTo(-.42, .5, -.5, .05, 0, 0); },
};
const KINDS = { broad: ['oval', 42, 5, 34, 14], plane: ['lobed', 27, 3, 50, 20], birch: ['heart', 50, 5, 22, 8] }; // outline, twigs, leaves on a twig, length of a leaf in pixels, and how much that varies

// Sprays for crowns seen close by: one branch that grows up from the middle of the lower edge, with side twigs and leaves
const SPRAYS = { broad: ['round', 10, 6, 46, 10], plane: ['lobed', 7, 4, 74, 15], birch: ['heart', 10, 7, 36, 8] }; // outline, side twigs on each side, leaves on a twig, length of a leaf in pixels, and how much that varies
function leaf(g, shape, s, v, r) {
  g.scale(s, s); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); SHAPES[shape](g); g.fill(); g.save(); g.clip(); g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(r() < .5 ? -1 : 0, 0, 1, 1); g.restore(); // one half of a leaf lies in its own shade
  g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = .028; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, .92); for (const t of [.2, .36, .52, .68]) { g.moveTo(0, t); g.lineTo(.2, t + .14); g.moveTo(0, t); g.lineTo(-.2, t + .14); } g.stroke();
}
function drawSpray(g, kind, r) {
  const M = SIZE / 2, twig = (x, y, X, Y, w, v = 96) => { g.strokeStyle = `rgb(${v},${v * .9 | 0},${v * .78 | 0})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); }; g.translate(M, SIZE); g.scale(1, -1);
  if (kind === 'palm') { // a feathered frond: narrow leaflets in two rows
    for (let k = 0; k < 120; k++) { const t = k / 120, s = k % 2 ? 1 : -1, l = 236 * Math.sin(Math.PI * (.1 + .86 * t)) ** .7 * (.9 + .15 * r()), a = .95 - .55 * t + .12 * (r() - .5), y = 18 + t * 455, v = 135 + r() * 100 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(0, y - 4); g.quadraticCurveTo(s * l * .5, y + l * .5 * (1 - a) + 1, s * l * .97, Math.min(508, y + l * (1 - a) * .9)); g.quadraticCurveTo(s * l * .45, y + l * .5 * (1 - a) + 11, 0, y + 5); g.fill(); } twig(0, 0, 0, 480, 8, 190); return;
  }
  if (kind === 'needle') { const needles = (x, y, a, l, n) => { const u = Math.cos(a), w = Math.sin(a); twig(x, y, x + u * l, y + w * l, 5, 92); for (let t = 2; t < l; t += 3.6) { const v = 115 + r() * 110 | 0, q = n * (1 - .5 * t / l) * (.85 + .3 * r()); g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 3; g.beginPath(); for (const s of [-1, 1]) { const b = a + s * .95; g.moveTo(x + u * t, y + w * t); g.lineTo(x + u * t + Math.cos(b) * q, y + w * t + Math.sin(b) * q); } g.stroke(); } };
    for (let k = 0; k < 13; k++) { const t = k / 13; for (const s of [-1, 1]) needles(0, 20 + t * 400, Math.PI / 2 - s * (.95 - .3 * t), 218 * (1 - .78 * t) * (.85 + .3 * r()), 24); } needles(0, 0, Math.PI / 2, 482, 26); return; }
  const [shape, sides, many, long, more] = SPRAYS[kind], list = [], bend = t => Math.sin(t * 3) * 12; let x = 0, y = 0; for (let k = 1; k <= 12; k++) { const X = bend(k / 12), Y = k / 12 * 440; twig(x, y, X, Y, 8 - 5 * k / 12); x = X; y = Y; }
  for (let k = 0; k < sides; k++) for (const s of [-1, 1]) {
    const t = .08 + .84 * (k + .25 + .25 * s + .2 * r()) / sides, a = Math.PI / 2 - s * (1.05 - .45 * t + .25 * (r() - .5)), l = 205 * Math.sin(Math.PI * Math.min(1, .28 + .68 * t)) ** .8 * (.8 + .3 * r()), X = bend(t), Y = t * 440; twig(X, Y, X + Math.cos(a) * l, Y + Math.sin(a) * l, 3);
    for (let i = 0; i <= many; i++) { const q = (i + .5) / (many + .5), e = i === many ? 0 : (i % 2 ? 1 : -1) * (.95 + .5 * r()); list.push([X + Math.cos(a) * l * Math.min(1, q), Y + Math.sin(a) * l * Math.min(1, q), a + e]); }
  } for (const e of [-.7, .6, 0]) list.push([bend(1), 435, Math.PI / 2 + e]);
  list.sort(() => r() - .5); list.forEach(([x, y, a], i) => { const v = Math.min(250, 112 + 105 * i / list.length + r() * 45) | 0, s = Math.min(long + (r() - .5) * 2 * more, SIZE - 4 - y > 20 ? 1e3 : 20); g.save(); g.translate(x, y); g.rotate(a - Math.PI / 2); leaf(g, shape, s, v, r); g.restore(); });
}

function draw(kind) {
  const c = document.createElement('canvas'); c.width = c.height = SIZE; const g = c.getContext('2d', { willReadFrequently: true }), r = random(kind.length * 31 + 7), M = SIZE / 2; g.lineCap = 'round';
  if (kind.endsWith('-spray')) { drawSpray(g, kind.slice(0, -6), r); return g.getImageData(0, 0, SIZE, SIZE); }
  if (kind === 'needle') for (let i = 0; i < 30; i++) { // a spray of fir: needles on both sides of a twig
    const a = r() * 6.28, d = Math.sqrt(r()) * 150, l = 80 + r() * 50, v = 130 + r() * 90 | 0; g.save(); g.translate(M + Math.cos(a) * d, M + Math.sin(a) * d); g.rotate(a + (r() - .5) * 1.4 - Math.PI / 2); g.translate(0, -l / 2); g.strokeStyle = 'rgb(105,96,84)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, l); g.stroke(); g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 3.4; g.beginPath(); for (let t = 3; t < l; t += 4.2) { const n = 25 * (1 - .55 * t / l); for (const s of [-1, 1]) { g.moveTo(0, t); g.lineTo(s * n, t + n * .55); } } g.stroke(); g.restore(); }
  else { const [shape, twigs, many, long, more] = KINDS[kind]; for (let i = 0; i < twigs; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 196, x = M + Math.cos(a) * d, y = M + Math.sin(a) * d, b = r() * 6.28, l = long * 1.1; g.strokeStyle = 'rgb(112,104,92)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); g.stroke();
    for (let k = 0; k < many; k++) { const s = long + (r() - .5) * 2 * more, v = 120 + r() * 130 | 0; g.save(); g.translate(x + Math.cos(b) * l * k / many, y + Math.sin(b) * l * k / many); g.rotate(b - 1.57 + (k % 2 ? .75 : -.75) + (r() - .5) * .5); g.scale(s, s); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); SHAPES[shape](g); g.fill(); g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = .03; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, .92); for (const t of [.25, .45, .65]) { g.moveTo(0, t); g.lineTo(.2, t + .14); g.moveTo(0, t); g.lineTo(-.2, t + .14); } g.stroke(); g.restore(); }
  } }
  return g.getImageData(0, 0, SIZE, SIZE);
}
// each smaller version: the average of four, with the see-through part made denser until as much passes the cut as in the first
function smaller(first) {
  let sum = 0, n = 0, pass = 0; const a = first.data; for (let o = 0; o < a.length; o += 4) if (a[o + 3] > CUT * 255) { sum += a[o]; n++; } const grey = sum / n | 0, want = n / (a.length / 4); for (let o = 0; o < a.length; o += 4) if (a[o + 3] < 8) a[o] = a[o + 1] = a[o + 2] = grey; // what is see-through must not darken the edges
  const list = [first]; let from = first; for (let w = SIZE / 2; w >= 1; w /= 2) {
    const to = new ImageData(w, w), s = from.data, d = to.data, W = w * 2; for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) for (let i = 0; i < 4; i++) { const o = (y * 2 * W + x * 2) * 4 + i; d[(y * w + x) * 4 + i] = (s[o] + s[o + 4] + s[o + W * 4] + s[o + W * 4 + 4]) / 4; }
    const out = new ImageData(new Uint8ClampedArray(d), w, w); if (w > 2) { let lo = .5, hi = 6; for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; pass = 0; for (let o = 3; o < d.length; o += 4) if (d[o] * m > CUT * 255) pass++; if (pass / (w * w) < want) lo = m; else hi = m; } for (let o = 3; o < d.length; o += 4) out.data[o] = d[o] * hi; } list.push(out); from = to;
  } return list;
}
const made = new Map();
export function leafPicture(kind) {
  if (made.has(kind)) return made.get(kind); const list = smaller(draw(kind)), t = new THREE.Texture(list[0]); t.mipmaps = list; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; made.set(kind, t); return t;
}
