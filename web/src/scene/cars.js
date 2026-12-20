// Parked cars, where the scan found them.
import * as THREE from '../../three.module.js';
import { MEASURED, ESTIMATED, INVENTED, PREDICTED } from '../data/provenance.js';
import { clamp } from '../core/util.js';
import { tag } from '../render/materials.js';
import { PAINT_SHINE, SHINE_HEAD } from '../render/realistic.js';
import { carStyle } from './carShapes.js';

// reach: metres from the viewer beyond which a car is too small to be missed
// CAR_STYLES: the models, from loadCarShapes()
export function addCars(stage, { cars, ground }, CAR_STYLES, reach = 1e9) {
  const up = new THREE.Vector3(0, 1, 0);
  const carSets = [];
  {
    const shine = { fragmentHead: SHINE_HEAD, replace: { '#include <opaque_fragment>': PAINT_SHINE } }, coat = from => tag(new THREE.MeshStandardMaterial({ roughness: .26, metalness: .3, side: THREE.DoubleSide }), '.95,.85,.25', from, shine), paint = coat([ESTIMATED, ESTIMATED]), guessed = coat([PREDICTED, INVENTED]), fittings = tag(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .22, metalness: .1, side: THREE.DoubleSide }), '.95,.85,.25', [INVENTED, INVENTED], { vertexHead: 'attribute float gloss;varying float vGloss;', vertex: 'vGloss=gloss;', fragmentHead: 'varying float vGloss;' + SHINE_HEAD, replace: { '#include <roughnessmap_fragment>': '#include <roughnessmap_fragment>\nroughnessFactor=mix(.95,.14,vGloss);', '#include <opaque_fragment>': PAINT_SHINE.replace('float F=', 'float F=vGloss*(').replace(',5.);outgoing', ',5.));outgoing') } });
    const pal = ['#f2f2f0', '#c9ccd0', '#8b9096', '#23262b', '#3b4046', '#8d1f22', '#274064'].map(c => new THREE.Color(c)), groups = {};
    cars.forEach((c, i) => {
      const style = carStyle(c), S = CAR_STYLES[style], z = ground(c.x, c.y), dx = Math.cos(c.a) * 1.4, dy = Math.sin(c.a) * 1.4, pitch = Math.atan2(ground(c.x + dx, c.y + dy) - ground(c.x - dx, c.y - dy), 2.8), q = new THREE.Quaternion().setFromAxisAngle(up, c.a).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), pitch)).multiply(new THREE.Quaternion().setFromAxisAngle(up, !c.front && i * 7 % 2 ? Math.PI : 0)), p = new THREE.Vector3(c.x, z + .02, -c.y);
      const v = c.c.map(u => (u / 255 - .25) / .6), l = (v[0] + v[1] + v[2]) / 3, k = v[0] - Math.max(v[1], v[2]) > .16 ? pal[5] : v[2] - v[0] > .2 && l < .5 ? pal[6] : l > .72 ? pal[0] : l > .55 ? pal[1] : l > .4 ? pal[2] : l > .25 ? pal[4] : pal[3];
      c.style = style; c.paint = '#' + k.getHexString(); // for the Properties panel
      (groups[c.guess ? style + '?' : style] ||= []).push({ p, k, m: new THREE.Matrix4().compose(p, q, new THREE.Vector3(clamp(c.l / S.l, .94, 1.06), 1, 1)) });
    });
    for (const [kind, list] of Object.entries(groups)) {
      const style = kind.replace('?', ''), make = g => [new THREE.InstancedMesh(g.skin, kind === style ? paint : guessed, list.length), new THREE.InstancedMesh(g.parts, fittings, list.length)], set = { list, near: make(CAR_STYLES[style].near), far: make(CAR_STYLES[style].far) };
      for (const o of [...set.near, ...set.far]) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; stage.layers.cars.add(o); } for (const o of [set.near[0], set.far[0]]) o.setColorAt(0, pal[0]);
      carSets.push(set);
    }
  }
  return {
    update(pos, near) {
      const far = reach * Math.max(.6, near); for (const s of carSets) { let a = 0, b = 0; for (const c of s.list) { if (c.p.distanceTo(pos) > far) continue; const close = c.p.distanceTo(pos) < 45 * near, i = close ? a++ : b++; for (const o of close ? s.near : s.far) o.setMatrixAt(i, c.m); (close ? s.near : s.far)[0].setColorAt(i, c.k); } for (const [set, count] of [[s.near, a], [s.far, b]]) { for (const o of set) { o.count = count; o.instanceMatrix.needsUpdate = true; } set[0].instanceColor.needsUpdate = true; } }
    },
  };
}
