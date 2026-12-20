// Geometry on its way from a worker to the page: only its arrays travel, and they are handed over instead of copied.
import * as THREE from '../../three.module.js';

export const pack = (g, hand) => { const a = {}; for (const [k, v] of Object.entries(g.attributes)) { a[k] = [v.array, v.itemSize, v.normalized]; hand.push(v.array.buffer); } if (g.index) hand.push(g.index.array.buffer); if (!g.boundingSphere) g.computeBoundingSphere(); const s = g.boundingSphere; return { a, index: g.index?.array, s: [s.center.x, s.center.y, s.center.z, s.radius] }; };
export const bytesOf = g => { let n = g.index?.array.byteLength || 0; for (const k in g.attributes) n += g.attributes[k].array.byteLength; return n; };
export const unpack = p => { const g = new THREE.BufferGeometry(); for (const [k, [array, size, norm]] of Object.entries(p.a)) g.setAttribute(k, new THREE.BufferAttribute(array, size, norm)); if (p.index) g.setIndex(new THREE.BufferAttribute(p.index, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(p.s[0], p.s[1], p.s[2]), p.s[3]); return g; };
