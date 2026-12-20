// The posts under open roofs: petrol stations, carports, market roofs and shelters (data/uses.js says which those are). The roof itself is drawn with the other buildings.
import * as THREE from '../../three.module.js';
import { ESTIMATED, INVENTED } from '../data/provenance.js';
import { tag } from '../render/materials.js';
import { postsOf } from '../data/uses.js';
export function addCanopies(stage, place) {
  const list = place.D.houses.filter(h => h.open).flatMap(h => postsOf(h).posts.map(p => ({ p, h }))); if (!list.length) return 0;
  const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, .5, 0); const mesh = new THREE.InstancedMesh(box, tag(new THREE.MeshStandardMaterial({ roughness: .55, metalness: .2 }), '.4,.45,.5', [INVENTED, ESTIMATED]), list.length), M = new THREE.Matrix4(), C = new THREE.Color();
  list.forEach(({ p, h }, i) => { const z = place.ground(...p) - .1, w = h.fuel ? .34 : h.low > 3.4 ? .24 : .12; M.makeScale(w, Math.max(.3, h.g + h.low + .05 - z), w); M.setPosition(p[0], z, -p[1]); mesh.setMatrixAt(i, M); mesh.setColorAt(i, C.set(h.fuel ? 0xd9dbdc : 0x8a8f92)); }); mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere(); (stage.layers.furniture || stage.layers.streets).add(mesh); return list.length; }
