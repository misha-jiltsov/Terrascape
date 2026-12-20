// The parts that fronts repeat thousands of times: a box on a wall, a pane of glass, the inside of a hole. Each is stored as a place and a colour only, and the graphics chip draws one shape many times,
// which takes about a tenth of the memory of drawing every part on its own.
import * as THREE from '../../three.module.js';
import { forMany } from '../render/materials.js';

const shape = (faces) => { const p = [], n = []; for (const [a, b, c, d, k] of faces) for (const q of [a, b, c, a, c, d]) { p.push(...q); n.push(...k); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(p.length).fill(255), 3, true)); return g; };
const A = [0, 0, 0], B = [1, 0, 0], C = [1, 1, 0], D = [0, 1, 0], E = [0, 0, 1], F = [1, 0, 1], G = [1, 1, 1], H = [0, 1, 1]; // along, up, out
const SHAPES = {
  box: () => shape([[E, F, G, H, [0, 0, 1]], [A, E, H, D, [-1, 0, 0]], [F, B, C, G, [1, 0, 0]], [H, G, C, D, [0, 1, 0]], [A, B, F, E, [0, -1, 0]]]),
  pane: () => shape([[A, B, C, D, [0, 0, 1]]]),
  niche: () => shape([[A, D, H, E, [1, 0, 0]], [F, G, C, B, [-1, 0, 0]], [H, D, C, G, [0, -1, 0]], [A, E, F, B, [0, 1, 0]]]),
  // a round pipe that stands up, and half a pipe lying along the wall, open above
  tube: () => { const f = []; for (let i = 0; i < 8; i++) { const p = k => { const t = k * Math.PI / 4; return [.5 + .5 * Math.cos(t), .5 - .5 * Math.sin(t), Math.cos(t), -Math.sin(t)]; }, [x0, z0, a0, b0] = p(i), [x1, z1, a1, b1] = p(i + 1); f.push([[x1, 0, z1], [x0, 0, z0], [x0, 1, z0], [x1, 1, z1], [(a0 + a1) / 2, 0, (b0 + b1) / 2]]); } return shape(f); },
  trough: () => { const f = [[[0, .8, 1], [1, .8, 1], [1, .8, 0], [0, .8, 0], [0, 1, 0]]]; for (let i = 0; i < 5; i++) { const p = k => { const t = k * Math.PI / 5; return [1 - Math.sin(t), .5 + .5 * Math.cos(t), Math.cos(t), -Math.sin(t)]; }, [y0, z0, c0, d0] = p(i), [y1, z1, c1, d1] = p(i + 1); f.push([[0, y1, z1], [1, y1, z1], [1, y0, z0], [0, y0, z0], [0, (d0 + d1) / 2, (c0 + c1) / 2]]); } f.push([A, E, [0, 1, 1], D, [-1, 0, 0]], [F, B, C, G, [1, 0, 0]]); return shape(f); },
}, made = {};
export const KINDS = Object.keys(SHAPES);

// A growing list of one kind of piece
export class Pieces {
  constructor() { this.m = []; this.c = []; this.v = []; }
  // f: the frame of a wall (see houseShapes.js), then from and to along it, up it and out of it
  put(f, u0, u1, v0, v1, w0, w1, color, from, skin = 0, seed = 0) { const o = f.at(u0, v0, w0), x = f.at(u1, v0, w0), y = f.at(u0, v1, w0), z = f.at(u0, v0, w1); for (const q of [x, y, z]) this.m.push(q[0] - o[0], q[2] - o[2], o[1] - q[1], 0); this.m.push(o[0], o[2], -o[1], 1); this.c.push(color[0], color[1], color[2]); this.v.push(from[0], from[1], skin, seed); }
  get count() { return this.v.length / 4; }
  // Plain arrays, ready to be handed over by a background worker
  data(hand) { const n = this.count; if (!n) return null; const m = new Float32Array(this.m), c = new Uint16Array(n * 4), v = new Uint8Array(n * 4); let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) { for (let e = 0; e < 3; e++) { c[i * 4 + e] = Math.max(0, Math.min(1, this.c[i * 3 + e])) * 65535; const q = m[i * 16 + 12 + e]; let lo = q, hi = q; for (let k = 0; k < 3; k++) { const d = m[i * 16 + k * 4 + e]; if (d < 0) lo += d; else hi += d; } a[e] = Math.min(a[e], lo); b[e] = Math.max(b[e], hi); } c[i * 4 + 3] = 65535; for (let e = 0; e < 4; e++) v[i * 4 + e] = this.v[i * 4 + e]; }
    hand?.push(m.buffer, c.buffer, v.buffer); return { m, c, v, n, s: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2] }; }
}
export const sizeOf = d => d.m.byteLength + d.c.byteLength + d.v.byteLength;
// The mesh that draws such a list
export function piecesMesh(kind, d, material) {
  const base = made[kind] ||= SHAPES[kind](), g = new THREE.BufferGeometry(); for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); g.setAttribute('prov', new THREE.InstancedBufferAttribute(d.v, 4));
  const o = new THREE.InstancedMesh(g, forMany(material), 0); o.instanceMatrix = new THREE.InstancedBufferAttribute(d.m, 16); o.instanceColor = new THREE.InstancedBufferAttribute(d.c, 4, true); o.count = d.n; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(d.s[0], d.s[1], d.s[2]), d.s[3]); o.matrixAutoUpdate = false; return o;
}
