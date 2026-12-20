// Materials, textures and grids used all over the scene.
import * as THREE from '../../three.module.js';
import { PROVENANCE_GLSL } from '../data/provenance.js';

// values every material can read
export const U = { prv: { value: 0 }, cityWindows: { value: 1 }, seg: { value: 0 }, night: { value: 0 }, time: { value: 0 }, cam: { value: new THREE.Vector3() }, season: { value: 0 },
  skyMap: { value: null }, sunAt: { value: new THREE.Vector3(0, 1, 0) }, sunLight: { value: new THREE.Color() }, haze: { value: 1 }, lamps: { value: 0 }, // the sky, see scene/sky.js
  shade: { value: new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat) }, shadeHalf: { value: 1 }, shadeFar: { value: null }, shadeFarHalf: { value: 1 }, // which land lies in the shadow of other land, see scene/land.js
  lampMap: { value: new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType) }, lampGrid: { value: new THREE.Vector4(0, 1, 0, 0) },
  lampNear: { value: Array.from({ length: 6 }, () => new THREE.Vector2()) }, lampTiles: { value: new THREE.Vector2() } }; // street lamps, see scene/streetLight.js, and their shadows, see scene/lampShadow.js
export const LAMP_WIDE = 2.6; // how far to the side a lamp's shadows reach, for each metre below it
U.shade.value.needsUpdate = U.lampMap.value.needsUpdate = true; U.shadeFar.value = U.shade.value;
for (const k of ['shade', 'skyMap']) if (U[k].value) U[k].value.magFilter = U[k].value.minFilter = THREE.LinearFilter;

