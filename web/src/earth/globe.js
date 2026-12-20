// The ball itself. It is covered with square map tiles that are split into four wherever the picture would look blurred, so a few hundred
// small pieces always suffice. While a sharper picture is on its way, the piece shows the matching part of a coarser one, then fades over.
import * as THREE from '../../three.module.js';
import { clamp } from '../core/util.js';
import { R, DEG, dirOf, tileLat, tileLon, toTile, wrap, hitBall } from './geo.js';
import { AIR, createAir } from './air.js';

const N = 32, W = N + 1, VERTS = W * W + 4 * W, FADE = .3, DEEPEST = 16;
// Land below sea level. Everywhere else a height below zero is sea floor, and the water surface is drawn instead.
const LOW_LAND = [[30.5, 33.5, 35, 36], [35.5, 37.5, -118, -116], [32, 34, -117, -115], [42, 43.6, 88, 90.5], [13, 15, 40, 41.5], [36, 48, 46, 56], [28.5, 31, 26, 29.5], [51, 53.6, 3.6, 7], [-50, -48.8, -69, -67]].map(b => b.map(v => v * DEG));
export const surfaceOf = (h, lat, lon) => h >= 0 || LOW_LAND.some(([a, b, c, d]) => lat > a && lat < b && lon > c && lon < d && h > -450) ? h : 0;

// Triangles and picture coordinates are the same for every tile: a grid, and a skirt around it that hides gaps between neighbours.
function pattern() {
  const uv = new Float32Array(VERTS * 2), ix = [], rim = [];
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { uv[(j * W + i) * 2] = i / N; uv[(j * W + i) * 2 + 1] = j / N; if (i < N && j < N) { const o = j * W + i; ix.push(o, o + W, o + 1, o + 1, o + W, o + W + 1); } }
  for (const side of [i => i, i => N * W + i, i => i * W, i => i * W + N]) for (let i = 0; i < W; i++) { const o = side(i), k = W * W + rim.length; rim.push(o); uv[k * 2] = uv[o * 2]; uv[k * 2 + 1] = uv[o * 2 + 1]; if (i < N) ix.push(o, side(i + 1), k, side(i + 1), k + 1, k); }
  return { uv: new THREE.BufferAttribute(uv, 2), index: new THREE.BufferAttribute(new Uint16Array(ix), 1), rim };
}

const VERTEX = `attribute vec3 up,land;uniform float lift,camH;uniform vec3 p0,p1,p2;varying vec2 v0,v1,v2;varying vec3 through;varying float shade;${AIR}
void main(){vec3 p=position+up*land.x*lift;vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;v0=uv*p0.x+p0.yz;v1=uv*p1.x+p1.yz;v2=uv*p2.x+p2.yz;
  float dist=length(mv.xyz),cosv=dot(normalize(mat3(modelViewMatrix)*up),-mv.xyz)/dist,a=max(land.x*lift,0.),b=max(camH,0.),d=b-a,thin=abs(d)<1.?exp(-a/THICK):THICK*(exp(-a/THICK)-exp(-b/THICK))/d;
  float air=min(dist*thin,THICK*exp(-a/THICK)/(max(cosv,0.)+.06));through=exp(-BETA*air*mix(.16,.8,smoothstep(9000.,70000.,air))); // the pictures were already cleaned of the haze seen from straight above
  vec3 n=normalize(vec3(-land.yz*lift,1.));shade=mix(1.,clamp(dot(n,vec3(-.46,.46,.76))/.76,.25,1.12),.75);}`;
const FRAGMENT = `uniform sampler2D m0,m1,m2;uniform float fade,night,over;varying vec2 v0,v1,v2;varying vec3 through;varying float shade;${AIR}
void main(){vec3 c=texture2D(m0,v0).rgb;if(fade>0.)c=mix(c,texture2D(m1,v1).rgb,fade);if(over>0.){vec4 o=texture2D(m2,v2);c=mix(c,o.rgb,o.a);}c*=shade;c=.96*c/(1.+.22*c)*through;gl_FragColor=vec4(c+glow(through)*(1.-.85*night)*(1.-.7*c),1.); /* snow and desert keep their detail under the haze */
#include <colorspace_fragment>
}`;

