// Trees, each at its scanned place, height and width. Crowns are grown in crown.js: near ones have sprays of leaves and limbs, far ones a simpler crown, and the nearest few come from closeTrees.js.
import * as THREE from '../../three.module.js';
import { MEASURED, ESTIMATED, INVENTED } from '../data/provenance.js';
import { clamp } from '../core/util.js';
import { insideOf } from '../data/streets.js';
import { makeTrunk } from './treeShapes.js';
import { growConifer, growCrown, growPalm, STEM } from './crown.js';
import { leafMaterial } from './closeTrees.js';
import { barkMaterial } from './bark.js';

const BARK = { plane: 0x8b897b, birch: 0xd8d5cb, palm: 0x6c5b47, cone: 0x57483e }, TINT = { plane: [.98, 1.02, .9], cone: [.62, .74, .95], birch: [1.15, 1.12, .95], palm: [.9, 1, .8] }, DARK = /purpurea|atropurp|nigra'|pissardii|crimson king/i; // the colour of bark and leaves where the city's list names the kind

export function addTrees(stage, { D, ground, HALF, about, streets }) {
  const parks = (streets?.details.areas || []).filter(a => /^(park|garden)$/.test(a.k));
  const shapes1 = about?.scans?.length && !/^(EA|AHN|CH|NRW|FR|VL)$/.test(about.scans[0].id); // a scan with many points per square metre shows how slim a tree is: tall and very slim ones are drawn as conifers
  const up = new THREE.Vector3(0, 1, 0), M4 = new THREE.Matrix4(), turn = new THREE.Quaternion(), leaves = [], stemSets = [], squaresOf = [];
  {
    const LEAF = t => t.k === 'cone' ? 'needle' : t.k === 'plane' ? 'plane' : t.k === 'birch' ? 'birch' : t.k === 'palm' ? 'palm' : 'broad', groups = new Map(), SMALL = { limbs: 8, branches: 24, twigs: 6, sprays: 5, long: .26, clump: .31, fine: 420, simple: 70 },
      shapes = [growCrown({ seed: 11 }), growCrown({ seed: 23, flat: .94 }), growCrown({ ...SMALL, seed: 37 }), growCrown({ ...SMALL, seed: 51 }), growCrown({ seed: 67, limbs: 6, branches: 12, twigs: 5, sprays: 5, long: .38, clump: .4, fine: 170, simple: 34 }), growConifer({ seed: 5 }), growPalm({ seed: 9 })],
      trunkMaterial = barkMaterial(),
      KINDS = [{ seed: 3 }, { seed: 19 }, { straight: true }, { palm: true }], trunks = KINDS.map(k => [makeTrunk(THREE, k), makeTrunk(THREE, { ...k, rings: 5, sides: 5 })]);
    D.trees.forEach((t, i) => { t.v = (Math.imul(i, 2654435761) >>> 0) / 4294967296; if (!t.k && shapes1 && parks.some(q => insideOf(t.x, t.y, q.p)) && t.h > 10 && t.r / t.h < .21) t.k = 'cone'; const gi = t.k === 'cone' ? 5 : t.k === 'palm' ? 6 : t.k === 'plane' && t.h > 7 ? (t.v < .5 ? 0 : 1) : t.r > 4.2 || t.h > 13 ? (t.v < .5 ? 0 : 1) : t.r > 1.5 ? (t.v < .5 ? 2 : 3) : 4, key = gi + LEAF(t); (groups.get(key) || groups.set(key, { gi, leaf: LEAF(t), whole: [] }).get(key)).whole.push(t); });
    // In squares of 70 m, each with its own fixed list of trees, so that squares outside the view are skipped and nothing is sent again while the viewer moves
    const K = Math.max(1, Math.round(2 * HALF / 70)), W = 2 * HALF / K, at = v => Math.min(K - 1, Math.max(0, Math.floor((v + HALF) / W)));
    const stems = new Map(); groups.forEach(({ whole, gi, leaf }) => { const squares = new Map(); for (const t of whole) { const k = at(t.y) * K + at(t.x); (squares.get(k) || squares.set(k, []).get(k)).push(t); } for (const [k, list] of squares) { const leafy = leafMaterial(leaf, 'fine'), tufts = leafMaterial(leaf, 'simple');
      const c = new THREE.Color(), big = gi < 2, exact = gi > 4, bark = new THREE.Color(), make = (g, mat) => new THREE.InstancedMesh(g, mat, list.length), crowns = make(shapes[gi].fine, leafy), wood = shapes[gi].wood && make(shapes[gi].wood, trunkMaterial), near = [], box = new THREE.Box3(), v3 = new THREE.Vector3();
      list.forEach((t, i) => {
        const z = ground(t.x, t.y), palm = t.k === 'palm', lo = palm ? t.h * .72 : Math.min(t.b, t.h * .45), ch = Math.max(.9, t.h - lo), w = palm ? Math.min(3.2, Math.max(1.4, t.r * 1.1)) : Math.max(t.r * (big ? 1.02 : 1.08), ch * (exact || t.k === 'column' ? .16 : .27)); turn.setFromAxisAngle(up, t.v * 6.28); M4.compose(new THREE.Vector3(t.x, z + lo + ch * .5, -t.y), turn, new THREE.Vector3(w, ch * .56, w)); t.m = M4.clone(); crowns.setMatrixAt(i, M4);
        const v = t.c.map(q => Math.max(.02, (q / 255 - .2) / .62)), lum = clamp((v[0] + v[1] + v[2]) / 3, .2, .5), warm = (v[0] - v[2]) / (lum + .2); c.setRGB(lum * (.64 + .3 * warm + .12 * t.v), lum * (.84 + .12 * t.v), lum * .4, THREE.SRGBColorSpace); c.multiplyScalar(big ? 1.3 : 1.7); if (TINT[t.k]) c.multiply(bark.setRGB(...TINT[t.k])); if (DARK.test(t.sp || '')) c.setRGB(lum * .34, lum * .1, lum * .13); crowns.setColorAt(i, c); wood?.setColorAt(i, bark.set(BARK[t.k] || 0x554d44)); near.push({ m: t.m, c: c.clone(), shape: shapes[gi], leaf, bark: new THREE.Color(BARK[t.k] || 0x554d44) });
        const which = gi === 5 ? 2 : palm ? 3 : t.v * 7 % 1 < .5 ? 0 : 1, stem = k * 4 + which, under = stems.get(stem) || stems.set(stem, { list: [], box: new THREE.Box3(), which }).get(stem), rr = palm ? .2 : Math.min((t.k === 'birch' ? .013 : .02) * t.h + .07, Math.max(.06, w / 6.5)), tall = gi === 5 ? t.h * .93 : palm ? lo + ch * .42 : lo + ch * (.5 + .56 * STEM) + .2; /* up to where the topmost limb of the crown leaves it */ M4.compose(new THREE.Vector3(t.x, z - .2, -t.y), turn, new THREE.Vector3(rr, t.h < 2.2 ? .01 : tall, rr)); under.list.push([M4.clone(), BARK[t.k] || 0x554d44]); for (const b of [box, under.box]) { b.expandByPoint(v3.set(t.x - w, z, -t.y - w)); b.expandByPoint(v3.set(t.x + w, z + t.h + 1, w - t.y)); }
      });
      // the same trees twice: full crowns for a square close by, simpler ones for a square farther away
      const distant = make(shapes[gi].simple, tufts); distant.instanceMatrix = crowns.instanceMatrix; distant.instanceColor = crowns.instanceColor; const ball = box.getBoundingSphere(new THREE.Sphere());
      if (wood) wood.instanceMatrix = crowns.instanceMatrix; for (const o of [crowns, distant, wood]) if (o) { o.castShadow = o.receiveShadow = true; o.boundingSphere = ball; o.matrixAutoUpdate = false; stage.layers.trees.add(o); } squaresOf.push({ box, near }); leaves.push({ box, crowns, distant, wood, range: big ? 75 : gi < 4 ? 45 : 28 });
    } });
    // the trunks of all kinds of trees in a square are drawn together
    for (const { list, box, which } of stems.values()) {
      const [crowns, distant] = trunks[which].map(g => new THREE.InstancedMesh(g, trunkMaterial, list.length)), bark = new THREE.Color(); list.forEach(([m, c], i) => { crowns.setMatrixAt(i, m); crowns.setColorAt(i, bark.set(c)); }); distant.instanceMatrix = crowns.instanceMatrix; distant.instanceColor = crowns.instanceColor; const ball = box.getBoundingSphere(new THREE.Sphere());
      for (const o of [crowns, distant]) { o.castShadow = o.receiveShadow = true; o.boundingSphere = ball; o.matrixAutoUpdate = false; stage.layers.trees.add(o); } stemSets.push({ box, crowns, distant, range: 60 });
    }
  }
  stage.closeTrees.sources.push((x, z, far, add) => { for (const { box, near } of squaresOf) { if (x < box.min.x - far || x > box.max.x + far || z < box.min.z - far || z > box.max.z + far) continue; for (const t of near) { const e = t.m.elements, d = Math.hypot(e[12] - x, e[14] - z); if (d < far) add(d, t); } } });
  return {
    setLeaves(v) { for (const g of new Set(leaves.flatMap(l => [l.crowns.geometry, l.distant.geometry]))) g.setDrawRange(0, Math.round(g.full * [.3, .6, 1][v] / 6) * 6); },
    update(pos, near) { for (const l of [...leaves, ...stemSets]) { const close = l.box.distanceToPoint(pos) < l.range * near * .62; l.crowns.visible = close; if (l.wood) l.wood.visible = close; l.distant.visible = !close; } },
  };
}