// The colour of the sky in a direction, from the picture that scene/sky.js keeps
export const SKY_GLSL = 'uniform sampler2D skyMap;uniform vec3 sunAt;vec3 skyAt(vec3 v){float el=asin(clamp(v.y,-1.,1.)),l=length(v.xz)*length(sunAt.xz),c=l>1e-5?clamp(dot(v.xz,sunAt.xz)/l,-1.,1.):1.;return texture2D(skyMap,vec2(acos(c)/3.14159,.5+.5*sign(el)*sqrt(abs(el)/1.5708))).rgb;}';
// Air between the eye and things: light from them fades and the light of the air is added, blue for clear air and grey for haze. Done before the colours are fitted to the screen.
// Distances are in metres. Materials take part when they were made with tag(). With the four shadow maps of the photo mode there is no room for another picture (16 is the most), so the shade of mountains on far land is left out there.
const AIR = 'float litAt(vec2 q){q.y=-q.y;vec2 a=abs(q);return max(a.x,a.y)<shadeHalf?texture2D(shade,q/(2.*shadeHalf)+.5).r:\n#if NUM_DIR_LIGHT_SHADOWS>3\n1.;\n#else\ntexture2D(shadeFar,q/(2.*shadeFarHalf)+.5).r;\n#endif\n}vec3 throughAir(vec3 c,vec3 to){float d=length(to);vec3 v=to/max(d,1e-3);float h=clamp(cameraPosition.y+to.y*.5,-50.,9000.)*.001;vec3 k=vec3(5.8e-6,13.5e-6,33.1e-6)*exp(-h/8.)+4.4e-6*haze*exp(-max(0.,h)/1.2),T=exp(-k*d);return c*T+skyAt(normalize(vec3(v.x,max(v.y,.015),v.z)))*(1.-T)*mix(1.,.75,night);}';
// The light of one street lamp on a spot: w its colour and strength, towards the way to it. Falls off with the square of the distance, is shaped by its hood, and stops at the first wall. room: how far behind that wall it may still shine. A wall that faces the lamp gets more, as the outline of a house and its drawn wall differ a little
const LAMP = `uniform highp sampler2D lampMap;uniform vec4 lampGrid;
float lampWall(ivec2 at,float k){int i=int(k)&63;return texelFetch(lampMap,at+ivec2(1+i/4,0),0)[i&3];}
float lampAt(float id,vec3 p,vec3 n,float room,out vec3 to){int i=int(id)-1,row=int(lampGrid.z);ivec2 at=ivec2((i%row)*17,int(lampGrid.x)+i/row);vec4 l=texelFetch(lampMap,at,0);to=l.xyz-p;float d=length(to);if(d>l.w)return 0.;to/=max(d,.05);float face=dot(n,to);if(face<=0.||to.y<-.02)return 0.;
float flat2=length(l.xz-p.xz),a=atan(to.z,-to.x)*10.18592+64.,f=fract(a),w=max(lampWall(at,floor(a)),lampWall(at,floor(a)+1.));float s=d/l.w;s=1.-s*s*s*s;
return face*smoothstep(-.02,.3,to.y)*(1.5-.6*to.y)*s*s/(d*d+1.)*smoothstep(w+room+.6,w+room,flat2);}
uniform vec2 lampNear[6],lampTiles;
float lampShade(float id,vec3 p,vec3 n){int t=-1;for(int i=0;i<6;i++)if(abs(lampNear[i].x-id)<.5&&lampNear[i].y>0.)t=i;if(t<0)return 1.;int i=int(id)-1,row=int(lampGrid.z);vec3 l=texelFetch(lampMap,ivec2((i%row)*17,int(lampGrid.x)+i/row),0).xyz;
p+=n*.07;float d=l.y-p.y;if(d<.9)return 1.;vec2 q=vec2(p.x-l.x,l.z-p.z)/(d*${LAMP_WIDE.toFixed(1)});float m=max(abs(q.x),abs(q.y));if(m>.985)return 1.;q=(q*.5+.5)*lampTiles.y-1.;ivec2 o=ivec2(t%3*int(lampTiles.y),int(lampTiles.x)+t/3*int(lampTiles.y));vec2 b=floor(q),f=q-b;float s=0.;d-=.07+.012*d;
for(int y=0;y<3;y++){float wy=y<1?1.-f.y:y>1?f.y:1.;for(int x=0;x<3;x++){float z=texelFetch(lampMap,o+clamp(ivec2(b)+ivec2(x,y),ivec2(0),ivec2(int(lampTiles.y)-1)),0).r;s+=(x<1?1.-f.x:x>1?f.x:1.)*wy*(z>.1&&z<d?1.:0.);}}
return 1.-s/4.*lampNear[t].y*smoothstep(.985,.85,m);}`;
const C = THREE.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth;\n#ifdef AIR\nvarying vec3 vAir;\n#endif\n#endif'; C.fog_vertex = '#ifdef USE_FOG\nvFogDepth=-mvPosition.z;\n#ifdef AIR\nvAir=transpose(mat3(viewMatrix))*mvPosition.xyz;\n#endif\n#endif';
C.fog_pars_fragment = '#ifdef USE_FOG\n#ifdef AIR\nvarying vec3 vAir;\n#endif\n' + C.fog_pars_fragment.replace('#ifdef USE_FOG', ''); C.fog_fragment = '#ifndef AIR\n' + C.fog_fragment + '\n#endif';
C.opaque_fragment += '\n#if defined(USE_FOG)&&defined(AIR)\ngl_FragColor.rgb=throughAir(gl_FragColor.rgb,vAir);\n#endif\n';
// Sunlight is also blocked by far mountains, which the shadow map near the viewer does not hold
C.lights_fragment_begin = C.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n#if defined(AIR)&&(UNROLLED_LOOP_INDEX<3)\ndirectLight.color*=litAt(vW.xz);\n#endif')
  // Hyper-real has three suns that are one: each spot takes its light from the smallest shadow map that holds it, with a soft change from one to the next (render/hyper.js). A fourth light is a spot of the sky, in the photo mode
  .replace('DirectionalLight directionalLight;', 'DirectionalLight directionalLight;float sunLeft=1.;')
  .replace(/(vDirectionalShadowCoord\[ i \] \) : 1\.0;)/, '$1\n#if (NUM_DIR_LIGHTS>=3)&&(UNROLLED_LOOP_INDEX<3)\n{vec2 q=abs(vDirectionalShadowCoord[ i ].xy-.5);float own=UNROLLED_LOOP_INDEX==2?1.:smoothstep(.49,.43,max(q.x,q.y));directLight.color*=sunLeft*own;sunLeft*=1.-own;}\n#endif')
  // a spot of the sky is not a lamp, so it makes no highlight; shiny things already mirror the sky itself
  .replace(/(directionalLight = directionalLights\[ i \];[\s\S]*?)(RE_Direct\([^;]*;)/, '$1\n#if UNROLLED_LOOP_INDEX == 3\nvec3 noShine=reflectedLight.directSpecular;\n#endif\n$2\n#if UNROLLED_LOOP_INDEX == 3\nreflectedLight.directSpecular=noShine;\n#endif');

C.lights_fragment_begin += `
#if defined(AIR)&&defined(RE_Direct)
if(lamps>.15&&lampGrid.w>.5){vec2 lampQ=(vec2(vW.x,-vW.z)/lampGrid.y*.5+.5)*lampGrid.x;if(min(lampQ.x,lampQ.y)>=0.&&max(lampQ.x,lampQ.y)<lampGrid.x){vec4 lampIds=texelFetch(lampMap,ivec2(lampQ),0);float lampOn=smoothstep(.15,.6,lamps),lampTop=0.,lampNext=0.,lampId=0.,lampRoom;vec3 lampN=(vec4(geometryNormal,0.)*viewMatrix).xyz,lampTo=vec3(0.);lampRoom=mix(3.,.5,smoothstep(.3,.7,abs(lampN.y)));
float lampSum=0.;for(int n=0;n<4;n++){if(lampIds[n]<.5)break;vec3 to;float w=lampAt(lampIds[n],vW,lampN,lampRoom,to);lampSum+=w;if(w>lampTop){lampNext=lampTop;lampTop=w;lampTo=to;lampId=lampIds[n];}else lampNext=max(lampNext,w);}
if(lampTop>.003){float lampCut=lampTop*(1.-lampShade(lampId,vW,lampN))*clamp((1.-lampNext/lampTop)*3.,0.,1.);lampSum-=lampCut;lampTop-=lampCut;} // only the strongest lamp has shadows here: asking for all four cost 4 ms a frame. Where two are equally strong they fade, so there is no line

if(lampSum>0.){vec3 lampTint=vec3(1.,.8,.56)*lampOn*150.;
#if defined(RE_IndirectDiffuse)
irradiance+=lampTint*(lampSum-lampTop);
#endif
directLight.direction=normalize((viewMatrix*vec4(lampTo,0.)).xyz);directLight.color=lampTint*lampTop/max(dot(lampN,lampTo),.05);directLight.visible=true;
RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);}
}}
#endif
`;

// Wraps a material: adds world position, noise, the "show what it recognised" colour and the "real or invented" colour.
// from: [shape, colour] for the whole material, or VERTEX when each piece of geometry carries its own (the 'prov' attribute; its third number is the surface of a wall, see SKIN in scene/houseShapes.js).
// ns: soft random spots. The random numbers come from a small picture that holds the four corners of each cell, which is several times cheaper than working them out; they repeat after 256 cells.
export const NOISE = 'uniform sampler2D spots;float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float ns(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);vec4 c=texelFetch(spots,ivec2(i)&255,0);vec2 m=mix(c.xz,c.yw,f.x);return mix(m.x,m.y,f.y);}';
U.spots = { value: (() => {
  const n = 256, one = (x, y) => { const s = Math.sin((x & 255) * 127.1 + (y & 255) * 311.7) * 43758.5453; return (s - Math.floor(s)) * 255; }, a = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) a.set([one(x, y), one(x + 1, y), one(x, y + 1), one(x + 1, y + 1)], (y * n + x) * 4);
  const t = new THREE.DataTexture(a, n, n); t.needsUpdate = true; return t;
})() };
let uid = 0;
export const VERTEX = 'vertex';
export const tag = (m, seg, from, e = {}) => {
  if (!from) throw new Error('Say where this material comes from: measured, estimated or invented');
  const id = e.key || 'm' + uid++; m.defines = { ...m.defines, AIR: 1 }; // key: materials that differ only in their values share one program
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, e.uniforms || {});
    s.vertexShader = (from === VERTEX ? 'attribute vec4 prov;varying vec2 vP;varying float vSkin;' : '') + 'varying vec3 vW;' + (e.vertexHead || '') + '\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${from === VERTEX ? 'vP=prov.xy;vSkin=prov.z;' : ''}${e.vertex || ''}\n{vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvW=(modelMatrix*q).xyz;}`);
    s.fragmentShader = (from === VERTEX ? 'varying vec2 vP;varying float vSkin;' : '') + PROVENANCE_GLSL + 'varying vec3 vW;uniform float prv,seg,night,time,season,cityWindows,haze,lamps,shadeHalf,shadeFarHalf;uniform vec3 cam,sunLight;uniform sampler2D shade,shadeFar;' + SKY_GLSL + AIR + LAMP + NOISE + (e.fragmentHead || '') + '\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\nvec2 pv=${from === VERTEX ? 'vP' : `vec2(${from.map(v => v.toFixed(1))})`};\n${e.fragment || ''}\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(${seg})*(.25+1.1*dot(diffuseColor.rgb,vec3(.33))),seg);if(prv>.5)diffuseColor.rgb=provenance(diffuseColor.rgb,prv<1.5?pv.x:pv.y);`);
    for (const [k, v] of Object.entries(e.replace || {})) s.fragmentShader = s.fragmentShader.replace(k, v);
    if (e.soft) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;');
  };
  m.customProgramCacheKey = () => id;
  return m;
};
export const texture = s => { const t = new THREE.Texture(s); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.needsUpdate = true; return t; };
export const grid = (w, height, x0, y0, c, keep) => {
  const p = new Float32Array(w * w * 3), uv = new Float32Array(w * w * 2), ix = [];
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    const o = j * w + i, x = x0 + (i + .5) * c, y = y0 + (j + .5) * c;
    p[o * 3] = x; p[o * 3 + 1] = height(o, x, y); p[o * 3 + 2] = -y; uv[o * 2] = (i + .5) / w; uv[o * 2 + 1] = (j + .5) / w;
    if (i < w - 1 && j < w - 1 && (!keep || keep(x, y))) ix.push(o, o + 1, o + w + 1, o, o + w + 1, o + w);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
};

