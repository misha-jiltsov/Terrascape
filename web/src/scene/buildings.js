// Houses and larger buildings, in three levels of detail: 0 shell, 1 windows and doors, 2 trimmings.
import * as THREE from '../../three.module.js';
import { tag, VERTEX } from '../render/materials.js';
import { GLASS_SHINE, SHINE_HEAD } from '../render/realistic.js';
import { LIT_FRAGMENT, ROOM_GLSL, ROOM_HEAD, ROOM_VERTEX, ROOM_VERTEX_HEAD, STAIN_OUT } from '../render/rooms.js';
import { SURF_HEAD, SURF_RELIEF } from '../render/surfaces.js';
import { buildHouses } from './houseShapes.js';
import { FACE_AFTER, FACE_FRAGMENT, FACE_HEAD, FACE_VERTEX, FACE_VERTEX_HEAD } from './plainHouses.js';
import { lookOf, topOf } from './styles.js';
import { bytesOf, unpack } from '../stream/pack.js';
import { piecesMesh, sizeOf } from './pieces.js';
import { signMesh } from './shopSigns.js';

const LEVEL = { wall: 0, roof: 0, plain: 0, face: 0, glass: 0, trim: 1, lit: 1 }; // which detail a part belongs to
const HS = '.95,.5,.2', RS = '.8,.32,.2';
// The relief of the realistic look (render/realistic.js): brick joints and stone courses sink a centimetre into the wall, each row of tiles stands proud of the
// one above. The surface is only bent in the shader, up to 45 m away; with the look off nothing of this runs
const BUMP = `uniform float realRelief;float sdv(float e0,float e1,float x){float t=clamp((x-e0)/(e1-e0),0.,1.);return 6.*t*(1.-t)/(e1-e0);}
vec2 groove(float q,float jw,float e){float d=min(q,1.-q);return vec2(1.-smoothstep(jw,jw+e,d),-sdv(jw,jw+e,d)*(q<.5?1.:-1.));}
vec3 reliefN(vec3 N,vec3 G){vec3 g=mat3(viewMatrix)*G;return normalize(N-(g-N*dot(g,N)));}`;
// the slope of the relief in the world (its gradient), worked out exactly rather than from neighbouring pixels, and faded out where a brick is under ~8 pixels high so far walls do not shimmer
const WALL_H = `vec3 wallG(){if(vSkin<.5||vSkin>2.5)return vec3(0.);vec3 bn=abs(normalize(cross(dFdx(vW),dFdy(vW))));if(bn.y>.7)return vec3(0.);bool zx=bn.x>bn.z;float bx=zx?vW.z:vW.x;vec3 gx=zx?vec3(0,0,1):vec3(1,0,0);bool st=vSkin>1.5;vec2 bs=st?vec2(.95,.42):vec2(.22,.075);float fade=1.-smoothstep(.05,.14,length(fwidth(vW))/bs.y);if(fade<=0.)return vec3(0.);float br=floor(vW.y/bs.y);vec2 a=groove(fract(bx/bs.x+mod(br,2.)*.5),st?.008:.035,st?.012:.04),b=groove(fract(vW.y/bs.y),st?.015:.07,st?.02:.08);return -.006*fade*(a.x>b.x?a.y/bs.x*gx:b.y/bs.y*vec3(0,1,0));}`;
const ROOF_H = `vec3 roofG(){vec3 n=normalize(cross(dFdx(vW),dFdy(vW)));if(n.y<0.)n=-n;vec2 g=n.xz;float gl=length(g);if(gl<=.12)return vec3(0.);g/=gl;float fade=1.-smoothstep(.05,.14,length(fwidth(vW))/.13);if(fade<=0.)return vec3(0.);float t=dot(vW.xz,vec2(-g.y,g.x)),s=vW.y*gl-dot(vW.xz,g)*n.y,r=floor(s/.13),d=fract(s/.13),hd=-smoothstep(0.,.15,d)+(1.-d)*sdv(0.,.15,d);vec2 c=groove(fract(t/.34+r*.5),.02,.03);return fade*(.012*hd*vec3(-g.x*n.y,gl,-g.y*n.y)/.13-.004*c.y*vec3(-g.y,0.,g.x)/.34);}`;
const relief = f => ({ '#include <normal_fragment_maps>': `#include <normal_fragment_maps>\n${SURF_RELIEF}else if(realRelief>.5){float dd=length(vViewPosition);if(dd<45.)normal=reliefN(normal,${f}*smoothstep(45.,15.,dd));}` });
// A roof of red tiles gets the clay tiles of its region, a grey or brown one slates, a flat one felt; green copper stays as it is
const TILES = `vec3 wn=worldOf(vNormal);if(wn.y<0.)wn=-wn;float wl=length(wn.xz);vec3 dc=diffuseColor.rgb;if(texOn>.5&&(wl<=.12||dc.g<1.12*dc.r)){if(wl>.12){vec2 h=wn.xz/wl;tB=vec3(-h.x*wn.y,wl,-h.y*wn.y);tT=cross(tB,wn);vec3 tx=surfAt(dc.r>1.45*dc.g?usual.z:9.,vec2(dot(vW,tT),dot(vW,tB)));diffuseColor.rgb*=mix(vec3(dot(tx,vec3(.3,.55,.15))),tx,.6);}else{diffuseColor.rgb*=surfAt(10.,vec2(vW.x,-vW.z));}}
else {`;
// Sills, frames, doors, pipes and ledges. Paint is nearly even; 1 is brick, 2 stone with a grain, 4 bricks set on end over a window
const TRIM = `float d=distance(vW,cam);if(d<70.){float k=smoothstep(70.,25.,d);vec3 wn=worldOf(vNormal);bool up=abs(wn.y)>.7;vec2 q=up?vec2(vW.x,-vW.z):vec2(dot(vW,normalize(vec3(wn.z,0.,-wn.x)+vec3(1e-5))),vW.y);
if(vSkin>3.5){float f=abs(fract(q.x/.075)-.5);diffuseColor.rgb*=(1.+k*.35*(hs(vec2(floor(q.x/.075),floor(vW.y/.3)))-.5))*mix(1.,up?1.:1.25,k*smoothstep(.43,.46,f));}
else if(vSkin>1.5)diffuseColor.rgb*=mix(vec3(1.),(texOn>.5?grainO(5.,q,vec2(0.),.9):vec3(1.))*(.86+.28*ns(q*2.3)),k);
else if(vSkin>.5){if(texOn>.5&&!up)diffuseColor.rgb*=mix(vec3(1.),vec3(dot(surfAt(usual.x,q),vec3(.3,.55,.15))),k);}
else diffuseColor.rgb*=1.-k*.07*ns(q*vec2(9.,5.));}`;
// A flat roof: strips of felt a metre wide with their laps and cross joints, or gravel; a little dirt where water stands. vSkin tells which way the strips lie (plainHouses.js)
const FLAT = `{float d=distance(vW,cam);if(vSkin>63.5){float s=vSkin-64.,g=step(63.5,s),a=(s-64.*g)/64.*3.14159265;vec2 u=vec2(cos(a),-sin(a)),q=vec2(dot(vW.xz,u),dot(vW.xz,vec2(-u.y,u.x)));float near=smoothstep(90.,20.,d);
if(g<.5){float r=floor(q.y),f=fract(q.y),x=q.x/7.5+hs(vec2(r,3.))*1.,w=fwidth(q.y);diffuseColor.rgb*=1.+(hs(vec2(r,floor(x)))-.5)*.07*near;float lap=smoothstep(.06+w,.06,f)*step(w,.25),end=smoothstep(.012+w*.13,.008,fract(x));diffuseColor.rgb*=1.-.3*max(lap,end)*near;diffuseColor.rgb*=1.+(hs(floor(q*60.))-.5)*.07*smoothstep(14.,4.,d)*(1.-smoothstep(.3,.8,length(fwidth(q))*60.));}
else{float px=length(fwidth(q));diffuseColor.rgb*=1.06+.07*ns(q*.45);if(px*9.<.7){float gr=1.+(ns(q*9.)-.5)*.06*(1.-smoothstep(.25,.7,px*9.));if(px*34.<.7)gr+=(ns(q*34.)-.5)*.16*(1.-smoothstep(.25,.7,px*34.));diffuseColor.rgb*=gr;}}
if(texOn>.5)diffuseColor.rgb*=mix(vec3(1.),vec3(dot(surfAt(10.,q),vec3(.3,.55,.15))),near*.3);}
else diffuseColor.rgb*=.97;}`;
function materials() {
  const skin = `vec3 wn=worldOf(vNormal);if(texOn>.5&&vSkin<2.5&&abs(wn.y)<.5){tT=normalize(vec3(wn.z,0.,-wn.x));tB=vec3(0.,1.,0.);vec3 dc=diffuseColor.rgb;float l=vSkin<.5?5.:vSkin>1.5?4.:dc.r<1.5*dc.g?2.:hs(floor(dc.rg*255.+.5))<.6?usual.x:usual.y;vec3 tx=surfAt(l,vec2(dot(vW,tT),vW.y));diffuseColor.rgb*=mix(vec3(dot(tx,vec3(.3,.55,.15))),tx,.7);}
else if(vSkin>2.5)diffuseColor.rgb*=1.-.3*smoothstep(.8,.98,fract(vW.y/.19))*smoothstep(60.,12.,d);
else if(vSkin>.5){vec3 bn=abs(normalize(cross(dFdx(vW),dFdy(vW))));float up=step(.7,bn.y),bx=bn.x>bn.z?vW.z:vW.x;bool st=vSkin>1.5;vec2 bs=st?vec2(.95,.42):vec2(.22,.075);float br=floor(vW.y/bs.y);vec2 bq=fract(vec2(bx/bs.x+mod(br,2.)*.5,vW.y/bs.y)),bw=st?vec2(.985,.965):vec2(.93,.86);float far=st?smoothstep(70.,20.,d):smoothstep(26.,7.,d);diffuseColor.rgb*=1.-(1.-up)*far*(st?.2:.22)*max(step(bw.x,bq.x),step(bw.y,bq.y));if(st)diffuseColor.rgb*=1.+(hs(vec2(br,floor(bx/bs.x+mod(br,2.)*.5)))-.5)*.09*far*(1.-up);}
else diffuseColor.rgb*=1.-.06*ns(vW.xz*7.+vW.y*9.)*smoothstep(40.,8.,d);`;
  const material = (o, seg, e) => tag(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }), seg, VERTEX, e);
  // light in the windows: left out altogether by day. One pass: for see-through things with two sides the engine would otherwise draw twice and prepare the shader anew each time
  const lit = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0, forceSinglePass: true }); let on = true; Object.defineProperty(lit, 'visible', { get: () => on && lit.opacity > .01, set: v => { on = v; } });
  const behind = { vertexHead: ROOM_VERTEX_HEAD, vertex: ROOM_VERTEX }; tag(lit, '1.,.8,.4', VERTEX, { ...behind, fragmentHead: ROOM_HEAD + 'uniform float hyper;', fragment: LIT_FRAGMENT });
  // dirt only darkens what is behind it: the colour on the screen is multiplied with it, and the picture's see-through number stays
  const stain = tag(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, forceSinglePass: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), HS, VERTEX, { ...behind, fragmentHead: ROOM_VERTEX_HEAD + 'uniform float hyper;', replace: { '#include <opaque_fragment>': STAIN_OUT, '#include <colorspace_fragment>': '' } });
  return {
    wall: material({ roughness: .82 }, HS, { fragmentHead: SURF_HEAD + BUMP + WALL_H, replace: relief('wallG()'), fragment: '{float d=distance(vW,cam);' + skin + 'diffuseColor.rgb*=.99;}' }),
    // Tiles in rows along the eave of each roof plane: across (t) along the eave, up (s) the slope, in metres, so every plane shows them the same size and the
    // same way round whatever its slope or direction. Flat roofs get no tiles. The plane comes from the slope of the surface where it is drawn
    roof: material({ roughness: .9 }, RS, { fragmentHead: SURF_HEAD + BUMP + ROOF_H, replace: relief('roofG()'), fragment: '{float d=distance(vW,cam);' + TILES + 'vec3 n=normalize(cross(dFdx(vW),dFdy(vW)));if(n.y<0.)n=-n;vec2 g=n.xz;float gl=length(g);if(gl>.12){g/=gl;float t=dot(vW.xz,vec2(-g.y,g.x)),s=vW.y*gl-dot(vW.xz,g)*n.y,r=floor(s/.13),c=hs(vec2(r,floor(t/.34+r*.5))),px=max(fwidth(s)/.13,fwidth(t)/.34),sharp=1.-smoothstep(.3,.8,px);diffuseColor.rgb*=mix(.97,.8+.34*c,sharp);diffuseColor.rgb*=1.-.35*smoothstep(.82,1.,fract(s/.13))*smoothstep(50.,12.,d)*sharp;}else diffuseColor.rgb*=1.-.05*ns(vW.xz*3.)*smoothstep(60.,10.,d);}diffuseColor.rgb*=.97+.06*ns(vW.xz*.6);}' }),
    plain: material({ roughness: .9 }, RS, { fragmentHead: SURF_HEAD, fragment: FLAT }),
    glass: material({ roughness: .08, metalness: .75, color: 0x8fa0ad }, '.35,.75,1.', { ...behind, fragmentHead: ROOM_HEAD + SHINE_HEAD, replace: { '#include <opaque_fragment>': GLASS_SHINE } }), trim: material({ roughness: .7 }, HS, { fragmentHead: SURF_HEAD, fragment: `{${TRIM}}` }),
    face: material({ roughness: .85 }, HS, { vertexHead: FACE_VERTEX_HEAD, vertex: FACE_VERTEX, fragmentHead: ROOM_GLSL + FACE_HEAD, fragment: FACE_FRAGMENT, replace: FACE_AFTER }),
    lit, stain,
  };
}

