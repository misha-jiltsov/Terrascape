// Photographed surfaces: brick, stone, plaster, roof tiles, asphalt, paving, grass and bark, in true size. They come with the program (web/textures), so nothing is downloaded.
// All are from ambientCG (ambientcg.com) under CC0. The colour of a thing still comes from the data or from the style of its region: a picture is divided by its own average,
// so it only adds what is seen inside a surface. From far away the small versions of a picture are all average, and the surface goes back to its plain colour by itself.
import * as THREE from '../../three.module.js';
import { U } from './materials.js';

// file, how many metres wide one picture is, and how high where it is not square
const LAYERS = [['bricks085', 2.4, 1.2], ['bricks094', 1.8, .9], ['bricks105', 2.4, 1.2], ['bricks086', 2.6, 1.3], ['bricks093', 2.1, 1.05], ['plaster001', 2], ['concrete034', 1.1, .55], ['roofingtiles011a', 2.9], ['roofingtiles014b', 2.9], ['roofingtiles015a', 2.9], ['asphalt033', 2.5], ['concrete047a', 1.8], ['pavingstones129', 2.05], ['pavingstones070', 1.15], ['grass004', 1.4], ['bark014', 1.1]], N = LAYERS.length;
export const L = { red: 0, worn: 1, yellow: 2, orange: 3, ashlar: 4, plaster: 5, concrete: 6, clay: 7, pantile: 8, slate: 9, asphalt: 10, grain: 11, pavers: 12, setts: 13, grass: 14, bark: 15 };
// What is usual where: two kinds of red brick, and clay tiles that are flat or curved
const USUAL = { uk: [L.red, L.worn, L.clay], nl: [L.orange, L.red, L.pantile], us: [L.red, L.orange, L.clay], eu: [L.red, L.worn, L.clay], south: [L.worn, L.orange, L.pantile] };

const empty = () => { const t = new THREE.DataArrayTexture(new Uint8Array(4 * N).fill(255), 1, 1, N); t.needsUpdate = true; return t; };
U.surf = { value: empty() }; U.surfN = { value: empty() }; U.texOn = { value: 0 }; U.usual = { value: new THREE.Vector3(...USUAL.eu) }; U.surfMean = { value: LAYERS.map(() => new THREE.Vector3(1, 1, 1)) }; U.surfSize = { value: LAYERS.map(([, w, h = w]) => new THREE.Vector2(w, h)) };
export const setRegion = (land, lat = 50) => U.usual.value.set(...USUAL[land === 'eu' && Math.abs(lat) < 46.5 ? 'south' : land] || USUAL.eu);

// surfO(layer, metres, shift): the picture at a spot, where 1 is its average. It also remembers the spot for the relief, which surfRelief adds later. tT, tB: which way right and up of the picture point in the world
export const SURF_HEAD = `uniform highp sampler2DArray surf,surfN;uniform float texOn;uniform vec3 usual;uniform vec3 surfMean[${N}];uniform vec2 surfSize[${N}];float tL=-1.,tK=1.;vec2 tM,tX,tY;vec3 tT=vec3(1.,0.,0.),tB=vec3(0.,0.,-1.);
vec3 surfO(float l,vec2 m,vec2 o){vec2 u=vec2(m.x,-m.y)/surfSize[int(l)];tL=l;tX=dFdx(u);tY=dFdy(u);tM=u+o;return textureGrad(surf,vec3(tM,l),tX,tY).rgb/surfMean[int(l)];}
vec3 surfAt(float l,vec2 m){return surfO(l,m,vec2(0.));}
// grey grain only, k times as strong
vec3 grainO(float l,vec2 m,vec2 o,float k){return vec3(max(.2,1.+k*(dot(surfO(l,m,o),vec3(.3,.55,.15))-1.)));}
vec3 worldOf(vec3 v){return normalize((vec4(v,0.)*viewMatrix).xyz);}`;
export const SURF_RELIEF = `if(texOn>.5&&tL>=0.){float dd=length(vViewPosition);if(dd<70.){vec3 n=textureGrad(surfN,vec3(tM,tL),tX,tY).xyz*2.-1.;n.xy*=tK*smoothstep(70.,25.,dd);mat3 V=mat3(viewMatrix);normal=normalize(V*tT*n.x+V*tB*n.y+normal*max(n.z,.2));}}`;

let size = 0, wanted = 0, turn = 0;
async function load(px) {
  const pr = Math.min(px, 1024), colour = new Uint8Array(px * px * 4 * N), relief = new Uint8Array(pr * pr * 4 * N), mean = [], lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  const read = async (name, into, k, px) => { const g = new OffscreenCanvas(px, px).getContext('2d', { willReadFrequently: true }), r = await fetch(`textures/${name}.jpg`); if (!r.ok) throw new Error(`textures/${name}.jpg is missing`); const b = await createImageBitmap(await r.blob(), { resizeWidth: px, resizeHeight: px, resizeQuality: 'high' }); g.drawImage(b, 0, 0); b.close(); const d = g.getImageData(0, 0, px, px).data; into.set(d, k * px * px * 4); return d; };
  for (let k = 0; k < N; k++) { const d = await read((px > 1024 ? '2k/' : '') + LAYERS[k][0], colour, k, px), s = [0, 0, 0]; let n = 0; for (let o = 0; o < d.length; o += 4 * 37) { for (let i = 0; i < 3; i++) s[i] += lin(d[o + i]); n++; } mean.push(s.map(v => Math.max(.01, v / n))); await read(LAYERS[k][0] + '-relief', relief, k, pr); }
  const make = (a, space, px) => { const t = new THREE.DataArrayTexture(a, px, px, N); t.colorSpace = space; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = px > 512 ? 8 : 4; t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; /* it is on the graphics card now */ t.needsUpdate = true; return t; };
  return { surf: make(colour, THREE.SRGBColorSpace, px), surfN: make(relief, THREE.NoColorSpace, pr), mean };
}
// on: whether surfaces are shown. px: 512 for every day, 1024 with the realistic look, 2048 with Hyper-real (the relief stays at 1024). The pictures are read once they are wanted; until then the plain surfaces stay
export async function setSurfaces(on, px) {
  wanted = on ? px : 0; if (!on) { U.texOn.value = 0; return; } if (size === px) { U.texOn.value = 1; return; }
  const mine = ++turn; try { const r = await load(px); if (mine !== turn) return; for (const k of ['surf', 'surfN']) { U[k].value.dispose(); U[k].value = r[k]; } r.mean.forEach((m, k) => U.surfMean.value[k].set(...m)); size = px; U.texOn.value = wanted ? 1 : 0; } catch (e) { console.warn('Surface pictures could not be read', e.message); }
}
