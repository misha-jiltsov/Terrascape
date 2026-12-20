// The realistic look: an optional mode, off unless the user turns it on. Off draws exactly what was drawn before it existed.
// Each part has a switch of its own, and the presets set them together:
// - leaves: light shining through leaves that have the sun behind them, a little colour
//   between leaves
// - relief: brick joints, stone courses and roof tiles catch the light like real relief (the surface is bent in the shader; nothing is downloaded)
// - shadows: a shadow map twice as wide and high (up to 4096 pixels in Balanced, 8192 in High), with soft edges, so leaves cast dappled shadows
// Nothing here knows a place, and nothing is downloaded. The photographs of brick, tiles and paving are in surfaces.js; they are shown with every look, and twice as sharp with this one.
import * as THREE from '../../three.module.js';
import { ROOM_DAY, ROOM_FADE } from './rooms.js';
import { U } from './materials.js';
import { setSurfaces } from './surfaces.js';
import './hyper.js';

export const LOOKS = { off: 'Off', balanced: 'Balanced', high: 'High', hyper: 'Hyper-real' };
export const PARTS = { leaves: 'Sun through the leaves', relief: 'Relief on brick, stone and tiles', shadows: 'Sharper shadows near you', shine: 'Reflections in windows and cars' };
const PRESET = { off: { leaves: 0, relief: 0, shadows: 0, shine: 0 }, balanced: { leaves: 1, relief: 1, shadows: 1, shine: 1 }, high: { leaves: 1, relief: 1, shadows: 2, shine: 1 }, hyper: { leaves: 1, relief: 1, shadows: 1, shine: 1 } }; // hyper-real also draws the picture in another way, see hyper.js
// what each part costs, measured on the test laptop (graphics card time a frame, docs/performance.md), shown in the panel
export const COST = { leaves: 'about 2 ms among many trees', relief: 'under 0.1 ms', shadows: 'none while you stand still', shine: 'about 1 ms near house fronts' };

U.realLeaves = { value: 0 }; U.realRelief = { value: 0 }; U.realShine = { value: 0 }; U.realShadows = { value: 0 };
let shadowsNow = 0, onShadows = () => {};
// leaves not all of one green, a little light that seeps through a crown into its shade, and, only in the realistic look, sun through the leaves
export const LEAF_REAL = '{float own=hs(floor(vW.xz*2.7)+floor(vW.y*2.7));diffuseColor.rgb*=.84+.32*own;diffuseColor.g*=.97+.06*own;if(prv<.5&&seg<.5)totalEmissiveRadiance+=diffuseColor.rgb*sunLight*vec3(.065,.075,.04);}if(realLeaves>.5){vec3 e=normalize(cam-vW);float back=pow(max(0.,dot(e,-sunAt)),3.);diffuseColor.rgb+=diffuseColor.rgb*vec3(.55,.75,.2)*back*.9;}';
export const LEAF_HEAD = 'uniform float realLeaves;';
// Windows and cars mirror the sky, which is the picture the sky itself is drawn from, and below the skyline the dark of the houses opposite. Old panes are never quite flat, so each bends the picture a little.
// Used in place of '#include <opaque_fragment>'
// the see-through number of the picture says in Hyper-real how much of a mirror a spot is
export const SHINE_HEAD = 'uniform float realShine,hyper;vec3 mirrored(vec3 to,vec3 N){vec3 r=reflect(to,N);vec3 sky=skyAt(normalize(vec3(r.x,max(r.y,.03),r.z)));return mix(vec3(dot(sky,vec3(.33)))*vec3(.2,.17,.14)*(.6+.8*ns(vec2(atan(r.z,r.x)*9.,r.y*7.))),sky,smoothstep(.04,.2,r.y+.12*(ns(vec2(atan(r.z,r.x)*14.,2.))-.5)));}';
export const GLASS_SHINE = `float clear=1.,seen=prv<.5&&seg<.5?${ROOM_FADE}:0.;if((realShine>.5||seen>0.)&&prv<.5&&seg<.5){vec3 to=normalize(vW-cam),N=normalize(cross(dFdx(vW),dFdy(vW)));if(dot(N,to)>0.)N=-N;vec2 g=vec2(vW.x+vW.z,vW.y);N=normalize(N+(vec3(ns(g*1.1),ns(g*1.3+9.),ns(g*1.1+31.))-.5)*.07);float F=.16+.84*pow(1.-clamp(-dot(to,N),0.,1.),4.);vec3 room=vec3(.028,.03,.032)*(.5+1.2*ns(g*.5+3.))*(1.-night);if(seen>0.){vec4 r=roomAt();room=mix(room,r.rgb*${ROOM_DAY.replaceAll('room.', 'r.')},seen);}vec3 pane=mix(room,mirrored(to,N)*(1.-night*.6),F)+outgoingLight*mix(.12,.04,seen);outgoingLight=realShine>.5?pane:mix(outgoingLight,pane,seen);clear=1.-F;}\n#include <opaque_fragment>\nif(hyper>.5)gl_FragColor.a=clear;`;
export const PAINT_SHINE = `if(realShine>.5&&prv<.5&&seg<.5){vec3 to=normalize(vW-cam),N=inverseTransformDirection(normal,viewMatrix);if(dot(N,to)>0.)N=-N;float F=.05+.95*pow(1.-clamp(-dot(to,N),0.,1.),5.);outgoingLight=outgoingLight*(1.-F)+mirrored(to,N)*F*(1.-night*.5);}\n#include <opaque_fragment>`;
// main.js says how to apply a shadow detail: 0 as before, 1 Balanced, 2 High
export const shadowHook = f => { onShadows = f; f(shadowsNow); };
// at street level the shadow map also covers less ground (render/viewer.js), so this shows even where the preset already has the largest map
export const shadowFactor = () => [[1, 1e9], [2, 4096], [2, 8192]][shadowsNow]; // how much larger, and at most

// v: { look: 'off' | 'balanced' | 'high', and any part set by hand }
export function partsOf(v) { const p = { ...PRESET[v?.look] || PRESET.off }; if (v?.look && v.look !== 'off') for (const k in PARTS) if (v[k] !== undefined) p[k] = v[k]; return p; }
export function setLook(v) {
  setSurfaces(v?.textures !== 0, v?.look === 'hyper' ? 2048 : v?.look && v.look !== 'off' ? 1024 : 512);
  if (U.hyper.value !== +(v?.look === 'hyper')) { U.hyper.value = +(v?.look === 'hyper'); onShadows(shadowsNow); }
  const p = partsOf(v);
  U.realLeaves.value = p.leaves;
  U.realRelief.value = p.relief; U.realShine.value = p.shine; U.realShadows.value = p.shadows;
  if (shadowsNow !== p.shadows) { shadowsNow = p.shadows; onShadows(p.shadows); }
  return p;
}
