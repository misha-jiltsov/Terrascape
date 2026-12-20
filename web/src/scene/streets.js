// Draws the streets. The map says what is there (data/streets.js, data/layout.js), a worker shapes squares of 64 m around the viewer (stream/street.js),
// and the small things beside the road are models that share one shape each (streetShapes.js).
import { SURF_HEAD, SURF_RELIEF } from '../render/surfaces.js';
import { solid as railsReach } from './railings.js';
import * as THREE from '../../three.module.js';
import { PREDICTED } from '../data/provenance.js';
import { forMany, tag, VERTEX } from '../render/materials.js';
import { THINGS } from './streetShapes.js';
import { lightStreets } from './streetLight.js';

const TILE = 64;
// One program paints all surfaces. vL: kind of surface (the numbers of S in data/streets.js), distance to the edge, and two lengths along a wall. vTi: a colour of its own
// paving (kinds 1 to 4) is laid in metres along the nearest street and across it where stream/street.js says which way it runs (vL.zw), else along north
const GROUND = /* glsl */`
float k=floor(vL.x+.5),e=vL.y,far=distance(vW,cam),fine=smoothstep(60.,12.,far),mid=smoothstep(220.,50.,far);vec2 w=vW.xz;if(k>.5&&k<4.5&&vL.z!=0.)w=vL.zw;vec3 c,t=vTi/.502;float g1=ns(w*.35),g2=ns(w*2.3),g3=ns(w*23.);rough=.95;
if(k<.5){c=vec3(.115,.114,.112)*(.8+.35*g1)*(1.+.12*(g2-.5));c*=1.+fine*.45*(ns(w*41.)-.5);float cr=abs(ns(w*.31+3.)-.5);c*=1.-.22*fine*smoothstep(.007,.0,cr)*step(.62,ns(w*.06));c*=mix(.75,1.,smoothstep(0.,.35,-e));if(texOn>.5)c=vec3(.115,.114,.112)*(.8+.35*g1)*(1.+.12*(g2-.5))*grainO(10.,w,vec2(0.),2.2)*(1.+fine*.2*(ns(w*41.)-.5))*mix(.75,1.,smoothstep(0.,.35,-e));}
else if(k<1.5){vec2 s=vec2(.9,.6),q=w/s;q.x+=.5*mod(floor(q.y),2.);vec2 f=abs(fract(q)-.5)*s,i=floor(q);float j=min(s.x*.5-f.x,s.y*.5-f.y);c=vec3(.30,.285,.26)*(.82+.3*hs(i))*(.85+.3*g2)*t;c*=mix(1.,smoothstep(.004,.016,j)*.45+.55,mid);if(texOn>.5)c*=grainO(11.,w,vec2(hs(i),hs(i+9.)),.75);}
else if(k<2.5){vec2 q=w/1.5,f=abs(fract(q)-.5)*1.5;float j=.75-max(f.x,f.y);c=vec3(.36,.35,.325)*(.88+.2*g1)*(.93+.14*g2);c*=mix(1.,smoothstep(.0,.02,j)*.35+.65,mid);c*=1.+fine*.12*(g3-.5);if(texOn>.5)c*=grainO(11.,w,vec2(0.),.8);}
else if(k<3.5){vec2 s=vec2(.21,.105),q=w/s;q.x+=.5*mod(floor(q.y),2.);vec2 f=abs(fract(q)-.5)*s,i=floor(q);float j=min(s.x*.5-f.x,s.y*.5-f.y);c=vec3(.23,.105,.075)*(.75+.5*mix(.5,hs(i),mid))*(.85+.3*g1);c*=mix(1.,smoothstep(.001,.008,j)*.5+.5,fine);if(texOn>.5)c*=grainO(11.,w,vec2(hs(i),hs(i+9.)),.75);}
else if(k<4.5){vec2 q=w/.13;q.x+=.5*mod(floor(q.y),2.);vec2 f=fract(q)-.5;c=vec3(.15,.145,.14)*(.7+.6*mix(.5,hs(floor(q)),mid))*(.85+.3*g1);c*=mix(1.,smoothstep(.5,.38,max(abs(f.x),abs(f.y)))*.6+.4,fine);if(texOn>.5)c=vec3(.15,.145,.14)*(.85+.3*g1)*surfAt(13.,w);}
else if(k<5.5){c=vec3(.30,.245,.175)*(.75+.5*g1)*(.8+.4*g2);c*=1.+fine*.5*(ns(w*37.)-.5);if(texOn>.5)c*=grainO(10.,w,vec2(0.),1.6);}
else if(k<6.5){c=mix(vec3(.085,.135,.035),vec3(.15,.18,.05),g1*.6+g2*.4);c*=1.+.35*(g3-.5)*mid;if(texOn>.5){vec3 x=surfAt(14.,w);c*=mix(vec3(x.g),x,.5);}}
else if(k<7.5){float wear=ns(w*.09);c=mix(vec3(.05,.135,.055),vec3(.075,.14,.06),wear)*(.86+.28*g1)*(1.+.25*(g3-.5)*fine);vec2 m=abs(fract(w/4.)-.5)*4.;c*=1.-.12*mid*smoothstep(.03,.0,m.x);if(texOn>.5)c*=mix(1.,surfAt(14.,w*1.7).g,.75);}
else if(k<8.5){float wear=ns(w*.11+7.);c=vTi*vTi*.5*(.8+.34*g1)*(.9+.2*g2)*(.88+.24*wear);c*=1.+mid*.3*(g3-.5);vec2 cr=floor(w*110.);c*=1.+fine*(.5*hs(cr)-.22);if(texOn>.5)c*=grainO(10.,w,vec2(0.),1.5);}
else if(k<9.5){c=vec3(.5,.42,.27)*(.85+.25*g1)*(1.+.2*(g3-.5));if(texOn>.5)c*=grainO(10.,w,vec2(0.),1.2);}
else if(k<10.5){c=vec3(.23,.085,.065)*(.9+.2*g1);c*=1.+fine*.4*(ns(w*37.)-.5);if(texOn>.5)c*=grainO(10.,w,vec2(0.),1.5);}
else if(k<11.5||k>15.5&&k<16.5){bool pool=k>15.5;vec2 a=w*1.3+vec2(time*.16,time*.11),b=w*2.1-vec2(time*.13,-time*.17),d=vec2(ns(a)-ns(a+vec2(.2,0.)),ns(b)-ns(b+vec2(0.,.2)));vec3 to=normalize(vW-cam),n=normalize(vec3(d.x*.5,1.,d.y*.5));float fr=pow(1.-clamp(-dot(to,n),0.,1.),5.)*.9+.04;vec2 p=w+d*.5+to.xz/max(.25,-to.y)*(pool?1.3:.5);vec3 deep;if(pool){vec2 f=abs(fract(p/.3)-.5);float li=abs(ns(p*1.7+time*.25)-ns(p*2.3-time*.2));deep=vec3(.13,.46,.55)*(.82+.18*smoothstep(.49,.46,max(f.x,f.y)))*(1.+.7*smoothstep(.1,.0,li));}else deep=vec3(.035,.055,.03)*(.8+.5*ns(p*.6));c=mix(deep,skyAt(reflect(to,n))*.9,fr);rough=.12;}
else if(k<13.5){float b=fract(w.x/.14);c=vec3(.24,.16,.095)*(.8+.4*hs(vec2(floor(w.x/.14),0.)))*mix(1.,smoothstep(0.,.08,b),mid);}
else if(k<14.5){c=vec3(.11,.075,.05)*(.8+.4*g2);}
else if(k<15.5){c=vec3(.31,.30,.285)*(.85+.25*g2)*t;if(texOn>.5){vec3 kn=abs(worldOf(vNormal));c*=grainO(11.,kn.y>.6?w:vec2(vW.x+vW.z,vW.y),vec2(0.),.8);if(kn.y<=.6)tK=0.;}}
else if(k<24.5){vec2 s=vec2(.225,.075),q=vL.zw/s;q.x+=.5*mod(floor(q.y),2.);vec2 f=abs(fract(q)-.5)*s;float j=min(s.x*.5-f.x,s.y*.5-f.y);c=vTi*vTi*(.78+.45*mix(.5,hs(floor(q)),mid))*(.9+.2*g2);c=mix(c,vec3(.33,.31,.28),(1.-smoothstep(.003,.008,j))*fine*.8);}
else{vec2 p=vL.zw;float a=ns(p*6.),b=ns(p*19.+5.),l=ns(p*47.+b*3.);c=vTi*vTi*(.5+a)*(.65+.7*b)*mix(1.,.4+1.2*l,mid)*(1.-.35*smoothstep(26.,9.,far));rough=1.;} // between the leaves near the viewer it is dark
if((k==1.||k==2.||k==3.)&&e>-.16&&e<=0.)c=vec3(.33,.32,.30)*(.85+.25*g2);
diffuseColor.rgb=c;`;
// Railings, wire, boards and nets are flat; what is open between the bars is left out. Far away the bars are finer than a pixel: they become an even, see-through band (0.9.43), and only posts and rails stay lines.
const FENCE = /* glsl */`
float k=floor(vL.x+.5),H=vL.y,u=vL.z,v=vL.w,fw=max(fwidth(u),1e-4),fh=max(fwidth(v),1e-4),on=0.,dim=1.;
#define ROD(d,r,w) clamp(((r)-(d))/(w)+.5,0.,1.)*min(1.,(r)*2.4/(w)+.25)
if(k<1.5){float b=abs(fract(u/.11)-.5)*.11;on=mix(ROD(b,.009,fw),.2,smoothstep(.02,.045,fw));float p=abs(fract(u/2.4)-.5)*2.4;on=max(on,max(ROD(p,.022,fw),max(ROD(abs(v-H*.93),.018,fh),ROD(abs(v-.14),.018,fh))));}
else if(k<2.5){vec2 q=vec2(u+v,u-v)/.075,f=abs(fract(q)-.5);on=mix(clamp((max(f.x,f.y)-.44)/(fw/.075)+.5,0.,1.),.22,smoothstep(.012,.03,max(fw,fh)));float p=abs(fract(u/3.)-.5)*3.;on=max(on,max(ROD(p,.03,fw),max(ROD(H-v,.04,fh),ROD(abs(v-H*.5),.015,fh))));}
else if(k<3.5){on=step(.04,fract(u/.15));dim=.8+.4*hs(vec2(floor(u/.15),3.));}
else if(k<6.5){on=step(H*.45,v);if(abs(fract(u/2.)-.5)*2.<.05)on=1.;}
else{vec2 q=vec2(u,v)/.05,f=abs(fract(q)-.5);on=mix(clamp((max(f.x,f.y)-.42)/(fw/.05)+.5,0.,1.),.28,smoothstep(.01,.025,max(fw,fh)));if(v>H-.07){on=1.;dim=20.;}}
if(on<.12)discard;diffuseColor.rgb=vTi*vTi*dim;diffuseColor.a=on;`;