// Splits a grid into square blocks so that only the visible ones are drawn.
export const addGrid = (parent, g, w, k, mat) => {
  const ix = g.index.array, P = g.attributes.position.array, parts = Array.from({ length: k * k }, () => []);
  for (let t = 0; t < ix.length; t += 3) { const o = ix[t]; parts[Math.min(k - 1, (o / w | 0) * k / w | 0) * k + Math.min(k - 1, o % w * k / w | 0)].push(ix[t], ix[t + 1], ix[t + 2]); }
  for (const part of parts) { if (!part.length) continue; const q = new THREE.BufferGeometry(), box = new THREE.Box3(), v = new THREE.Vector3(); for (const a of ['position', 'normal', 'uv']) q.setAttribute(a, g.attributes[a]); q.setIndex(part); for (const o of part) box.expandByPoint(v.set(P[o * 3], P[o * 3 + 1], P[o * 3 + 2])); q.boundingBox = box; q.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); parent.add(new THREE.Mesh(q, mat)); }
};

// One material drawn both as single meshes and as many copies of a shape makes the engine look up its shader again at every change, which took a fifth of a frame.
// So the copies get a twin: the same material in everything, also when it is changed later, but known to the engine as one of its own.
const twins = new WeakMap(); let last = 1e6;
export const forMany = material => { if (!material || Array.isArray(material)) return material; let t = twins.get(material); if (!t) { t = Object.create(material, { id: { value: ++last } }); twins.set(material, t); twins.set(t, t); } return t; };
