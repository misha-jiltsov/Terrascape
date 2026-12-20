// Forests. Satellites saw where trees cover the land (ESA WorldCover, squares of 10 m); where each tree stands, how tall it is and what kind it is are made up by a rule.
// The same spot always gets the same trees. Near the viewer they have leaves, farther away each is a small picture that turns towards the viewer.
import * as THREE from '../../three.module.js';
import { ESTIMATED, INVENTED } from '../data/provenance.js';
import { clamp } from '../core/util.js';
import { tag, U } from '../render/materials.js';
import { CELL } from '../stream/plant.js';
import { makeTrunk } from './treeShapes.js';
import { growConifer, growCrown, STEM } from './crown.js';
import { leafMaterial } from './closeTrees.js';
import { barkMaterial } from './bark.js';

const S = CELL, SMALL = 64; // metres: squares of forest, and the smaller squares in which trees close by get full models

export function addForest(stage, place, { stream, pool, into = null }) {
  const { HALF, ground } = place, group = into || stage.layers.trees, cells = new Map(), { gl } = stage;
  const shapes = [growCrown({ seed: 37, limbs: 8, branches: 24, twigs: 6, sprays: 5, long: .26, clump: .31, fine: 380, simple: 64 }), growConifer({ seed: 11 })], full = shapes.map(s => [s.fine, s.simple]), trunks = [{ seed: 3 }, { straight: true }].map(k => [makeTrunk(THREE, k), makeTrunk(THREE, { ...k, rings: 4, sides: 5 })]);
  const KINDS = ['broad', 'needle'], leafMaterials = KINDS.map(k => ['fine', 'simple'].map(p => leafMaterial(k, p, [INVENTED, ESTIMATED])));
  const trunkMaterial = barkMaterial(); trunkMaterial.color.set(0x5b4a3a);

  // ---------- pictures of the two kinds of tree, taken once from their models
  const atlas = new THREE.WebGLRenderTarget(512, 256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), eye = new THREE.OrthographicCamera(-2, 2, 1, -1, -5, 5); { const paper = new THREE.Scene(), m = leafMaterials.map(l => new THREE.MeshBasicMaterial({ map: l[0].map, alphaTest: .3, vertexColors: true, side: THREE.DoubleSide, toneMapped: false })); full.forEach(([g], i) => { const o = new THREE.Mesh(g, m[i]), box = (g.computeBoundingBox(), g.boundingBox), w = Math.max(box.max.x, -box.min.x), h = (box.max.y - box.min.y) / 2; o.scale.set(.96 / w, .96 / h, .5); o.position.set(i * 2 - 1, -(box.max.y + box.min.y) / 2 * .96 / h, 0); paper.add(o); full[i].w = w; full[i].h = h; }); const t = gl.getRenderTarget(), s = gl.getScissorTest(), c = gl.getClearColor(new THREE.Color()), a = gl.getClearAlpha(); gl.setScissorTest(false); gl.setRenderTarget(atlas); gl.setClearColor(0x3c3c3c, 0); gl.clear(); gl.render(paper, eye); gl.setRenderTarget(t); gl.setScissorTest(s); gl.setClearColor(c, a); for (const q of m) q.dispose(); }
  const uniforms = { trees: { value: atlas.texture }, middle: { value: new THREE.Vector3(1e9, 0, 0) }, closeTo: { value: 200 }, farTo: { value: 1200 }, thin: { value: 700 }, high: { value: 0 } }, quad = new THREE.PlaneGeometry(2, 2); quad.translate(0, 0, 0);
  const cardMaterial = tag(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), '.35,.85,.35', [INVENTED, ESTIMATED], {
    soft: true, uniforms, vertexHead: 'uniform vec3 middle,cam;uniform float closeTo,farTo,thin,high;attribute vec4 spot;attribute vec4 look;varying vec2 vC;varying vec3 vTint;',
    // rank: with distance, trees with a high rank are left out and the others grow a little, so that a far forest costs less and looks the same
    vertex: `{vec3 base=spot.xyz,mid=base+vec3(0.,spot.w*.5,0.),to=cam-mid;float kind=step(.5,look.a),rank=fract(look.a*255./128.)*1.008,d=length(mid-middle),keep=clamp(thin/max(d,1.),.22,1.),own=distance(vec3((floor(base.xz/${SMALL}.)+.5)*${SMALL}.,0.),vec3(middle.xz,high));float k=step(closeTo,own)*smoothstep(farTo,farTo*.86,d+rank*40.)*(keep<1.?smoothstep(keep+.06,keep-.02,rank):1.)*pow(keep,-.38);vec3 e=normalize(to),r=normalize(vec3(e.z,0.,-e.x)+1e-5),u=normalize(mix(vec3(0.,1.,0.),cross(e,r),.75*abs(e.y)));float w=spot.w*(kind>.5?.2:.36);transformed=mid+(r*position.x*w+u*position.y*spot.w*.52)*k;
vC=vec2((position.x*.5+.5)*.5+kind*.5,position.y*.5+.5);vTint=look.rgb;vNormal=normalize(normalMatrix*normalize(vec3(0.,.75,0.)+e*.35+r*position.x*.55+vec3(0.,position.y*.35,0.)));}`,
    fragmentHead: 'uniform sampler2D trees;varying vec2 vC;varying vec3 vTint;', fragment: '{vec4 t=texture2D(trees,vC);if(t.a<.35)discard;diffuseColor.rgb=vTint*t.rgb/max(t.a,.4)*1.12;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.75,.3,.05)*(.4+dot(diffuseColor.rgb,vec3(2.2))),season*step(.35,hs(floor(vW.xz/9.)))*step(vC.x,.5));}' });

  // ---------- a square of forest: the far pictures at once, the models of its small squares only when the viewer comes near
  let tall = 0, reach = 1200, quality = 1, thick = 1, busy = 0, bytes = 0, turn = 0, onHorizon = null, unseen = 0; const todo = [], shown = new Set(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Z = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), C = new THREE.Color(), at = new THREE.Vector3(1e9, 0, 0);
  async function grow(c) {
    c.state = 'busy'; busy++; try { const r = await pool.run({ do: 'plant', cx: c.cx, cy: c.cy }); if (!r) c.state = 'empty'; else stream.later(() => {
      const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, quad.attributes[k]); g.setAttribute('spot', new THREE.InstancedBufferAttribute(r.spot, 4)); g.setAttribute('look', new THREE.InstancedBufferAttribute(r.look, 4, true)); g.instanceCount = c.n = r.n; c.box = new THREE.Box3(new THREE.Vector3(...r.box.slice(0, 3)), new THREE.Vector3(...r.box.slice(3))); g.boundingSphere = c.box.clone().expandByScalar(6).getBoundingSphere(new THREE.Sphere());
      c.near = r.near; c.bytes = r.n * 20; bytes += c.bytes; c.mesh = new THREE.Mesh(g, cardMaterial); c.mesh.matrixAutoUpdate = false; group.add(c.mesh); c.small = new Map(); for (let i = 0; i < r.n; i++) { const k = Math.floor(r.near[i * 10] / SMALL) * 100003 + Math.floor(r.near[i * 10 + 2] / SMALL); (c.small.get(k) || c.small.set(k, { x: (Math.floor(r.near[i * 10] / SMALL) + .5) * SMALL, z: (Math.floor(r.near[i * 10 + 2] / SMALL) + .5) * SMALL, list: [], seen: 0, sets: null }).get(k)).list.push(i); } c.state = 'ready'; arrange(c); F.onChange(); }); } catch (e) { c.state = 'failed'; F.onError(e); } busy--; pump();
  }
  const pump = () => { while (busy < pool.count * 2 && todo.length) { const c = todo.pop(); if (c.state === 'none') grow(c); } };
  // Full models for a small square: one set for each kind of tree, with fine and simple crowns sharing the same list
  function model(c, s) {
    s.sets = []; for (const kind of [0, 1]) {
      const list = s.list.filter(i => c.near[i * 10 + 4] === kind); if (!list.length) continue; const n = list.length, make = (g, mat) => new THREE.InstancedMesh(g, mat, n), fine = make(full[kind][0], leafMaterials[kind][0]), rough = make(full[kind][1], leafMaterials[kind][1]), wood = shapes[kind].wood && make(shapes[kind].wood, trunkMaterial), near = [], stems = make(trunks[kind][0], trunkMaterial), posts = make(trunks[kind][1], trunkMaterial), box = new THREE.Box3(), { w, h } = full[kind];
      list.forEach((q, i) => { const [x, y, z, tall, , t, r, g, b] = c.near.subarray(q * 10, q * 10 + 9), bush = !kind && tall <= 3, lo = bush ? tall * -.12 : kind ? tall * .08 : tall * .22, ch = tall - lo, wide = bush ? tall * .5 : kind ? tall * .2 : tall * .36; /* a bush has no trunk: its leaves come down to the ground */ Q.setFromAxisAngle(up, t * 6.28); M.compose(V.set(x, y + lo + ch / 2, z), Q, Z.set(wide / w, ch / 2 / h, wide / w)); fine.setMatrixAt(i, M); fine.setColorAt(i, C.setRGB(r, g, b).multiplyScalar(1.5)); near.push({ m: M.clone(), c: C.clone(), shape: shapes[kind], leaf: KINDS[kind], bark: trunkMaterial.color }); const rr = tall > 3 ? .012 * tall + .05 : 0; M.compose(V.set(x, y - .3, z), Q, Z.set(rr, kind ? lo + ch * .8 : lo + ch * (.5 + STEM / 2 / h) + .3, rr)); stems.setMatrixAt(i, M); box.expandByPoint(V.set(x - wide, y, z - wide)); box.expandByPoint(V.set(x + wide, y + tall, z + wide)); });
      rough.instanceMatrix = fine.instanceMatrix; rough.instanceColor = fine.instanceColor; posts.instanceMatrix = stems.instanceMatrix; if (wood) wood.instanceMatrix = fine.instanceMatrix; const ball = box.getBoundingSphere(new THREE.Sphere()); const set = [fine, rough, stems, posts, wood].filter(Boolean); set.near = near; for (const o of set) { o.boundingSphere = ball; o.castShadow = true; o.receiveShadow = o !== posts; o.matrixAutoUpdate = false; group.add(o); } s.sets.push(set); stage.closeTrees.again();
    }
    s.bytes = s.list.length * 140; bytes += s.bytes; shown.add(s);
  }
  const unmodel = s => { for (const set of s.sets) for (const o of set) { group.remove(o); o.dispose(); } s.sets = null; bytes -= s.bytes; shown.delete(s); stage.closeTrees.again(); };
  // the card itself is shared by all cells, so it must not go together with one of them
  const drop = c => { const g = c.mesh.geometry; g.index = null; for (const k of ['position', 'normal', 'uv']) g.deleteAttribute(k); g.dispose(); group.remove(c.mesh); for (const s of c.small.values()) if (s.sets) unmodel(s); bytes -= c.bytes; cells.delete(c.key); };
  const away = c => Math.hypot(Math.max(0, Math.abs((c.cx + .5) * S - at.x) - S / 2), Math.max(0, Math.abs((c.cy + .5) * S + at.z) - S / 2)), range = () => reach / Math.sqrt(stream.pressure), closeBy = () => Math.min(150 * quality, 190);
  function arrange(c) {
    if (!c.mesh) return; const d = away(c), R = range(), up = c.box.distanceToPoint(at); c.mesh.visible = d < R; if (c.mesh.visible) { c.used = turn; if (onHorizon?.((c.cx + .5) * S, (c.cy + .5) * S, S / 2, c.box.max.y)) { c.mesh.visible = false; unseen++; } } c.mesh.geometry.instanceCount = Math.ceil(c.n * Math.min(1, clamp(uniforms.thin.value / Math.max(up, 1), .22, 1) + .07));
    const close = closeBy(), fine = 62 * quality; if (d < close + 60 || c.modelled) { c.modelled = false; for (const s of c.small.values()) { const e = Math.hypot(s.x - at.x, s.z - at.z, tall), on = e < close + 45; if (on && !s.sets) model(c, s); if (s.sets) { c.modelled = true; s.seen = on ? turn : s.seen; for (const [a, b, t, p, w] of s.sets) { a.visible = on && e < fine; b.visible = on && !a.visible; t.visible = a.visible; if (w) w.visible = a.visible; p.visible = on && !a.visible && e < 130; } } } }
  }
  stage.closeTrees.sources.push((x, z, far, add) => { for (const s of shown) if (Math.abs(s.x - x) < SMALL / 2 + far && Math.abs(s.z - z) < SMALL / 2 + far) for (const set of s.sets) if (set[0].visible) for (const t of set.near) { const e = t.m.elements, d = Math.hypot(e[12] - x, e[14] - z); if (d < far) add(d, t); } });
  const F = {
    name: 'Forest', onChange() {}, onError() {}, textures: [atlas.texture], get trees() { let n = 0; for (const c of cells.values()) n += c.n || 0; return n; }, get count() { let n = 0; for (const c of cells.values()) if (c.mesh) n++; return n; }, get queue() { return busy + todo.length; }, get used() { return bytes; }, get unseen() { return unseen; }, set horizon(f) { onHorizon = f; },
    get reach() { return reach; }, set reach(v) { reach = v; uniforms.farTo.value = range(); F.onReach?.(range()); }, set thick(v) { thick = v; uniforms.thin.value = 700 * v; },
    setLeaves(v) { for (const k of full) for (const g of k.slice(0, 2)) g.setDrawRange(0, Math.round(g.full * [.45, .7, 1][v] / 6) * 6); },
    update(pos, q) {
      quality = q; at.copy(pos); turn++; unseen = 0; const x = pos.x, y = -pos.z, R = range(), list = []; if (uniforms.farTo.value !== R) { uniforms.farTo.value = R; F.onReach?.(R); } uniforms.middle.value.copy(pos); tall = uniforms.high.value = Math.max(0, pos.y - ground(x, y));
      for (let j = Math.floor((y - R) / S); j <= Math.floor((y + R) / S); j++) for (let i = Math.floor((x - R) / S); i <= Math.floor((x + R) / S); i++) { if (Math.abs(i * S + S / 2) > HALF + S / 2 || Math.abs(j * S + S / 2) > HALF + S / 2) continue; const key = i * 100003 + j; let c = cells.get(key); if (!c) cells.set(key, c = { key, cx: i, cy: j, state: 'none', used: 0 }); if (c.state === 'none') { const d = away(c); if (d < R) list.push([d, c]); } }
      todo.length = 0; for (const [, c] of list.sort((a, b) => b[0] - a[0])) todo.push(c); pump(); uniforms.closeTo.value = closeBy() + 45; for (const c of cells.values()) if (c.mesh) arrange(c); else if (c.state !== 'busy' && away(c) > R * 2) cells.delete(c.key); for (const s of shown) if (s.seen < turn - 30) unmodel(s);
    },
    nearby: () => todo.length > 0 && away(todo.at(-1)) < 600,
    trim(over) { const from = over; for (const c of [...cells.values()].filter(c => c.mesh && c.used < turn).sort((a, b) => a.used - b.used)) { if (over <= 0) break; over -= c.bytes; drop(c); } return from - over; },
  };
  group.streamed = true; stream.parts.push(F); return F;
}
