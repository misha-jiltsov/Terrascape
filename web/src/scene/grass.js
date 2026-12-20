// Grass blades that follow the viewer.
import * as THREE from '../../three.module.js';
import { MEASURED, ESTIMATED, INVENTED } from '../data/provenance.js';
import { tag } from '../render/materials.js';

const sheet = (G, N) => { const t = new THREE.DataTexture(Float32Array.from(G), N, N, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; return t; };
export const addGrass = (stage, { G, N, C, HALF }, lawn) => blades(stage, { heightTexture: sheet(G, N), N, C, HALF, shift: .5, lawnTexture: new THREE.CanvasTexture(lawn), size: 2 * HALF });

// Over wide land: a small map of where grass may grow, drawn again around the viewer whenever the viewer has moved a few metres
export function addMeadow(stage, { land, D, HALF, houseAt, mask }) {
  const R = 64, P = 256, c = document.createElement('canvas'); c.width = c.height = P; const g = c.getContext('2d', { willReadFrequently: true }), map = new THREE.CanvasTexture(c), middle = new THREE.Vector2(1e9, 0), q = 2 * R / P, roads = D.roads.map(r => { let a = 1e9, b = 1e9, e = -1e9, f = -1e9; for (const [x, y] of r.p) { a = Math.min(a, x); b = Math.min(b, y); e = Math.max(e, x); f = Math.max(f, y); } return [a, b, e, f, r]; }), im = g.createImageData(P / 4, P / 4), small = document.createElement('canvas'); small.width = small.height = P / 4; const sg = small.getContext('2d');
  const { N, C, G } = land, n = Math.min(N, Math.ceil(2 * (R + 12) / C) + 2), local = new Float32Array(n * n), origin = new THREE.Vector2(), heightTexture = new THREE.DataTexture(local, n, n, THREE.RedFormat, THREE.FloatType); // only the heights around the viewer go to the graphics chip
  const o = blades(stage, { heightTexture, N: n, C, origin, shift: 0, lawnTexture: map, size: 2 * R, middle });
  return { ...o, update(pos) {
    const x = pos.x, y = -pos.z; if (Math.hypot(x - middle.x, y - middle.y) < 10 || pos.y - land.ground(x, y) > 60) return; middle.set(x, y); const m = P / 4, i0 = Math.max(0, Math.min(N - n, Math.floor((x + HALF - R - 12) / C))), j0 = Math.max(0, Math.min(N - n, Math.floor((y + HALF - R - 12) / C))); for (let j = 0; j < n; j++) local.set(G.subarray((j0 + j) * N + i0, (j0 + j) * N + i0 + n), j * n); origin.set(i0 * C - HALF, j0 * C - HALF); heightTexture.needsUpdate = true;
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const X = x - R + (i + .5) * q * 4, Y = y + R - (j + .5) * q * 4, k = land.coverAt(X, Y), s = mask ? mask.at(X, Y) : 0, v = land.wetOrBrook(X, Y) || s > 1 || (mask && mask.street(X, Y)) ? 0 : s === 1 ? 255 : mask && k === 50 ? 120 : k === 30 || k === 100 ? 255 : k === 90 || k === 40 ? 200 : k === 50 || k === 20 ? 190 : k === 10 ? 120 : 0, o = (j * m + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = v; im.data[o + 3] = 255; }
    sg.putImageData(im, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(small, 0, 0, P, P); g.setTransform(1 / q, 0, 0, -1 / q, P / 2 - x / q, P / 2 + y / q); g.strokeStyle = g.fillStyle = '#000'; g.lineCap = g.lineJoin = 'round';
    for (const [a, b, e, f, r] of roads) if (a < x + R && e > x - R && b < y + R && f > y - R) { g.lineWidth = r.w + .9; g.beginPath(); r.p.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); }
    const seen = new Set(); for (let v = -R; v <= R; v += 5) for (let u = -R; u <= R; u += 5) { const k = houseAt(x + u, y + v); if (k >= 0 && !seen.has(k)) { seen.add(k); g.beginPath(); D.houses[k].p.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.fill(); g.lineWidth = .6; g.stroke(); } } map.needsUpdate = true;
  } };
}

// middle: centre of the map of grass when it moves along with the viewer
function blades(stage, { heightTexture, N, C, HALF, origin = new THREE.Vector2(-HALF, -HALF), shift, lawnTexture, size, middle }) {
  let gg = new THREE.InstancedBufferGeometry(), grass = null; const grassSize = { value: 52 };
  const setGrass = (count, size) => { // more blades than ever before need a new shape; the old one is let go as a whole, because a shape that lost only some of its buffers cannot be drawn
    if (count > (gg.attributes.off?.count || 0)) { const old = gg; gg = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'color', 'normal']) if (old.attributes[k]) gg.setAttribute(k, old.attributes[k].clone()); gg.setAttribute('off', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 3 }, Math.random), 3)); if (grass) { grass.geometry = gg; old.dispose(); } }
    gg.instanceCount = count; grassSize.value = size; };
  {
    const p = [], c = []; for (let b = 0; b < 4; b++) { const a = b * 1.9, X = Math.cos(a) * .022, Z = Math.sin(a) * .022, ox = Math.cos(a * 2.3) * .07, oz = Math.sin(a * 2.3) * .07, l = Math.cos(a * 3) * .07; p.push(ox - X, 0, oz - Z, ox + X, 0, oz + Z, ox + l, .13 + .03 * (b % 3), oz + l * .6); c.push(.42, .42, .42, .42, .42, .42, 1.25, 1.25, 1.25); }
    gg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); gg.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); gg.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); setGrass(35000, 46);
  }
  grass = new THREE.Mesh(gg, tag(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, color: middle ? 0x6f8a48 : 0x93a955 }), '.28,.31,.37', [INVENTED, INVENTED], {
    soft: true, uniforms: { grassSize, heights: { value: heightTexture }, lawn: { value: lawnTexture }, origin: { value: origin }, lawnAt: { value: middle || new THREE.Vector2() } },
    vertexHead: `uniform float time,grassSize;uniform vec3 cam;uniform highp sampler2D heights;uniform sampler2D lawn;uniform vec2 lawnAt,origin;attribute vec3 off;float gh(vec2 w){vec2 q=(w-origin)/${C.toFixed(5)}-${shift.toFixed(1)};ivec2 i=clamp(ivec2(floor(q)),ivec2(0),ivec2(${N - 2}));vec2 f=fract(q);return mix(mix(texelFetch(heights,i,0).r,texelFetch(heights,i+ivec2(1,0),0).r,f.x),mix(texelFetch(heights,i+ivec2(0,1),0).r,texelFetch(heights,i+ivec2(1,1),0).r,f.x),f.y);}`,
    vertex: `{float R=grassSize;vec2 b=(off.xy-.5)*R,w=mod(b-cam.xz+R*.5,R)-R*.5+cam.xz,g=vec2(w.x,-w.y);float d=distance(w,cam.xz),k=step(.55,texture2D(lawn,(g-lawnAt)/${size}.+.5).r)*smoothstep(R*.5,R*.3,d)*(.55+.9*off.z);transformed*=k;transformed.x+=position.y*.35*sin(time*1.8+w.x*.6+w.y*.4)*k;transformed+=vec3(w.x,gh(g)-.015,w.y);}`,
    fragment: 'diffuseColor.rgb*=.75+.6*ns(vW.xz*.4);' }));
  grass.frustumCulled = false; grass.receiveShadow = true; stage.layers.grass.add(grass);
  return { setGrass, textures: [heightTexture, lawnTexture] };
}
