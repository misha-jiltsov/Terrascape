// Shadows in the light of the street lamps: cars, trees, hedges, fences, posts and signs. Houses already stop the light (streetLight.js).
// Only the six lamps nearest to the viewer have them. Each looks straight down and keeps, for every spot around it, how far below it the first thing is. Nothing that casts these shadows moves,
// so they are drawn again only when other lamps are the nearest or other things were put around the viewer, and never by day.
// They lie in the same picture as the lamps themselves, below them, because some materials have no room for another picture.
import * as THREE from '../../three.module.js';
import { LAMP_WIDE, NOISE, U } from '../render/materials.js';

export const MOST = 6, SIZE = 512; const REACH = 22, AGAIN = 700, ROW = 3;
const VERTEX = 'varying float deep;varying vec2 vUv;CUTHEAD void main(){vUv=uv;CUT vec4 p=vec4(position,1.);\n#ifdef USE_INSTANCING\np=instanceMatrix*p;\n#endif\np=modelViewMatrix*p;deep=-p.z;gl_Position=projectionMatrix*p;}';
const solid = (cut = null, map = null) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, blending: THREE.NoBlending, toneMapped: false, uniforms: { map: { value: map }, spots: U.spots },
  vertexShader: VERTEX.replace('CUTHEAD', cut ? 'attribute vec4 look;attribute vec3 tint;varying vec4 vL;varying vec3 vTi;' : '').replace('CUT', cut ? 'vL=look;vTi=tint;' : ''),
  fragmentShader: `varying float deep;varying vec2 vUv;uniform sampler2D map;${cut ? NOISE + 'varying vec4 vL;varying vec3 vTi;' : ''}void main(){${cut ? `vec4 diffuseColor=vec4(0.);{${cut}}` : map ? 'if(texture2D(map,vUv).a<.42)discard;' : ''}gl_FragColor=vec4(deep,0.,0.,1.);}` });

