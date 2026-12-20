// The few trees nearest to the viewer, with every spray of leaves folded and hanging on its twig (crown.js). How many there are is fixed, so that a forest costs no more than a street.
// The same trees in trees.js and forest.js vanish meanwhile: their leaf materials leave out what stands nearer than CLOSE.w to CLOSE.xyz. Their shadows stay as they were.
import * as THREE from '../../three.module.js';
import { ESTIMATED } from '../data/provenance.js';
import { tag } from '../render/materials.js';
import { leafPicture } from './leafPictures.js';
import { barkMaterial } from './bark.js';
import { LEAF_HEAD, LEAF_REAL } from '../render/realistic.js';

const CLOSE = { value: new THREE.Vector4(0, 0, 0, 0) }, FAR = 34;
const AUTUMN = 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.75,.3,.05)*(.4+dot(diffuseColor.rgb,vec3(2.2))),season*step(.35,hs(floor(vW.xz/9.))));';
// The material of leaves. part: 'close' for the trees here, 'fine' for sprays and 'simple' for clusters farther away; 'tuft' for clusters of what closeTrees does not know, such as bushes
const made = {};
export const leafMaterial = (kind, part, from = [ESTIMATED, ESTIMATED]) => made[kind + part + from] ||= Object.assign(tag(new THREE.MeshLambertMaterial({ map: leafPicture(/simple|tuft/.test(part) && kind !== 'needle' && kind !== 'palm' ? kind : kind + '-spray'), alphaTest: .42, vertexColors: true, side: THREE.DoubleSide }), '.35,.85,.35', from, {
  key: 'leaves' + /close|tuft/.test(part) + (kind === 'palm' || kind === 'needle') + from, soft: true, uniforms: { closeTo4: CLOSE }, vertexHead: 'uniform float time;uniform vec4 closeTo4;',
  vertex: `transformed.x+=sin(time*1.3+instanceMatrix[3].x+position.y*3.)*.012;${/close|tuft/.test(part) ? '' : 'if(distance(instanceMatrix[3].xz,closeTo4.xz)<closeTo4.w)transformed=vec3(0.);'}`, fragmentHead: LEAF_HEAD, fragment: (kind === 'palm' || kind === 'needle' ? '' : AUTUMN) + LEAF_REAL,
}), { shadowSide: THREE.DoubleSide });

// sources: functions (x, z, far, add) that call add(distance, tree) with tree { m matrix of the crown, c colour, shape (from crown.js), leaf kind, bark its colour }
export function closeTrees(stage) {
  const sources = [], sets = new Map(), last = new THREE.Vector3(1e9, 0, 0), bark = barkMaterial(); let count = 0, stale = true, most = 0, near = 1;
  const meshOf = (shape, leaf, n) => { let s = sets.get(shape); if (!s) sets.set(shape, s = new Map()); let m = s.get(leaf); if (!m || m.instanceMatrix.count < n) { if (m) { stage.layers.trees.remove(m); m.dispose(); } m = new THREE.InstancedMesh(leaf === 'twigs' ? shape.twigs : shape.close, leaf === 'twigs' ? bark : leafMaterial(leaf, 'close'), Math.max(8, n)); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; m.setColorAt(0, new THREE.Color()); s.set(leaf, m); stage.layers.trees.add(m); } return m; };
  const F = {
    onChange() {}, sources, get count() { return count; }, again() { if (stale) return; stale = true; queueMicrotask(() => { if (stale && most) { F.update(last.clone(), near); F.onChange(); } }); } /* trees came or went */, at: CLOSE.value,
    update(pos, q) {
      near = q; const n = Math.round(Math.min(60, Math.max(6, 18 * q ** .8)));
      if (!stale && n === most && last.distanceToSquared(pos) < 2) return; stale = false; most = n; last.copy(pos); const found = []; for (const f of sources) f(pos.x, pos.z, FAR, (d, t) => found.push([d, t])); found.sort((a, b) => a[0] - b[0]);
      const use = found.slice(0, n), w = use.length ? found.length > use.length ? (found[use.length - 1][0] + found[use.length][0]) / 2 : FAR : 0; CLOSE.value.set(pos.x, pos.y, pos.z, w); count = use.length;
      const groups = new Map(); for (const [, t] of use) { const k = groups.get(t.shape) || groups.set(t.shape, new Map()).get(t.shape); for (const l of t.shape.twigs ? [t.leaf, 'twigs'] : [t.leaf]) (k.get(l) || k.set(l, []).get(l)).push(t); } for (const s of sets.values()) for (const m of s.values()) m.visible = false;
      for (const [shape, k] of groups) for (const [leaf, list] of k) { const m = meshOf(shape, leaf, list.length); list.forEach((t, i) => { m.setMatrixAt(i, t.m); m.setColorAt(i, leaf === 'twigs' ? t.bark : t.c); }); m.count = list.length; m.visible = true; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
    },
  }; return F;
}