// The check for the missing-texture fault of 0.9.21: an ordinary building (not glass, not a tower, at most 16 floors) whose walls only have windows the shader
// paints looks like the far-away form from close by (a roof of one leaning slope is the exception: its fronts lean with it). Answers such buildings within r metres of a spot of the plan, for the hidden tests and the log
export const painted = (houses, x, y, r) => houses.filter(h => h.drawn?.windows === 'shader' && h.roof?.k !== 'slope' && !/^(glass|tower|shed|church)$/.test(h.drawn.look) && h.drawn.floors <= 16 && h.p.some(p => Math.hypot(p[0] - x, p[1] - y) < r));

// The houses around a laser-scanned square, in blocks of about 100 m, so that blocks outside the view cost nothing.
export function addBuildings(stage, { D, ground, roadAt, roadType, about, HALF }) {
  const lod = [[], [], []], m = materials(), blocks = [], K = Math.max(1, Math.round(2 * HALF / 105)), W = 2 * HALF / K, groups = new Map();
  for (const h of D.houses) { let x = 0, y = 0; for (const p of h.p) { x += p[0] / h.p.length; y += p[1] / h.p.length; } const k = Math.floor((y + HALF) / W) * 1000 + Math.floor((x + HALF) / W); (groups.get(k) || groups.set(k, []).get(k)).push(h); }
  const add = (g, mat, level, shadow = true) => { if (!g.attributes.position.count) return null; const o = new THREE.Mesh(g, mat); o.castShadow = shadow; o.receiveShadow = mat !== m.lit; o.matrixAutoUpdate = false; stage.layers.buildings.add(o); lod[level].push(o); return o; }, many = (kind, d, mat, level, shadow) => { const o = piecesMesh(kind, d, mat); o.castShadow = shadow; o.receiveShadow = mat !== m.lit; stage.layers.buildings.add(o); lod[level].push(o); return o; };
  for (const houses of groups.values()) {
    const G = buildHouses({ houses, around: D.houses }, ground, roadAt, roadType, about); add(G.wall, m.wall, 0); add(G.roof, m.roof, 0); add(G.plain, m.plain, 0); add(G.face, m.face, 0); add(G.glass, m.glass, 0, false); add(G.trim, m.trim, 1); add(G.lit, m.lit, 1, false); for (const k in G.pieces) for (const s in G.pieces[k]) many(s, G.pieces[k][s], m[k], LEVEL[k], k !== 'glass' && k !== 'lit');
    const names = signMesh(houses.flatMap(h => h.signs || [])); if (names) { stage.layers.buildings.add(names); lod[1].push(names); }
    for (const b of G.blocks) { const o = add(b.geo, m.trim, 2, false); if (o) { o.at = b; blocks.push(o); } for (const s in b.pieces) { const q = many(s, b.pieces[s], m.trim, 2, false); q.at = b; blocks.push(q); } for (const s in b.stain) { const q = many(s, b.stain[s], m.stain, 2, false); q.receiveShadow = false; q.at = b; blocks.push(q); } }
  }
  // frames and sills are a few centimetres wide: a block further away than this shows none of them, so it is drawn without
  const fine = lod[1].map(o => { if (!o.boundingSphere) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); } const b = o.boundingSphere || o.geometry.boundingSphere; return { o, x: b.center.x, y: b.center.y, z: b.center.z, r: Math.min(b.radius, 90), casts: o.castShadow, on: true }; });
  let detail = 2;
  const showTrim = () => { for (const o of blocks) o.visible = !!o.close && detail === 2; for (const f of fine) f.o.visible = f.on && detail >= 1; };
  return {
    litMaterial: m.lit, lod,
    setDetail(v) { detail = v; lod.forEach((l, i) => l.forEach(o => { o.visible = i <= v; })); showTrim(); },
    update(pos, near) { for (const o of blocks) o.close = Math.hypot(o.at.x - pos.x, -o.at.y - pos.z) < 105 * near && pos.y < 95 * near; for (const f of fine) { const d = Math.hypot(f.x - pos.x, f.y - pos.y, f.z - pos.z) - f.r; f.on = d < 210 * near; f.o.castShadow = f.casts && d < 60 * near; } showTrim(); },
  };
}