export function createGlobe({ tiles, sources }) {
  const scene = new THREE.Scene(), group = new THREE.Group(), air = createAir(), { uv, index, rim } = pattern(); scene.add(air.mesh, group); group.matrixAutoUpdate = false;
  const shared = { lift: { value: 1 }, camH: { value: 0 }, night: air.uniforms.night };
  const blank = new THREE.DataTexture(new Uint8Array([12, 22, 36, 255]), 1, 1); blank.colorSpace = THREE.SRGBColorSpace; blank.needsUpdate = true;
  const nodes = new Map(), slots = [], free = [], frustum = new THREE.Frustum(), matrix = new THREE.Matrix4(), ball = new THREE.Sphere(), near = new THREE.Vector3(), toCam = new THREE.Vector3(), ahead = new THREE.Vector3(), camDir = new THREE.Vector3();
  let layer = 'satellite', terrain = true, shown = [], now = 0, builds = 0, sharp = 1.4, maxSlots = 420, view = null, soon = null, under = false, finest = 0;

  // ---------- pieces
  function makeSlot() {
    const g = new THREE.BufferGeometry(), dyn = n => { const a = new THREE.BufferAttribute(new Float32Array(VERTS * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    g.setAttribute('position', dyn(3)); g.setAttribute('up', dyn(3)); g.setAttribute('land', dyn(3)); g.setAttribute('uv', uv); g.setIndex(index);
    const m = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, uniforms: { ...shared, m0: { value: blank }, m1: { value: blank }, p0: { value: new THREE.Vector3(1, 0, 0) }, p1: { value: new THREE.Vector3(1, 0, 0) }, fade: { value: 0 }, m2: { value: blank }, p2: { value: new THREE.Vector3(1, 0, 0) }, over: { value: 0 } } });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; group.add(mesh); const s = { mesh, node: null }; slots.push(s); return s;
  }
  function slotFor(node) {
    let s = free.pop(); if (!s && slots.length >= maxSlots) { let old = null; for (const q of slots) if (q.node.used < now && (!old || q.node.used < old.node.used)) old = q; if (old) { old.node.slot = null; s = old; } }
    s ||= makeSlot(); s.node = node; node.slot = s; node.pic = node.last = null; node.fade = 0; node.level = -2; return s;
  }
  function nodeAt(z, x, y) {
    const key = z * 2 ** 34 + y * 2 ** 17 + x; let n = nodes.get(key); if (n) return n; const last = 2 ** z - 1;
    n = { key, z, x, y, north: tileLat(y, z), south: tileLat(y + 1, z), west: tileLon(x, z), east: tileLon(x + 1, z), used: 0, slot: null, level: -2, top: 0, bound: 0, lookAgain: 0, pic: null, last: null, fade: 0, children: null };
    n.midLat = (n.north + n.south) / 2; n.midLon = (n.west + n.east) / 2; n.half = (n.east - n.west) / 2; n.centre = dirOf(n.midLat, n.midLon).multiplyScalar(R); n.reach = 0;
    const a = y === 0 ? Math.PI / 2 : n.north, b = y === last ? -Math.PI / 2 : n.south; n.capN = a; n.capS = b;
    for (const la of [a, n.midLat, b, clamp(0, b, a)]) for (const lo of [n.west, n.midLon, n.east]) n.reach = Math.max(n.reach, dirOf(la, lo, near).multiplyScalar(R).distanceTo(n.centre)); nodes.set(key, n); return n;
  }
  const kids = n => n.children ||= [nodeAt(n.z + 1, n.x * 2, n.y * 2), nodeAt(n.z + 1, n.x * 2 + 1, n.y * 2), nodeAt(n.z + 1, n.x * 2, n.y * 2 + 1), nodeAt(n.z + 1, n.x * 2 + 1, n.y * 2 + 1)];

  // ---------- heights
  // The finest height tile that is here already for a map square, no finer than level 'from'
  const heightTile = (z, x, y, from) => { for (let q = from; q >= 0; q--) { const d = z - q, t = d >= 0 ? tiles.peek('terrain', q, x >> d, y >> d) : tiles.peek('terrain', q, x * 2 ** -d, y * 2 ** -d); if (t?.heights) return t; } return null; };
  const sample = (H, fx, fy) => { const x = clamp(fx, 0, 255), y = clamp(fy, 0, 255), i = Math.min(254, x | 0), j = Math.min(254, y | 0), a = x - i, b = y - j, o = j * 256 + i; return (H[o] * (1 - a) + H[o + 1] * a) * (1 - b) + (H[o + 256] * (1 - a) + H[o + 257] * a) * b; };
  // The real height in metres, negative for the sea floor; null while nothing is loaded there
  function heightAt(lat, lon) { for (let z = 13; z >= 0; z--) { const [x, y] = toTile(lat, lon, z), t = tiles.peek('terrain', z, Math.floor(x), Math.floor(y)); if (t?.heights) { t.used = now; return sample(t.heights, (x % 1) * 256 - .5, (y % 1) * 256 - .5); } } return null; }

  // How high the land in a square may reach, for deciding what is in view. A piece that was never built has no heights of its own, so this
  // comes from the finest height tile already here, with room for peaks that coarse tiles smooth away. Looked up twice a second.
  function ceiling(n) {
    if (!terrain) return 0; if (now < n.lookAgain) return n.bound; n.lookAgain = now + 500; const t = heightTile(n.z, n.x, n.y, clamp(n.z - 3, 0, 13));
    if (t && t.peak === undefined) { t.peak = 0; for (const v of t.heights) if (v > t.peak) t.peak = v; }
    return n.bound = Math.max(n.top, t ? Math.min(9000, t.peak * (t.z < 9 ? 1.5 : 1.1) + 100) : 9000);
  }

  const line = new Float64Array(W * 4), hs = new Float32Array((W + 2) * (W + 2));
  // Fills the buffers of a piece: first time everything, later only the heights
  function build(n, t) {
    const g = n.slot.mesh.geometry, P = g.attributes.position.array, U = g.attributes.up.array, L = g.attributes.land.array, first = n.level === -2, n2 = 2 ** n.z; let top = 0;
    for (let i = 0; i < W; i++) { const lo = n.west + (n.east - n.west) * i / N, la = tileLat(n.y + i / N, n.z); line[i * 4] = Math.cos(lo); line[i * 4 + 1] = Math.sin(lo); line[i * 4 + 2] = Math.cos(la); line[i * 4 + 3] = Math.sin(la); }
    if (first) {
      const { x: cx, y: cy, z: cz } = n.centre;
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const o = (j * W + i) * 3, x = line[j * 4 + 2] * line[i * 4], y = line[j * 4 + 3], z = -line[j * 4 + 2] * line[i * 4 + 1]; U[o] = x; U[o + 1] = y; U[o + 2] = z; P[o] = x * R - cx; P[o + 1] = y * R - cy; P[o + 2] = z * R - cz; }
      const drop = R * n.half * .06 + 30; rim.forEach((r, k) => { const o = (W * W + k) * 3, q = r * 3, side = k / W | 0, pole = side === 0 && n.y === 0 ? 1 : side === 1 && n.y === n2 - 1 ? -1 : 0; for (let e = 0; e < 3; e++) { U[o + e] = U[q + e]; P[o + e] = P[q + e] - U[q + e] * drop; } if (pole) { P[o] = -cx; P[o + 1] = pole * R - cy; P[o + 2] = -cz; U[o] = U[o + 2] = 0; U[o + 1] = pole; } });
      g.attributes.position.needsUpdate = g.attributes.up.needsUpdate = true; n.slot.mesh.position.copy(n.centre);
    }
    if (t) {
      const k = 2 ** (t.z - n.z) * 256, X = n.x * k - t.x * 256 - .5, Y = n.y * k - t.y * 256 - .5, s = k / N, V = W + 2, box = LOW_LAND.some(([a, b, c, d]) => n.north > a && n.south < b && n.east > c && n.west < d);
      for (let j = -1; j <= W; j++) for (let i = -1; i <= W; i++) { let v = sample(t.heights, X + i * s, Y + j * s); if (v < 0) v = box ? surfaceOf(v, tileLat(n.y + j / N, n.z), n.west + (n.east - n.west) * i / N) : 0; hs[(j + 1) * V + i + 1] = v; if (v > top) top = v; }
      for (let j = 0; j < W; j++) { const cell = 2 * R * 2 * n.half / N * line[j * 4 + 2]; for (let i = 0; i < W; i++) { const o = (j * W + i) * 3, q = (j + 1) * V + i + 1; L[o] = hs[q]; L[o + 1] = (hs[q + 1] - hs[q - 1]) / cell; L[o + 2] = (hs[q - V] - hs[q + V]) / cell; } }
    } else L.fill(0);
    rim.forEach((r, k) => { for (let e = 0; e < 3; e++) L[(W * W + k) * 3 + e] = L[r * 3 + e]; }); g.attributes.land.needsUpdate = true; n.level = t ? t.z : -1; n.top = top;
  }

  // ---------- pictures
  // The sharpest picture that is here for a piece, asking for a better one where needed
  function picture(n, score) {
    let found = null; const s0 = sources[layer];
    for (let name = layer; name; name = sources[name].fallback) {
      const s = sources[name], z = Math.min(n.z, s.max), d = n.z - z, t = tiles.get(name, z, n.x >> d, n.y >> d);
      if (t.state === 'ready') { found = { t, done: true }; break; }
      if (t.state === 'missing') continue;
      let have = null; for (let q = z - 1; q >= 0 && !have; q--) { const p = tiles.peek(name, q, n.x >> (n.z - q), n.y >> (n.z - q)); if (p?.state === 'ready') have = p; }
      if ((!have || z - have.z > 3) && z > 3) { const q = z - 3; tiles.want(tiles.get(name, q, n.x >> (n.z - q), n.y >> (n.z - q)), score - 1); } tiles.want(t, score);
      found = have && { t: have, done: false }; if (found || !s0.fallback) break;
      if (name !== layer) break; // nothing of this layer yet: show what the layer below it has, but do not ask for more of that
      const below = sources[s.fallback]; for (let q = Math.min(n.z, below.max); q >= 0 && !found; q--) { const p = tiles.peek(s.fallback, q, n.x >> (n.z - q), n.y >> (n.z - q)); if (p?.state === 'ready') found = { t: p, done: false }; } break;
    }
    return found;
  }
  const part = (n, t, out) => { const d = n.z - t.z, k = 2 ** -d; return out.set(k, (n.x - (n.x >> d) * 2 ** d) * k, (n.y - (n.y >> d) * 2 ** d) * k); };
  function dress(n, score, dt) {
    const u = n.slot.mesh.material.uniforms, f = picture(n, score); if (n.pic?.state !== 'ready') n.pic = null; if (n.last?.state !== 'ready') n.last = null;
    if (f && f.t !== n.pic && (!n.pic || f.done || (f.t.name === n.pic.name && f.t.z > n.pic.z))) {
      const start = n.pic && n.used >= now - 100; n.last = start ? n.pic : null; n.pic = f.t; n.fade = start ? 0 : 1; u.m1.value = f.t.texture; part(n, f.t, u.p1.value); if (n.last) { u.m0.value = n.last.texture; part(n, n.last, u.p0.value); }
    }
    if (n.pic) n.pic.used = now; if (n.last) n.last.used = now; else if (n.fade < 1) n.fade = 1; if (n.fade < 1) { n.fade = Math.min(1, n.fade + dt / FADE); if (n.fade === 1) n.last = null; }
    if (!n.pic) { u.m0.value = u.m1.value = blank; u.fade.value = 0; } else u.fade.value = n.fade; if (n.fade === 1 || !n.last) u.m0.value = u.m1.value; // a finished fade may let go of the old picture
    const o = G.overlay?.find(n); u.over.value = o ? 1 : 0; if (o) { u.m2.value = o.texture; part(n, o, u.p2.value); } else u.m2.value = blank;
    if (n.pic) { if (n.pic.z > finest) finest = n.pic.z; if (n.pic.name !== layer) under = true; } if (n.last && n.last.name !== layer) under = true;
  }

  // ---------- choosing the pieces for this view
  function visit(n, dt) {
    const { eye, eyeLat, eyeLon, horizon, perRad } = view, la = clamp(eyeLat, n.capS, n.capN), lo = n.midLon + clamp(wrap(eyeLon - n.midLon), -n.half, n.half); dirOf(la, lo, near); const high = ceiling(n);
    if (n.z > 1) { if (near.dot(camDir) < horizon) return; ball.center.copy(n.centre); ball.radius = n.reach + Math.max(high, 200) * shared.lift.value + 100; if (!frustum.intersectsSphere(ball)) return; }
    near.multiplyScalar(R + n.top * shared.lift.value * .5); toCam.subVectors(eye, near); const d = Math.max(1, toCam.length()), px = 2 * Math.PI * R * Math.cos(clamp(la, -1.48, 1.48)) / 2 ** n.z / 256 * perRad / d, slant = Math.max(.35, Math.sqrt(Math.abs(toCam.dot(near)) / d / near.length()));
    if (n.z < 2 || (n.z < view.deepest && px * slant > sharp)) { for (const k of kids(n)) visit(k, dt); return; }
    const score = 1 + toCam.dot(ahead) / d - Math.min(3, px) * .15, slot = n.slot || slotFor(n);
    if (terrain) { const ez = clamp(n.z - 3, 0, 13), k = n.z - ez, t = tiles.get('terrain', ez, n.x >> k, n.y >> k); if (t.state !== 'ready') tiles.want(t, score - .6); if (n.level < ez && (n.level === -2 || builds > 0)) { const h = t.heights ? t : heightTile(n.z, n.x, n.y, ez); if (n.level === -2 || (h && h.z > n.level)) { build(n, h); builds--; } } }
    else if (n.level === -2) build(n, null);
    dress(n, score, dt); n.used = now; slot.mesh.visible = true; shown.push(n);
  }

  const G = {
    overlay: null, // paints something over the ground: begin(now), find(piece) giving { texture, z }, end()
    scene, shared, heightAt, get layer() { return layer; }, get count() { return shown.length; }, get finest() { return finest; }, get usesFallback() { return under; },
    setLayer(v) { layer = v; }, setTerrain(v) { terrain = v; }, get terrain() { return terrain; },
    choose: () => layer, // replaced by whoever decides which layer suits a place
    detail(q) { sharp = q.sharp; maxSlots = q.slots; tiles.budget = q.pictures; },
    // Chooses and prepares the pieces for a camera. pixels: height of the picture on the screen.
    update(cam, pixels, dt) {
      now = performance.now(); tiles.begin(now); G.overlay?.begin(now); for (const n of shown) if (n.slot) n.slot.mesh.visible = false; shown = []; builds = 10; finest = 0; under = false;
      cam.updateMatrixWorld(); matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(matrix); camDir.copy(cam.position).normalize(); cam.getWorldDirection(ahead).negate(); const r = cam.position.length();
      const edge = Math.acos(Math.min(1, R / r)) + Math.acos(R / (R + 9000 * shared.lift.value + 500));
      view = { eye: cam.position, eyeLat: Math.asin(clamp(camDir.y, -1, 1)), eyeLon: Math.atan2(-camDir.z, camDir.x), horizon: Math.cos(Math.min(Math.PI, edge)), perRad: pixels / (2 * Math.tan(cam.fov * DEG / 2)), deepest: Math.min(DEEPEST, Math.max(sources[layer].max, sources[sources[layer].fallback]?.max || 0, terrain ? 13 : 10)) };
      shared.camH.value = r - R; visit(nodeAt(0, 0, 0), dt); if (soon) { if (now > soon.until) soon = null; else G.askSoon(soon); } tiles.end(3); G.overlay?.end(); air.update(cam);
      if (nodes.size > 8000) { for (const n of nodes.values()) { n.children = null; if (!n.slot && n.z > 4) nodes.delete(n.key); } } // makes room; they are made again when needed
    },
    // Asks for the pictures around a place before the camera gets there, the coarse ones first. It keeps asking for a few seconds.
    prefetch(lat, lon, deepest) { soon = { lat, lon, deepest, until: performance.now() + 5000 }; },
    askSoon({ lat, lon, deepest }) { for (let z = 3; z <= deepest; z++) { const name = z > 11 ? G.choose(lat, lon, 0) : layer, s = sources[name]; if (z > s.max) break; const [x, y] = toTile(lat, lon, z), n = 2 ** z; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = Math.floor(y) + j; if (q >= 0 && q < n) tiles.want(tiles.get(name, z, (Math.floor(x) + i + n) % n, q), 3 + z * .1); } if (terrain && z <= 13) tiles.want(tiles.get('terrain', z, Math.floor(x), Math.floor(y)), 3 + z * .1); } },
    pick: (eye, ray, height = 0) => hitBall(eye, ray, R + height * shared.lift.value),
    // Where the ray meets the land, hills included
    pickLand(eye, ray) { let h = 0, d = null; for (let i = 0; i < 6; i++) { const q = hitBall(eye, ray, R + h); if (!q) return d; d = q; const lat = Math.asin(clamp(d.y, -1, 1)), lon = Math.atan2(-d.z, d.x), v = heightAt(lat, lon), next = v === null ? 0 : surfaceOf(v, lat, lon) * shared.lift.value; if (Math.abs(next - h) < 1) break; h = h + (next - h) * .8; } return d; },
    memory() { const m = tiles.memory(); return { textures: m.textures + (G.overlay?.memory() || 0), geometry: slots.length * VERTS * 36 + uv.array.byteLength + index.array.byteLength, heights: m.heights, pictures: m.count, pieces: slots.length }; },
  };
  return G;
}