// What the worker has to know
export const streetJob = place => ({ do: 'streets', given: { details: place.streets.settled(), ...place.streetGround, marks: place.streetMarks, steps: place.streetPlan.steps, wells: place.streetPlan.wells, flats: place.streetPlan.flats, fences: place.streetPlan.fences } });

export function addStreets(stage, place, { stream, pool }) {
  const { streets: st, HALF, streetPlan: plan } = place; if (!st) return null; const group = stage.layers.streets, things = stage.layers.furniture, cells = new Map(), head = 'attribute vec4 look;attribute vec3 tint;varying vec4 vL;varying vec3 vTi;', body = 'vL=look;vTi=tint;', vary = 'varying vec4 vL;varying vec3 vTi;';
  const ground = tag(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), '.36,.36,.4', VERTEX, { soft: true, vertexHead: head, vertex: body, fragmentHead: SURF_HEAD + vary + 'float rough;', fragment: GROUND, replace: { '#include <normal_fragment_maps>': `#include <normal_fragment_maps>\nif(normal.y>-2.){${SURF_RELIEF}}`, '#include <roughnessmap_fragment>': 'float roughnessFactor=rough;' } });
  const lines = tag(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 }), '.8,.8,.8', VERTEX, { soft: true, vertexHead: head, vertex: body, fragmentHead: vary, fragment: 'diffuseColor.rgb=vTi*vTi*.72*(.93+.1*ns(vW.xz*.9))*(1.-smoothstep(60.,14.,distance(vW,cam))*(.14*ns(vW.xz*31.)+.28*smoothstep(.7,.95,ns(vW.xz*57.))));' });
  const fences = tag(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .7, alphaToCoverage: true }), '.3,.5,.6', VERTEX, { vertexHead: head, vertex: body, fragmentHead: vary + 'uniform vec4 solidTo;', uniforms: { solidTo: railsReach }, fragment: FENCE + '\nif((k<1.5||k>2.5&&k<6.5)&&distance(vW,solidTo.xyz)<solidTo.w)discard;' }); // there scene/railings.js has real bars

  // ---------- the worker that shapes the squares
  let busy = 0, bytes = 0, turn = 0, reach = 260, done = 0, count = 0;
  const make = (r, mat, c, shadow) => { if (!r) return null; const g = new THREE.BufferGeometry(); for (const [name, k, n, norm] of [['position', 'p', 3], ['normal', 'n', 3, true], ['look', 'l', 4], ['tint', 't', 3, true], ['prov', 'v', 2]]) g.setAttribute(name, new THREE.BufferAttribute(r[k], n, !!norm)); g.setIndex(new THREE.BufferAttribute(r.i, 1)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = shadow; group.add(m); for (const k in r) c.bytes += r[k].byteLength; return m; };
  const todo = [], pump = () => { while (busy < 2 && todo.length) { const c = todo.pop(); if (c.state === 'none') grow(c); } };
  async function grow(c) { c.state = 'busy'; busy++; try { const r = await pool.run({ do: 'street', tx: c.tx, ty: c.ty }); stream.later(() => { c.bytes = 0; c.parts = [make(r.ground, ground, c, true), make(r.paint, lines, c, false), make(r.fence, fences, c, true)]; if (c.parts[0]) c.parts[0].noLampShade = true; if (c.parts[2]) c.parts[2].lampCut = FENCE.replace('on<.12', 'on<hs(floor(gl_FragCoord.xy))'); c.state = 'ready'; bytes += c.bytes; done++; F.onChange(); }); } catch (e) { c.state = 'failed'; F.onError(e); } busy--; pump(); }
  const away = (c, x, y) => Math.hypot(Math.max(0, Math.abs((c.tx + .5) * TILE - x) - TILE / 2), Math.max(0, Math.abs((c.ty + .5) * TILE - y) - TILE / 2)), drop = c => { for (const m of c.parts) if (m) { group.remove(m); m.geometry.dispose(); } bytes -= c.bytes; cells.delete(c.key); };

  // ---------- models: one list for each kind, filled with those close enough
  const solid = tag(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .65 }), '.75,.6,.3', VERTEX, { replace: { '#include <emissivemap_fragment>': '#include <emissivemap_fragment>\nif(vColor.r>.99&&vColor.b<.7&&vColor.g>.8)totalEmissiveRadiance+=vec3(1.,.8,.55)*6.*smoothstep(.15,.6,lamps);' } }), kinds = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), size = new THREE.Vector3(), last = new THREE.Vector3(1e9, 0, 0);
  for (const p of plan.props) { p.z = place.ground(...p.p) + (p.flat ? .05 : 0); (kinds.get(p.kind) || kinds.set(p.kind, []).get(p.kind)).push(p); }
  lightStreets(place, plan.props, st.land);
  const sets = [...kinds].map(([k, list]) => { const g = THINGS[k].make(st.land), m = new THREE.InstancedMesh(g, forMany(solid), list.length); g.setAttribute('prov', new THREE.InstancedBufferAttribute(new Uint8Array(list.length * 2), 2)); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.count = 0; things.add(m); return { list, m, far: THINGS[k].far }; });
  function arrange(pos, q) { last.copy(pos); for (const { list, m, far } of sets) { let n = 0; const pv = m.geometry.attributes.prov; for (const p of list) { if (Math.hypot(p.p[0] - pos.x, p.z - pos.y, -p.p[1] - pos.z) > far * q) continue; m.setMatrixAt(n, M.compose(V.set(p.p[0], p.z, -p.p[1]), Q.setFromAxisAngle(up, p.a), p.s ? size.set(p.s, p.s, p.s) : one)); pv.setXY(n++, p.from, PREDICTED); } m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = pv.needsUpdate = true; } }

  const F = {
    name: 'Streets', onChange() {}, onError() {}, plan, get count() { return count; }, under: 0, // how far around the viewer every square is there, so that the ground below may be left out
     get queue() { return busy + todo.length; }, get used() { return bytes; }, get tiles() { return done; }, set reach(v) { reach = v; }, get reach() { return reach; }, nearby: () => [...cells.values()].some(c => c.used === turn && (c.state === 'busy' || c.state === 'none')),
    update(pos, q) {
      turn++; const x = pos.x, y = -pos.z, high = Math.max(0, pos.y - place.ground(x, y)), R = Math.min(700, reach * q + high * .8), list = [];
      for (let j = Math.floor((y - R) / TILE); j <= Math.floor((y + R) / TILE); j++) for (let i = Math.floor((x - R) / TILE); i <= Math.floor((x + R) / TILE); i++) { if (Math.abs((i + .5) * TILE) > HALF + TILE || Math.abs((j + .5) * TILE) > HALF + TILE) continue; const key = i * 100003 + j; let c = cells.get(key); if (!c) cells.set(key, c = { key, tx: i, ty: j, state: 'none' }); const d = away(c, x, y); if (d < R) { c.used = turn; if (c.state === 'none') list.push([d, c]); } }
      todo.length = 0; for (const [, c] of list.sort((a, b) => b[0] - a[0])) todo.push(c); pump(); count = 0;
      for (const c of cells.values()) if (c.parts) { count++; const d = away(c, x, y), l = Math.hypot(d, high); [d < R, d < R && l < 420 * q, d < R && l < 260 * q].forEach((on, i) => { if (c.parts[i]) c.parts[i].visible = on; }); }
      let full = R - TILE; for (const c of cells.values()) if (c.used === turn && !c.parts) full = Math.min(full, away(c, x, y)); F.under = Math.max(0, full - 2); if (last.distanceTo(pos) > 12) arrange(pos, q);
    },
    trim(over) { const was = over; for (const c of [...cells.values()].filter(c => c.parts && c.used < turn).sort((a, b) => a.used - b.used)) { if (over <= 0) break; over -= c.bytes; drop(c); } return was - over; },
  }; stream.parts.push(F); return F;
}
