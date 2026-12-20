// Street lamps that light what is around them: ground, walls, trees and cars. One picture holds it all, so that a material needs no more than one extra texture:
//   rows 0 to n-1   a grid over the place; each cell names the four lamps that matter most there (number + 1, 0 for none)
//   below           each lamp in 1 + WAYS / 4 pixels: where its head is and how far it reaches, then how far it is to the first wall in every direction, so that a lamp does not light the garden behind a house
// The shader that reads it stands in render/materials.js. Where a lamp stands comes from the map or is predicted (data/layout.js); how bright it is and its colour are made up.
import * as THREE from '../../three.module.js';
import { U } from '../render/materials.js';

export const WAYS = 64, REACH = 20;
// Where the light comes out: ahead of the pole and above the ground, as the models in streetShapes.js are built
const HEAD = { us: [2.3, 8.45], nl: [0, 5.35], other: [.95, 6.1] };
const STEP = .5, EACH = 1 + WAYS / 4;

export function lightStreets(place, props, land) {
  const list = props.filter(p => p.kind === 'lamp'), { HALF, houseAt } = place; if (!list.length) { U.lampGrid.value.set(0, 1, 0, 0); return 0; }
  const n = Math.max(8, Math.min(256, Math.ceil(2 * HALF / 12))), cell = 2 * HALF / n, W = Math.max(n, EACH * 8), row = Math.floor(W / EACH), H = n + Math.ceil(list.length / row), a = new Float32Array(W * H * 4), [ahead, up] = HEAD[land] || HEAD.other, near = new Map();
  list.forEach((p, i) => {
    const s = p.s || 1, x = p.p[0] + Math.cos(p.a) * ahead * s, y = p.p[1] + Math.sin(p.a) * ahead * s, o = ((n + Math.floor(i / row)) * W + (i % row) * EACH) * 4; a.set([x, p.z + up * s, -y, REACH], o);
    for (let k = 0; k < WAYS; k++) { const w = k / WAYS * 2 * Math.PI, u = Math.cos(w), v = Math.sin(w); let out = houseAt(x, y) < 0, t = 0; for (; t < REACH; t += STEP) { const inside = houseAt(x + u * t, y + v * t) >= 0; if (inside && out) break; if (!inside) out = true; } a[o + 4 + k] = t; }
    const at = v => Math.floor((v + HALF) / cell); for (let j = Math.max(0, at(y - REACH)); j <= Math.min(n - 1, at(y + REACH)); j++) for (let c = Math.max(0, at(x - REACH)); c <= Math.min(n - 1, at(x + REACH)); c++) { const d = Math.hypot((c + .5) * cell - HALF - x, (j + .5) * cell - HALF - y); if (d > REACH + cell * .71) continue; const key = j * W + c; (near.get(key) || near.set(key, []).get(key)).push([d, i + 1]); }
  });
  for (const [key, l] of near) l.sort((p, q) => p[0] - q[0]).slice(0, 4).forEach((q, k) => { a[key * 4 + k] = q[1]; });
  const t = new THREE.DataTexture(a, W, H, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; U.lampMap.value.dispose(); U.lampMap.value = t; U.lampGrid.value.set(n, HALF, row, list.length); return list.length;
}
