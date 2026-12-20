// Leaves on trimmed hedges. street.js makes the body of a hedge, which is all one sees from far away; here, near the viewer, sprays of leaves stick out of its sides and its top.
// They come in patches of PATCH metres that cover each face like tiles, so a hedge of any length and height has leaves of the same size.
import * as THREE from '../../three.module.js';
import { ESTIMATED } from '../data/provenance.js';
import { growPatch } from './crown.js';
import { leafMaterial } from './closeTrees.js';

const PATCH = .6, NEAR = 15, FAR = 60, MOST = [700, 3200]; // how far the folded and the flat sprays reach, and how many patches there may be of each
const random = (x, y, k) => { const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };

export function addHedges(stage, place, fences) {
  const list = fences.filter(f => f.kind === 5 && Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]) > .05); if (!list.length) return null;
  const shapes = growPatch({ seed: 29, size: PATCH }), material = leafMaterial('broad', 'close', [ESTIMATED, ESTIMATED]), sets = [shapes.close, shapes.fine].map((g, i) => { const m = new THREE.InstancedMesh(g, material, MOST[i]); m.setColorAt(0, new THREE.Color()); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; m.count = 0; stage.layers.streets.add(m); return m; });
  // the patches of one hedge, worked out when the viewer first comes near
  const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), C = new THREE.Color(), made = new Map();
  const patchesOf = f => {
    let out = made.get(f); if (out) return out; out = []; const l = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), u = [(f.b[0] - f.a[0]) / l, (f.b[1] - f.a[1]) / l], v = [-u[1], u[0]], n = Math.max(1, Math.round(l / PATCH)), rows = Math.max(1, Math.round(f.h / PATCH)), cols = Math.max(1, Math.round(f.thick / PATCH)), half = f.thick / 2 - .005;
    // at: along, across, up. x and z: the directions along the patch and out of it, as [along, across, up]
    const put = (along, across, up, x, z, w, h, low) => {
      const px = f.a[0] + u[0] * along + v[0] * across, py = f.a[1] + u[1] * along + v[1] * across, ground = f.z ?? place.ground(f.a[0] + u[0] * along, f.a[1] + u[1] * along) + (f.up || 0), world = (a, t) => t.set(u[0] * a[0] + v[0] * a[1], a[2], -(u[1] * a[0] + v[1] * a[1]));
      world(x, X); world(z, Z); Y.crossVectors(Z, X); const r = k => random(px, py + up, k), flip = r(1) < .5 ? -1 : 1; X.multiplyScalar(flip * w / PATCH); Y.multiplyScalar(h / PATCH); M.makeBasis(X, Y, Z); M.setPosition(px, ground + up, -py);
      const t = f.t.map(c => (c / 255) ** 2 * 2.5), shade = (.86 + .28 * r(2)) * low; out.push({ x: px, y: ground + up, z: -py, m: M.clone(), c: C.clone().setRGB(t[0] * shade * (.9 + .25 * r(3)), t[1] * shade, t[2] * shade) });
    };
    for (let i = 0; i < n; i++) { const s = (i + .5) * l / n; for (const side of [-1, 1]) for (let k = 0; k < rows; k++) put(s, side * half, (k + .5) * (f.h - .04) / rows, [side < 0 ? 1 : -1, 0, 0], [0, side, 0], l / n, f.h / rows, .72 + .28 * (k + 1) / rows); for (let k = 0; k < cols; k++) put(s, ((k + .5) / cols - .5) * f.thick, f.h - .01, [1, 0, 0], [0, 0, 1], l / n, f.thick / cols, 1.08); }
    for (const end of [0, 1]) for (let k = 0; k < rows; k++) for (let c = 0; c < cols; c++) put(end ? l - .01 : .01, ((c + .5) / cols - .5) * f.thick, (k + .5) * (f.h - .04) / rows, [0, end ? 1 : -1, 0], [end ? 1 : -1, 0, 0], f.thick / cols, f.h / rows, .72 + .28 * (k + 1) / rows);
    made.set(f, out); return out;
  };
  const fill = (m, l) => { l.forEach((p, i) => { m.setMatrixAt(i, p.m); m.setColorAt(i, p.c); }); m.count = l.length; m.visible = l.length > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; };
  return { get count() { return sets.map(m => m.count); }, total: list.length, update(pos, near) {
    const q = Math.min(1.6, Math.max(.5, near)), far = FAR * q, close = NEAR * q, found = []; for (const f of list) { const x = f.b[0] - f.a[0], y = f.b[1] - f.a[1], t = Math.min(1, Math.max(0, ((pos.x - f.a[0]) * x + (-pos.z - f.a[1]) * y) / (x * x + y * y))); if (Math.hypot(f.a[0] + x * t - pos.x, f.a[1] + y * t + pos.z) < far) for (const p of patchesOf(f)) { const d = Math.hypot(p.x - pos.x, p.y - pos.y, p.z - pos.z); if (d < far) found.push([d, p]); } }
    found.sort((a, b) => a[0] - b[0]); let k = 0; while (k < found.length && k < MOST[0] * q / 1.6 && found[k][0] < close) k++; fill(sets[0], found.slice(0, k).map(p => p[1])); fill(sets[1], found.slice(k, k + MOST[1]).map(p => p[1]));
  } };
}