// Many thousands of houses over a large area. Simple shells in squares of about 600 m as far as a house still covers a few pixels,
// and full houses in the squares of 160 m around the viewer. Both are made in the background and let go of again when memory is needed.
// into: the group they are put into, when they are not the houses of the place itself
export function addManyBuildings(stage, place, { stream, pool, into = null }) {
  const { D, HALF, about } = place, m = materials(), group = into || stage.layers.buildings, S = 160, K = Math.max(1, Math.round(2 * HALF / 600)), W = 2 * HALF / K, cells = new Map(), sharp = !/^(satellite|basemap)$/.test(about.imagery), lod = [[], [], []], squares = new Map(), square = v => Math.min(K - 1, Math.max(0, Math.floor((v + HALF) / W)));
  D.houses.forEach((h, k) => { const x = (h.box[0] + h.box[2]) / 2, y = (h.box[1] + h.box[3]) / 2, key = Math.floor(x / S) * 100003 + Math.floor(y / S); let c = cells.get(key); if (!c) { const cx = (Math.floor(x / S) + .5) * S, cy = (Math.floor(y / S) + .5) * S, big = square(cy) * K + square(cx); cells.set(key, c = { cx, cy, z: h.g, houses: [], state: 'none' }); const s = squares.get(big) || squares.set(big, { x: (square(cx) + .5) * W - HALF, y: (square(cy) + .5) * W - HALF, r: W / 2 + 100, lo: 1e9, hi: -1e9, cells: [], state: 'none', used: 0 }).get(big); s.cells.push(c); c.square = s; } c.houses.push(k); const s = c.square; s.lo = Math.min(s.lo, h.g); s.hi = Math.max(s.hi, topOf(h)); });
  const all = [...squares.values()], pos = new THREE.Vector3(1e9, 0, 0), full = new Set(); let detail = 2, near = 1, reach = 8000, turn = 0, busy = 0, bytes = 0, todo = [], onHorizon = null, unseen = 0;
  const regroup = s => { const g = s.o.geometry; g.clearGroups(); let from = -1, n = 0; const end = () => { if (n) g.addGroup(from, n, 0); n = 0; }; for (const c of s.cells) if (c.full?.visible) end(); else { if (!n) from = c.start; n += c.count; } end(); s.dirty = false; };
  const away = c => Math.hypot(Math.max(0, Math.abs(c.cx - pos.x) - S / 2), Math.max(0, Math.abs(c.cy + pos.z) - S / 2), Math.max(0, pos.y - c.z - 20)), far = s => Math.hypot(Math.max(0, Math.abs(s.x - pos.x) - s.r), Math.max(0, Math.abs(s.y + pos.z) - s.r), Math.max(0, pos.y - s.hi));
  async function shells(s) {
    s.state = 'busy'; busy++; try { const r = await pool.run({ do: 'shells', cells: s.cells.map(c => c.houses), sharp }); stream.later(() => { const geo = unpack(r.geo), o = s.o = new THREE.Mesh(geo, [m.face]); o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; s.cells.forEach((c, i) => { [c.start, c.count] = r.ranges[i]; }); s.bytes = bytesOf(geo); bytes += s.bytes; s.state = 'ready'; group.add(o); lod[0].push(o); regroup(s); show(); B.onChange(); }); } catch (e) { s.state = 'failed'; B.onError(e); } busy--; pump();
  }
  async function houses(c) {
    c.state = 'busy'; busy++; try { const r = await pool.run({ do: 'houses', list: c.houses }); stream.later(() => {
      Array.from(c.houses).forEach((i, n) => { for (const k in r.told[n]) if (r.told[n][k] !== undefined) D.houses[i][k] = r.told[n][k]; }); // for the panel on the right
      { const bad = painted(Array.from(c.houses, i => D.houses[i]), c.cx, c.cy, 1e9); if (bad.length) console.warn(`${bad.length} ordinary buildings drawn with painted windows only: ${bad.slice(0, 5).map(h => h.id).join(', ')}`); }
      const g = c.full = new THREE.Group(), put = (p, mat, level, shadow) => { if (!p) return; const geo = unpack(p), o = new THREE.Mesh(geo, mat); o.castShadow = shadow; o.receiveShadow = mat !== m.lit; o.matrixAutoUpdate = false; o.level = level; c.bytes += bytesOf(geo); g.add(o); }, many = (kind, d, mat, level, shadow) => { const o = piecesMesh(kind, d, mat); o.castShadow = shadow; o.receiveShadow = mat !== m.lit; o.level = level; c.bytes += sizeOf(d); g.add(o); }; c.bytes = 0;
      put(r.parts.wall, m.wall, 0, true); put(r.parts.roof, m.roof, 0, true); put(r.parts.plain, m.plain, 0, true); put(r.parts.face, m.face, 0, true); put(r.parts.glass, m.glass, 0, false); put(r.parts.trim, m.trim, 1, true); put(r.parts.lit, m.lit, 1, false); for (const b of r.blocks) { put(b.geo, m.trim, 2, false); for (const s in b.pieces) many(s, b.pieces[s], m.trim, 2, false); for (const s in b.stain) many(s, b.stain[s], m.stain, 2, false); } for (const k in r.pieces) for (const s in r.pieces[k]) many(s, r.pieces[k][s], m[k], LEVEL[k], k !== 'glass' && k !== 'lit'); { const names = signMesh(Array.from(c.houses).flatMap(i => D.houses[i].signs || [])); if (names) { names.level = 1; c.bytes += 9e5; g.add(names); } } bytes += c.bytes; group.add(g); full.add(c); c.state = 'ready'; c.seen = false; show(); B.onChange(); }); } catch (e) { c.state = 'failed'; B.onError(e); } busy--; pump();
  }
  const pump = () => { while (busy < pool.count * 2 && todo.length) { const j = todo.pop(); if (j.state === 'none') j.cells ? shells(j) : houses(j); } };
  const dropCell = c => { for (const o of c.full.children) o.geometry.dispose(); group.remove(c.full); full.delete(c); c.full = null; c.state = 'none'; bytes -= c.bytes; if (c.square.o) c.square.dirty = true; }, dropSquare = s => { s.o.geometry.dispose(); group.remove(s.o); lod[0].splice(lod[0].indexOf(s.o), 1); s.o = null; s.state = 'none'; bytes -= s.bytes; };
  const show = () => {
    const R = 190 * near / stream.pressure, most = reach / stream.pressure; unseen = 0; for (const c of full) { const d = away(c), on = detail > 0 && d < R; if (c.full.visible !== on || !c.seen) { c.full.visible = on; c.seen = true; if (c.square.o) c.square.dirty = true; } if (on) { c.used = turn; for (const o of c.full.children) o.visible = o.level <= detail && (o.level < 2 || d < 70 * near); } }
    for (const s of all) if (s.o) { s.o.visible = far(s) < most; if (s.o.visible) { s.used = turn; if (onHorizon?.(s.x, s.y, s.r, s.hi)) { s.o.visible = false; unseen++; } } if (s.dirty) regroup(s); }
  };
  const B = {
    name: 'Buildings', litMaterial: m.lit, lod, onChange() {}, onError() {}, get count() { return full.size + lod[0].length; }, get queue() { return busy + todo.length; }, get used() { return bytes; }, get unseen() { return unseen; },
    set reach(v) { reach = v; }, get reach() { return reach; }, set horizon(f) { onHorizon = f; },
    setDetail(v) { detail = v; show(); },
    update(p, n) {
      near = n; pos.copy(p); turn++; const R = 190 * near / stream.pressure, most = reach / stream.pressure, list = []; for (const s of all) if (s.state === 'none') { const d = far(s); if (d < most * 1.05) list.push([d + 150, s]); } if (detail) for (const c of cells.values()) if (c.state === 'none') { const d = away(c); if (d < R * 1.15) list.push([d, c]); }
      todo = list.sort((a, b) => b[0] - a[0]).map(q => q[1]); pump(); show();
    },
    nearby: () => todo.length > 0 && todo.at(-1) && (todo.at(-1).cells ? far(todo.at(-1)) < 2500 : true) || [...cells.values()].some(c => c.state === 'busy'),
    trim(over) { const from = over, old = [...[...full].filter(c => !c.full.visible), ...all.filter(s => s.o && s.used < turn)].sort((a, b) => (a.used || 0) - (b.used || 0)); for (const c of old) { if (over <= 0) break; over -= c.bytes; c.cells ? dropSquare(c) : dropCell(c); } if (from !== over) show(); return from - over; },
  };
  group.streamed = true; stream.parts.push(B); return Object.assign(B, { materials: m });
}
