// Low bushes on the beds of a park. The map says where scrub and beds are and the scan where trees stand close together; every single bush is made up.
import * as THREE from '../../three.module.js';
import { INVENTED } from '../data/provenance.js';
import { insideOf } from '../data/streets.js';
import { MULCH } from '../data/cover.js';
import { growBush } from './crown.js';
import { leafMaterial } from './closeTrees.js';
import { barkMaterial } from './bark.js';

const GREEN = [[.2, .27, .1], [.15, .23, .1], [.27, .31, .13], [.28, .29, .13], [.18, .27, .12]];

export function addShrubs(stage, { D, ground, HALF, cover, streets, houseAt }) {
  if (!cover || !streets) return null; const scrub = streets.details.areas.filter(a => a.k === 'scrub').map(a => a.p), list = [], hash = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
  const G = 1.9, n = Math.floor(2 * HALF / G); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + .15 + .7 * hash(i, j, 1)) * G - HALF, y = (j + .15 + .7 * hash(i, j, 2)) * G - HALF, o = Math.min(cover.n - 1, (y + HALF) / cover.cell | 0) * cover.n + Math.min(cover.n - 1, (x + HALF) / cover.cell | 0); if (cover.of[o] !== MULCH) continue;
    // bushes grow in groups, with bare mulch between them
    const wild = scrub.some(p => insideOf(x, y, p)), clump = .5 + .5 * Math.sin(x * .31 + 2 * Math.sin(y * .17)) * Math.cos(y * .27 + 1.7 * Math.sin(x * .13)); if (hash(i, j, 3) > (wild ? .75 : clump > .55 ? .6 : .07)) continue;
    const r = (wild ? .6 : .45) + .55 * hash(i, j, 4), q = streets.at(x, y); if (q.F < r + .2 || q.R < r + .5 || q.P < r || q.V < r + .2 || q.A < r + .4 || houseAt(x, y) >= 0 || houseAt(x + r, y) >= 0 || houseAt(x - r, y) >= 0) continue;
    list.push({ x, y, r, h: r * (.75 + .7 * hash(i, j, 5)), v: hash(i, j, 6) });
  }
  if (!list.length) return null;
  // Squares of 18 m, each with bushes of one growth, turned and stretched: folded sprays and twigs in the squares next to the viewer, flat ones beyond, a few clusters far away
  const shapes = [83, 97, 131].map(growBush), parts = ['close', 'close', 'tuft'].map(p => leafMaterial('broad', p, [INVENTED, INVENTED])), bark = barkMaterial(), squares = new Map(), sets = [], at = v => Math.floor(v / 18); bark.color.set(0x5b4a3a); for (const s of list) { const k = at(s.y) * 100003 + at(s.x); (squares.get(k) || squares.set(k, []).get(k)).push(s); }
  const m = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(); for (const [k, part] of squares) {
    const shape = shapes[(k % 3 + 3) % 3], box = new THREE.Box3(), make = (g, mat) => new THREE.InstancedMesh(g, mat, part.length), levels = ['close', 'fine', 'simple'].map((p, i) => make(shape[p], parts[i])), wood = make(shape.wood, bark), twigs = make(shape.twigs, bark);
    // the foot of the bush lies a little below the ground, so that its leaves come down to it
    part.forEach((s, i) => { const z = ground(s.x, s.y); m.compose(new THREE.Vector3(s.x, z + s.h * .4, -s.y), turn.setFromAxisAngle(up, s.v * 6.28), new THREE.Vector3(s.r * 1.08, s.h * .62, s.r * 1.08)); levels[0].setMatrixAt(i, m); const t = GREEN[s.v * GREEN.length | 0]; levels[0].setColorAt(i, c.setRGB(...t).multiplyScalar(1.25 + .6 * (s.v * 7 % 1))); box.expandByPoint(new THREE.Vector3(s.x - 1.2, z, -s.y - 1.2)); box.expandByPoint(new THREE.Vector3(s.x + 1.2, z + s.h + .2, 1.2 - s.y)); });
    const ball = box.getBoundingSphere(new THREE.Sphere()); for (const o of [...levels, wood, twigs]) { o.instanceMatrix = levels[0].instanceMatrix; if (o !== wood && o !== twigs) o.instanceColor = levels[0].instanceColor; o.boundingSphere = ball; o.castShadow = o !== twigs; o.receiveShadow = true; o.matrixAutoUpdate = false; o.visible = false; stage.layers.trees.add(o); } levels[2].visible = true; sets.push({ box, levels, wood, twigs });
  }
  return { count: list.length, update(pos, near) { for (const { box, levels, wood, twigs } of sets) { const d = box.distanceToPoint(pos) / Math.max(.4, near), l = d < 9 ? 0 : d < 38 ? 1 : 2; levels.forEach((o, i) => { o.visible = i === l; }); wood.visible = l < 2; twigs.visible = l === 0; } } };
}