export function lampShadows(gl, stage) {
  const { layers } = stage, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(2 * Math.atan(LAMP_WIDE) * 180 / Math.PI, 1, .8, 30), plain = solid(), cuts = new Map(), twins = new Map(), at = new THREE.Vector3(), clear = new THREE.Color();
  scene.matrixAutoUpdate = false; cam.up.set(0, 0, -1); let from = null, into = null, lamps = [], rows = 0, shown = '', drawn = -1e9, due = false;
  const drop = () => { U.lampNear.value.forEach(v => v.set(0, 0)); shown = ''; };
  // the picture of the lamps, copied into a larger one with room for the shadows
  const prepare = () => {
    from = U.lampMap.value; lamps = []; const [n, , row, count] = U.lampGrid.value.toArray(), a = from.image.data, W = from.image.width; if (!count) return; rows = from.image.height;
    for (let i = 0; i < count; i++) { const o = ((n + Math.floor(i / row)) * W + (i % row) * 17) * 4; lamps.push({ id: i + 1, x: a[o], y: a[o + 1], z: a[o + 2] }); }
    into = new THREE.WebGLRenderTarget(Math.max(W, SIZE * ROW), rows + SIZE * MOST / ROW, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); into.scissorTest = true;
    const m = new THREE.ShaderMaterial({ blending: THREE.NoBlending, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { src: { value: from } }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform highp sampler2D src;void main(){gl_FragColor=texelFetch(src,ivec2(gl_FragCoord.xy),0);}' }), sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s = new THREE.Scene(); sheet.frustumCulled = false; s.add(sheet);
    part(0, 0, W, rows); gl.setRenderTarget(into); gl.render(s, cam); m.dispose(); sheet.geometry.dispose(); U.lampMap.value = into.texture; U.lampTiles.value.set(rows, SIZE);
  };
  const part = (x, y, w, h) => { into.viewport.set(x, y, w, h); into.scissor.set(x, y, w, h); };
  // copies of the things near the six lamps, sharing their shapes
  const gather = six => {
    for (const t of twins.values()) { t.count = 0; t.visible = false; } for (const o of [...scene.children]) if (!o.isInstancedMesh) scene.remove(o);
    const close = (x, z, r) => six.some(l => (l.x - x) ** 2 + (l.z - z) ** 2 < r * r), see = (o, map) => {
      if (!o.visible) return; for (const c of o.children) see(c); if (!o.isMesh || !o.castShadow || o.noLampShade) return; const b = o.boundingSphere || o.geometry.boundingSphere; if (o.frustumCulled && b && !close(b.center.x, b.center.z, b.radius + REACH)) return;
      const cut = o.material.alphaTest ? o.material.map : o.lampCut || null; let mat = plain; if (cut) { mat = cuts.get(cut); if (!mat) cuts.set(cut, mat = cut.isTexture ? solid(null, cut) : solid(cut)); }
      if (!o.isInstancedMesh) { const t = new THREE.Mesh(o.geometry, mat); t.matrixAutoUpdate = false; scene.add(t); return; }
      const m = o.instanceMatrix.array, list = []; for (let i = 0; i < o.count; i++) if (close(m[i * 16 + 12], m[i * 16 + 14], REACH)) list.push(i); if (!list.length) return;
      const key = o.geometry.id + '/' + mat.id; let t = twins.get(key); const had = t?.count || 0, need = had + list.length;
      if (!t || t.instanceMatrix.count < need) { const n = new THREE.InstancedMesh(o.geometry, mat, Math.ceil(need * 1.5) + 4); n.frustumCulled = false; n.matrixAutoUpdate = false; if (t) { n.instanceMatrix.array.set(t.instanceMatrix.array.subarray(0, had * 16)); scene.remove(t); t.dispose(); } twins.set(key, t = n); scene.add(t); }
      list.forEach((i, k) => t.instanceMatrix.array.set(m.subarray(i * 16, i * 16 + 16), (had + k) * 16)); t.count = need; t.visible = true; t.instanceMatrix.needsUpdate = true;
    };
    for (const k of ['trees', 'cars', 'furniture', 'streets']) see(layers[k]);
  };
  return {
    get bytes() { return into ? into.width * into.height * 20 : 0; }, get count() { return U.lampNear.value.filter(v => v.y > 0).length; },
    // changed: whether other things were put around the viewer since the last time
    update(pos, on, changed) {
      due ||= changed; if (!on || U.lamps.value <= .15 || U.lampGrid.value.w < .5) { if (shown) drop(); return; } if (U.lampMap.value !== into?.texture) { into?.dispose(); shown = ''; into = null; const kept = gl.shadowMap.needsUpdate; gl.shadowMap.needsUpdate = false; prepare(); gl.setRenderTarget(null); gl.shadowMap.needsUpdate = kept; } if (!into) return;
      const list = lamps.map(l => [(l.x - pos.x) ** 2 + (l.y - pos.y) ** 2 + (l.z - pos.z) ** 2, l]).sort((a, b) => a[0] - b[0]).slice(0, MOST + 1), six = list.slice(0, MOST).map(q => q[1]), end = list.length > MOST ? Math.sqrt(list[MOST][0]) : 1e9; // a lamp's shadows are gone before its place goes to another lamp
      const slots = U.lampNear.value, ids = six.map(l => l.id).sort((a, b) => a - b).join(), now = performance.now();
      if (ids !== shown || due && now - drawn > AGAIN) {
        // a lamp that stays keeps its place
        const order = slots.map(v => six.find(l => l.id === v.x) || null), rest = six.filter(l => !order.includes(l)); for (let i = 0; i < MOST; i++) if (!order[i]) order[i] = rest.shift() || null; gather(six);
        const kept = gl.shadowMap.needsUpdate, alpha = gl.getClearAlpha(), auto = gl.autoClear; gl.getClearColor(clear); gl.shadowMap.needsUpdate = false; gl.autoClear = true; gl.setClearColor(0, 0);
        order.forEach((l, i) => { slots[i].set(l ? l.id : 0, 0); if (!l) return; cam.position.set(l.x, l.y, l.z); cam.lookAt(at.set(l.x, l.y - 1, l.z)); cam.updateMatrixWorld(); part(i % ROW * SIZE, rows + Math.floor(i / ROW) * SIZE, SIZE, SIZE); gl.setRenderTarget(into); gl.render(scene, cam); });
        gl.setRenderTarget(null); gl.setClearColor(clear, alpha); gl.autoClear = auto; gl.shadowMap.needsUpdate = kept; shown = ids; drawn = now; due = false;
      }
      for (const v of slots) { const q = v.x && list.find(q => q[1].id === v.x); v.y = q ? Math.max(0, Math.min(1, (end - Math.sqrt(q[0])) / 5)) : 0; }
    },
  };
}
