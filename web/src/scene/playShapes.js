// Play equipment and garden things, made in Blender by tools/play/make_play.py and kept in web/play/models.bin. They become ordinary street things (streetShapes.js)
import * as THREE from '../../three.module.js';
import { THINGS } from './streetShapes.js';
const FAR = { pump: 260, multiplay: 320, climber: 300, swing: 240, shed: 200, gardenset: 120, dryer: 130, trampoline: 170 };
export async function loadPlayShapes(path = 'play/models.bin') {
  const r = await fetch(path); if (!r.ok) throw new Error(`The play models could not be loaded (${r.status})`); const b = await r.arrayBuffer(), size = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, size))), start = 4 + size;
  for (const { name, at, v, i } of head.models) { let o = start + at; const P = new Int16Array(b.slice(o, o + v * 6)), p = new Float32Array(v * 3); for (let k = 0; k < p.length; k++) p[k] = P[k] / 8192; o += v * 6 + (v * 6 & 3 ? 4 - (v * 6 & 3) : 0);
    const N = new Int8Array(b, o, v * 4), n = new Int8Array(v * 3); o += v * 4; const C = new Uint8Array(b, o, v * 4), c = new Float32Array(v * 3); o += v * 4; for (let k = 0; k < v; k++) for (let e = 0; e < 3; e++) { n[k * 3 + e] = N[k * 4 + e]; c[k * 3 + e] = (C[k * 4 + e] / 255) ** 2; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b.slice(o, o + i * 2)), 1)); g.computeBoundingSphere(); THINGS[name] = { far: FAR[name] || 220, make: () => g }; }
}
