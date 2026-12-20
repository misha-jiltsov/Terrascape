// Land in square tiles: near the viewer small and fine, far away large and coarse. One material draws the picture from above, the land cover, water, roads and paths.
import { SURF_HEAD } from '../render/surfaces.js';
import * as THREE from '../../three.module.js';
import { MEASURED, ESTIMATED, INVENTED } from '../data/provenance.js';
import { tag, U } from '../render/materials.js';
import { EDGE, T, W } from '../stream/tile.js';
import { compresses, hand, textureOf } from '../stream/textures.js';
import { clamp } from '../core/util.js';

const M = 256;
const HEAD = SURF_HEAD + `uniform sampler2D pic,ink,cover,mask,ways;uniform float shapeN;uniform vec2 slab;uniform float maskHalf,under;uniform vec3 picBox;uniform vec3 warm;uniform float per,landHalf,hole,rim,bareTown,treeReach,through;varying vec2 vTile;varying vec3 vUp;varying float vBrook;
float wat=0.,rgh=.96,bump=0.;vec3 wN=vec3(0.,1.,0.),rfl=vec3(0.),segCol=vec3(.28,.31,.37);
vec2 slope(vec2 p,float e){return vec2(ns(p+vec2(e,0.))-ns(p-vec2(e,0.)),ns(p+vec2(0.,e))-ns(p-vec2(0.,e)))/(2.*e);}
// what covers a spot (data/outlines.js): the edge between two surfaces runs where their distances are equal, not at the border of a cell
int shapeAt(vec2 m){vec2 p=m*shapeN-.5;vec2 b=clamp(floor(p),vec2(0.),vec2(shapeN-2.)),f=clamp(p-b,0.,1.);ivec2 i=ivec2(b),n=i+ivec2(step(.5,f));vec2 e=texelFetch(mask,n,0).rg;int a=int(e.r*255.+.5),k=a&7;if(e.g>.998)return k;float s=0.;for(int y=0;y<2;y++)for(int x=0;x<2;x++){ivec2 t=i+ivec2(x,y);float w=(x==1?f.x:1.-f.x)*(y==1?f.y:1.-f.y)*texelFetch(mask,t,0).g;s+=(int(texelFetch(mask,t,0).r*255.+.5)&7)==k?w:-w;}return s>=0.?k:(a>>3)&7;}`;
// Everything about the ground in one place. q: metres, d: distance from the eye, k: class of land cover, I: distances to the edge of water, road, path and rail
const GROUND = `
if(hole>0.&&max(abs(vW.x),abs(vW.z))<hole&&(through<.5||texture2D(ink,(vTile*${M}.+.5)/${M + 1}.).r*255.<128.))discard; // through: the water also runs through the middle
vec2 q=vW.xz;float d=distance(vW,cam),built=0.;int grd=0;if(maskHalf>0.&&max(abs(q.x),abs(q.y))<maskHalf){vec2 m=vec2(q.x,-q.y)/(2.*maskHalf)+.5;int a=int(texture2D(mask,m).r*255.+.5);if(d<under){if(a>127)discard;built=1.;}vec2 w=(vec2(ns(q*1.7),ns(q*1.7+31.))-.5)*.06/(2.*maskHalf);grd=shapeAt(m+w);}float near=smoothstep(420.,50.,d),close=smoothstep(70.,12.,d),px=max(length(dFdx(q)),length(dFdy(q)))*.7,aa=max(px,.12);
vec3 P=texture2D(pic,vec2(picBox.x+vTile.x*picBox.z,1.-(picBox.y+vTile.y*picBox.z))).rgb*warm,fn=normalize(vUp);{float l=dot(P,vec3(.3,.55,.15)),o=smoothstep(.22,.8,l);P=mix(P,vec3(l)*vec3(1.,1.,1.02),o*.75)*mix(1.,.62,o);}
vec2 wob=vec2(0.);if(d<1500.)wob=(vec2(ns(q*.09),ns(q*.09+41.))-.5)*16.+(vec2(ns(q*.5+9.),ns(q*.5+73.))-.5)*5.;int k=int(texture2D(cover,(vec2(q.x,-q.y)+wob*smoothstep(1500.,300.,d)+landHalf)/(2.*landHalf)).r*255.+.5);
float n1=.5,n2=.5,n3=.5,n4=.5,lum=dot(P,vec3(.3,.55,.15)),steep,spot;if(d<1400.){n1=ns(q*.045);n2=ns(q*.31);}steep=smoothstep(.80,.62,fn.y+.12*(n2-.5));if(d<700.){n3=ns(q*1.9+5.);n4=ns(q*9.);}spot=n1*.4+n2*.35+n3*.25;
vec3 c=P,own=P;if(k==10||k==95){own=mix(vec3(.07,.08,.035),vec3(.12,.10,.055),n2);segCol=vec3(.1,.42,.16);float f=smoothstep(treeReach*.8,treeReach,d);c=P*.7*vec3(.92,1.,.85);if(f>0.)c=P*mix(.7,.55+.75*ns(q*.13)*ns(q*.05+3.)*1.6,f)*vec3(.92,1.,.85);}
else if(k==30||k==100){own=lum*mix(vec3(.95,1.28,.42),vec3(1.35,1.2,.6),n1*n2*1.6);segCol=k==30?vec3(.62,.82,.3):vec3(.7,.75,.5);}
else if(k==20){own=lum*mix(vec3(.75,1.05,.4),vec3(1.3,1.1,.75),smoothstep(.4,.6,n2*.6+n3*.4));segCol=vec3(.72,.62,.2);}
else if(k==40){own=lum*mix(vec3(1.15,1.2,.5),vec3(1.35,1.1,.7),n1);segCol=vec3(.9,.75,.4);}
else if(k==50){float g=dot(P,vec3(.33));c=mix(P,vec3(g)*vec3(.97,1.,1.02),.62)*.82;
if(hole>0.){float f=smoothstep(14.,5.,px);if(f>0.){float a=floor(ns(q*.0021)*7.)*.9;vec2 b=mat2(cos(a),sin(a),-sin(a),cos(a))*q,r=b/vec2(64.,38.),e=abs(fract(r)-.5),s=b/vec2(11.,16.);float way=smoothstep(.5,.5-max(.09,px*.012),max(e.x,e.y*1.0)),h=hs(floor(s)),t=smoothstep(.5,.66,ns(q*.07+9.)*.6+ns(q*.21)*.4);vec3 roof=h<.5?vec3(.15,.15,.16):h<.8?vec3(.20,.13,.10):vec3(.30,.29,.27);roof*=.75+.5*hs(floor(s)+7.);vec3 z=mix(vec3(.12,.12,.125),roof,way);z=mix(z,vec3(.055,.085,.03)*(.7+.8*n2),t);c=mix(c,z*(.5+1.6*g),f*.72);}}
own=mix(P,vec3(lum)*vec3(1.08,1.,.9),.6);segCol=vec3(.75,.3,.28);}
else if(k==60){own=mix(P,vec3(lum)*vec3(1.1,1.,.88),.4);bump=(n2*1.4+n3*.5+n4*.08);segCol=vec3(.7,.68,.64);}
else if(k==70){own=vec3(.82,.86,.92)*(.93+.1*n2);c=mix(P,own,.55);rgh=.55;segCol=vec3(.93,.96,1.);}
else if(k==90){own=lum*mix(vec3(.7,.95,.4),vec3(1.25,1.15,.6),n2);rgh=mix(.95,.45,smoothstep(.5,.65,n1*.5+n3*.5));segCol=vec3(.3,.7,.7);}
if(grd>1){float wy=floor(texture2D(ways,vec2(q.x,-q.y)/(2.*maskHalf)+.5).r*255.+.5);wy=wy>0.?(wy-1.)/254.*3.14159265:0.;vec2 s=vec2(q.x*cos(wy)-q.y*sin(wy),-q.x*sin(wy)-q.y*cos(wy))/slab;s.x+=.5*mod(floor(s.y),2.);vec2 f=(.5-abs(fract(s)-.5))*slab;float j=min(f.x,f.y);own=mix(vec3(.34,.33,.31),vec3(lum),.2)*(.9+.2*n2)*mix(1.,.65+.35*smoothstep(0.,.02,j),close);if(texOn>.5)own*=grainO(11.,vec2(q.x,-q.y),vec2(hs(floor(s)),hs(floor(s)+9.)),.75);segCol=vec3(.55,.53,.5);}
else if(grd==1){own=mix(.125,clamp(lum,.09,.17),.3)*mix(vec3(.88,1.2,.44),vec3(1.06,1.2,.52),.25+.5*n1);segCol=vec3(.62,.82,.3);}
if(texOn>.5&&grd<2&&(grd==1||k==30)&&d<160.){vec3 x=surfAt(14.,vec2(q.x,-q.y));own*=mix(1.,x.g,smoothstep(160.,60.,d));}
if(k!=70&&k!=50&&grd<2){own=mix(own,vec3(lum)*vec3(1.12,1.02,.92)*(.7+.5*n3),steep);bump=max(bump,steep*(n2*1.6+n3*.7+n4*.1));}
float cliff=steep*smoothstep(5000.,900.,d)*(k==10?.35:1.);if(cliff>.03&&k!=70){vec2 w=vec2(dot(q,normalize(vec2(-fn.z,fn.x)+1e-4)),vW.y);float r=ns(w*vec2(.05,.016))*.5+ns(w*vec2(.21,.05)+7.)*.3+ns(w*vec2(.9,.24)+3.)*.2*smoothstep(1500.,300.,d),ly=ns(vec2(w.x*.004,w.y*.06));own=mix(own,vec3(.24,.235,.22)*(.35+1.1*r)*(.75+.5*ly),cliff);c=mix(c,mix(c,own,.75),cliff);}
if(fwidth(float(k))>0.)bump=0.;
c=mix(c,own,near*(grd==1?.97:grd>0?.85:k==10?.85:.55));c*=mix(1.,grd==1?.95+.1*n3:.72+.56*spot,near)*mix(1.,.8+.4*n4,grd>1?0.:close);pv=vec2(k==50?bareTown:0.,near>.35?(grd==3?3.:1.):0.);
vec4 I=(texture2D(ink,(vTile*${M}.+.5)/${M + 1}.)*255.-128.)/32.*per;
float path=smoothstep(-aa,aa,I.b+(n3-.5)*.5)*smoothstep(1800.,500.,d),rail=smoothstep(-aa,aa,I.a),road=smoothstep(-aa,aa,I.g);if(built>.5){path=0.;road=0.;}wat=smoothstep(-aa,aa,I.r+(n3-.5)*.7*close)*step(-.02,vBrook);
c=mix(c,vec3(.27,.235,.18)*(.8+.4*n3),path*.8);c=mix(c,vec3(.17,.155,.14)*(.7+.6*n4),rail*.9);c=mix(c,vec3(.42,.43,.45),rail*smoothstep(.09,.04,abs(I.a-.88))*smoothstep(160.,50.,d));
c=mix(c,vec3(.2,.19,.17),smoothstep(-1.2-aa,-.2,I.g)*(1.-road)*(1.-built)*.5*near);c=mix(c,vec3(.085,.087,.092)*(.85+.3*n3)*(1.+.12*smoothstep(.35,0.,abs(I.g-.35))),road*.92);if(max(road,max(path,rail))>.5){pv=vec2(1.,2.);segCol=vec3(.5);}
if(prv>.5||seg>.5){if(wat>.5){pv=vec2(0.,1.);segCol=vec3(.2,.45,.95);c=vec3(.25);}wat=0.;}
if(wat>0.){float deep=max(smoothstep(0.,14.,I.r),smoothstep(3.2,3.9,I.r/per)*(1.-.7*max(vBrook,0.))),big=1.-smoothstep(60.,2600.,d);vec3 w=mix(P,vec3(.012,.035,.045),mix(.45,.8,deep))*.75;w=mix(mix(w,vec3(.1,.12,.085),.5)+.01,w,deep);
vec2 s=slope(q*.12+time*vec2(.16,.1),.5)*.10*mix(1.,.15,smoothstep(900.,7000.,d))*(1.-max(vBrook,0.));/* a brook is too narrow for long waves */if(d<2600.)s+=slope(q*.43-time*vec2(.22,.3),.4)*.10*big;if(d<260.)s+=slope(q*1.7+time*vec2(.5,-.4),.3)*.10*smoothstep(260.,20.,d);s*=mix(.35,1.,deep)*(1.-.5*max(vBrook,0.));wN=normalize(vec3(-s.x,1.,-s.y));
vec3 e=normalize(cam-vW);float F=.02+.98*pow(1.-clamp(dot(wN,e),0.,1.),5.);F=min(F,.75);vec3 r=reflect(-e,wN);r.y=abs(r.y)+.02;rfl=skyAt(normalize(r))*F*(1.-night*.3)*mix(1.,litAt(q),.25);
c=mix(c*mix(1.,.55,wat),w*(1.-F),wat*mix(.72,1.,smoothstep(0.,2.5,I.r)));rgh=mix(rgh,.12+.1*smoothstep(200.,3000.,d),wat);float foam=close<=0.?0.:smoothstep(.62,.8,ns(q*1.1+time*.25)*.6+ns(q*3.3-time*.2)*.4)*smoothstep(2.2,.2,I.r)*smoothstep(0.,.3,I.r)*close;c=mix(c,vec3(.6),foam*.45);bump*=1.-wat;}
diffuseColor.rgb=c;`;
const AFTER = {
  '#include <roughnessmap_fragment>': '#include <roughnessmap_fragment>\nroughnessFactor=rgh;',
  '#include <normal_fragment_maps>': `#include <normal_fragment_maps>\n{float a=close+.4*near;if(bump>0.&&a>.01){vec3 X=dFdx(-vViewPosition),Y=dFdy(-vViewPosition);vec3 R1=cross(Y,normal),R2=cross(normal,X);float D=dot(X,R1);normal=normalize(abs(D)*normal-a*.5*sign(D)*(dFdx(bump)*R1+dFdy(bump)*R2));}normal=normalize(mix(normal,(viewMatrix*vec4(wN,0.)).xyz,wat));}`,
  // The last land before the edge dissolves into the sky, so that the data does not end in a line
  '#include <opaque_fragment>': '#include <opaque_fragment>\nif(rim>0.){float o=smoothstep(.74,.985,length(vW.xz)/landHalf);if(o>0.)gl_FragColor.rgb=mix(gl_FragColor.rgb,skyAt(normalize(vec3(vW.x-cam.x,max(.015*distance(vW,cam),vW.y-cam.y),vW.z-cam.z))),o);}',
  '#include <emissivemap_fragment>': '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=rfl*wat;',
};
const PIXEL = (() => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; })();

// Every tile has the same triangles: a grid, and a skirt that hangs down to hide gaps beside coarser neighbours
const indexOf = q => { const ix = [], base = W * W; for (let j = 0; j < T; j += q) for (let i = 0; i < T; i += q) { const o = j * W + i; ix.push(o, o + q, o + q * W + q, o, o + q * W + q, o + q * W); } for (let i = 0; i + q < EDGE.length; i += q) ix.push(EDGE[i], base + i, base + i + q, EDGE[i], base + i + q, EDGE[i + q]); return new THREE.BufferAttribute(new Uint16Array(ix), 1); };
const INDEX = [1, 2, 4].map(indexOf); // with all points, every second and every fourth: flat land looks the same with far fewer triangles
const UV = (() => { const a = new Float32Array((W * W + EDGE.length) * 2), put = (k, o) => { a[k * 2] = o % W / T; a[k * 2 + 1] = (o / W | 0) / T; }; for (let o = 0; o < W * W; o++) put(o, o); EDGE.forEach((o, i) => put(W * W + i, o)); return new THREE.BufferAttribute(a, 2); })();
const KEEP = 2; // tiles of the first levels are never let go: something must always be there to look at

// land: from data/land.js. stream, pool: see stream/index.js. far: this is the coarse land around a place. around: that land, whose mountains can also stand before the sun
// Which tiles are drawn follows from the error on the screen: a tile is split while the mistakes in its shape or the pixels of its picture would look larger than `error` pixels.
export function addLand(stage, land, { layer = 'terrain', far = false, through = false, around = null, mask = null, stream, pool } = {}) {
  const { n, level, picLevel, HALF, C, N, G, tiles, hole } = land, { gl } = stage, root = new THREE.Group(), plain = new THREE.Group(), nodes = new Map(); stage.layers[layer].add(root); stage.raw.add(plain); root.streamed = plain.streamed = true;
  const cover = new THREE.DataTexture(land.coverage, n, n, THREE.RedFormat); cover.magFilter = cover.minFilter = THREE.NearestFilter; cover.unpackAlignment = 1; cover.needsUpdate = true;
  let marks = PIXEL; if (mask) { marks = new THREE.DataTexture(mask.tex, mask.shapes.n, mask.shapes.n, THREE.RGFormat); marks.unpackAlignment = 1; marks.needsUpdate = true; } let lanes = PIXEL; if (mask?.way) { lanes = new THREE.DataTexture(mask.way.of, mask.way.n, mask.way.n, THREE.RedFormat); lanes.unpackAlignment = 1; lanes.needsUpdate = true; } // which way paving is laid
  const shared = { through: { value: through ? 1 : 0 }, mask: { value: marks }, shapeN: { value: mask?.shapes?.n || 2 }, ways: { value: lanes }, slab: { value: mask?.us ? new THREE.Vector2(1.5, 1.5) : new THREE.Vector2(.9, .6) }, maskHalf: { value: mask ? HALF : 0 }, under: { value: 0 }, cover: { value: cover }, landHalf: { value: HALF }, hole: { value: hole ? hole - 4 : 0 }, rim: { value: far || !around && HALF > 2000 ? 1 : 0 }, warm: { value: land.picture === 'satellite' ? new THREE.Vector3(2, 1.8, 1.5) : new THREE.Vector3(1.25, 1.2, 1.12) }, bareTown: { value: land.heights.startsWith('copernicus') ? ESTIMATED : MEASURED }, treeReach: { value: 1200 } };
  let error = 1.5, coarse = 1, busy = 0, total = 0, bytes = n * n, changed = true, unseen = 0, hits = 0, misses = 0; const queue = [], box = new THREE.Box3(), shapeBytes = (W * W + EDGE.length) * 16;

  const nodeOf = (l, x, y) => { const key = `${l}-${x}-${y}`; let v = nodes.get(key); if (!v && tiles[key] !== undefined) { nodes.set(key, v = { key, l, x, y, state: 'new', size: 2 * HALF / 2 ** l, used: 0, bytes: 0, kids: 0 }); v.cx = (x + .5) * v.size - HALF; v.cy = (y + .5) * v.size - HALF; v.up = l ? nodeOf(l - 1, x >> 1, y >> 1) : null; const s = 2 ** (level - l) * T; v.lo = v.hi = G[Math.min(N - 1, (y + .5) * s | 0) * N + Math.min(N - 1, (x + .5) * s | 0)]; } return v; };
  const skin = (pic, part, ink, per) => tag(new THREE.MeshStandardMaterial({ side: THREE.FrontSide }), 'segCol', [MEASURED, MEASURED], { key: 'land', vertexHead: 'attribute vec4 more;varying vec2 vTile;varying vec3 vUp;varying float vBrook;', vertex: 'vTile=uv;vUp=normal;vBrook=more.w;', fragmentHead: HEAD, fragment: GROUND, replace: AFTER, uniforms: { ...shared, pic: { value: pic }, picBox: { value: part }, ink: { value: ink }, per: { value: per } } });
  // A tile counts as a part of the one above it as soon as it is asked for, so that the one above stays: the part may use its picture
  async function load(v) {
    v.state = 'busy'; busy++; if (v.up) v.up.kids++; const has = tiles[v.key];
    try { const r = await pool.run({ do: 'tile', path: land.path, l: v.l, x: v.x, y: v.y, has, small: compresses(gl) }); stream.later(() => { if (v.state === 'busy') make(v, r, has); }, v.l < KEEP); } catch (e) { v.state = 'failed'; if (v.up) v.up.kids--; L.onError(e); } busy--; pump();
  }
  // On the page itself: mesh, material and the two pictures go to the graphics chip. A tile at a time, see stream.step()
  function make(v, { P, Q, lo, hi, err, thin, ink, pic }, has) {
    v.lo = lo; v.thin = thin; v.hi = hi; v.ink = PIXEL; if (ink) { v.ink = new THREE.DataTexture(ink, M + 1, M + 1); v.ink.magFilter = v.ink.minFilter = THREE.LinearFilter; v.ink.needsUpdate = true; hand(gl, v.ink); } if (pic) { v.pic = textureOf(pic); hand(gl, v.pic); } v.bytes = shapeBytes + (ink ? ink.length : 0) + (v.pic?.bytes || 0);
    // how wrong the tile is, in metres: the worst of its shape, the pixels of its picture where finer ones exist, and those of its roads and shores
    v.err = v.l === level ? 0 : Math.max(err * 1.2, v.l < picLevel ? v.size / 512 : 0, has & 1 ? v.size / M * .5 : 0);
    let from = v; while (!from.pic) from = from.up; const k = 2 ** (v.l - from.l), part = new THREE.Vector3((v.x - from.x * k) / k, (v.y - from.y * k) / k, 1 / k), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 4, true)); g.setAttribute('more', g.attributes.normal); g.setAttribute('uv', UV); g.setIndex(INDEX[0]);
    v.box = g.boundingBox = new THREE.Box3(new THREE.Vector3(v.cx - v.size / 2, lo, -v.cy - v.size / 2), new THREE.Vector3(v.cx + v.size / 2, hi, v.size / 2 - v.cy)); g.boundingSphere = v.box.getBoundingSphere(new THREE.Sphere());
    v.mesh = new THREE.Mesh(g, skin(from.pic, part, v.ink, v.size / M)); v.mesh.receiveShadow = true; v.mesh.visible = false; root.add(v.mesh);
    v.plain = new THREE.Mesh(g, tag(new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(land.dim ?? 1) }), '.5,.5,.5', [MEASURED, MEASURED], { key: 'land-plain', vertexHead: 'varying vec2 vTile;', vertex: 'vTile=uv;', fragmentHead: 'uniform sampler2D pic;uniform vec3 picBox,warm;varying vec2 vTile;', fragment: 'diffuseColor.rgb*=texture2D(pic,vec2(picBox.x+vTile.x*picBox.z,1.-(picBox.y+vTile.y*picBox.z))).rgb*warm;', uniforms: { warm: shared.warm, pic: { value: from.pic }, picBox: { value: part } } })); v.plain.visible = false; plain.add(v.plain);
    for (const o of [v.mesh, v.plain]) o.matrixAutoUpdate = false; v.state = 'ready'; total++; bytes += v.bytes; misses++; changed = true; L.onLoad();
  }
  const pump = () => { while (busy < pool.count * 2 && queue.length) { const v = queue.shift(); if (v.state === 'new') load(v); } };
  // all tiles share these two, so they must not go together with one tile
  const drop = v => { const g = v.mesh.geometry; g.index = null; g.deleteAttribute('uv'); g.dispose(); v.mesh.material.dispose(); v.plain.material.dispose(); root.remove(v.mesh); plain.remove(v.plain); if (v.ink !== PIXEL) v.ink.dispose(); v.pic?.dispose(); if (v.up) v.up.kids--; nodes.delete(v.key); total--; bytes -= v.bytes;
    for (let q = 0; q < 4; q++) { const key = `${v.l + 1}-${v.x * 2 + (q & 1)}-${v.y * 2 + (q >> 1)}`, part = nodes.get(key); if (part) { part.state = 'gone'; nodes.delete(key); } } }; // parts that were only wished for

  // May a tile go without every second point (k = 0), or with every fourth only (k = 1)? Only when nobody could see it: the shape strays less than is allowed, and the light stays the same or the triangles are tiny anyway. dot: pixels per metre
  const thinner = (v, k, dot, limit) => v.thin[k][0] * dot < limit && (v.thin[k][1] < 4 || v.size / T * (2 << k) * dot < 7);
  let turn = 0; const last = new THREE.Vector3(1e9, 0, 0), inView = new THREE.Frustum(), see = new THREE.Matrix4();
  const L = {
    name: far ? 'Land far around' : 'Land', onLoad() {}, onError() {}, cover, reach: HALF, root, shared, textures: mask ? [cover, marks] : [cover], setPlain(v) { land.dim = v; for (const q of nodes.values()) q.plain?.material.color.setScalar(v); },
    get turn() { return turn; }, get count() { return total; }, get loading() { return busy + queue.length; }, get queue() { return busy + queue.length; }, get used() { return bytes; }, get memory() { return bytes; }, get unseen() { return unseen; }, get reused() { return hits; }, get made() { return misses; },
    // pixels of error that are allowed on the screen
    get error() { return error; }, set error(v) { error = v; last.set(1e9, 0, 0); },
    // Chooses the tiles for a camera. A tile is replaced by its four parts only when all of them are there. hidden: says whether land in between hides a box, see scene/horizon.js
    update(cam, pixels, { force, hidden } = {}) {
      const eye = cam.position, up = Math.max(0, eye.y - land.ground(eye.x, -eye.z)); if (!changed && !force && last.distanceTo(eye) < 4 + up * .02) return; last.copy(eye); changed = false; turn++; queue.length = 0; unseen = 0;
      const want = [], per = pixels / (2 * Math.tan(cam.fov * Math.PI / 360)), limit = error * stream.pressure * coarse; inView.setFromProjectionMatrix(see.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const shown = [];
      const visit = v => {
        v.used = turn; const half = v.size / 2; box.min.set(v.cx - half, v.lo, -v.cy - half); box.max.set(v.cx + half, v.hi, half - v.cy); const away = Math.max(1, box.distanceToPoint(eye)), seen = inView.intersectsBox(box); if (v.state !== 'ready') { want.push([(seen ? 0 : 1e6) + away / v.size + v.l * .001, v]); return false; }
        // when memory is short, what lies behind the viewer is kept coarser
        if (v.l < level && v.err * per / away > limit * (seen || stream.pressure === 1 ? 1 : 2)) { const kids = []; for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) { const k = nodeOf(v.l + 1, v.x * 2 + a, v.y * 2 + b); if (k) kids.push(k); } const from = shown.length; if (kids.map(visit).every(Boolean)) return true; shown.length = from; }
        shown.push(v); return true;
      };
      visit(nodeOf(0, 0, 0)); for (const v of root.children) v.visible = false; for (const v of plain.children) v.visible = false;
      // the ground is drawn after everything that stands on it, and from near to far: its shader is the dearest, and this way it runs only for what is really seen
      for (const v of shown) { const away = Math.max(1, v.box.distanceToPoint(eye)), dot = per / away; v.mesh.renderOrder = v.plain.renderOrder = (far ? 2e4 : 1) + away * .1; v.mesh.geometry.index = INDEX[thinner(v, 1, dot, limit) ? 2 : thinner(v, 0, dot, limit) ? 1 : 0]; if (v.shown !== turn - 1) hits++; v.shown = turn; v.plain.visible = true; const off = hidden && v.l > 1 && hidden(v.cx, v.cy, v.size / 2, v.hi); if (off) unseen++; else v.mesh.visible = true; }
      want.sort((a, b) => a[0] - b[0]); for (const [, v] of want) if (v.state === 'new') queue.push(v); pump();
    },
    // Lets go of the tiles that were not needed for longest. A tile goes only after its parts, which may use its picture.
    trim(over) { const from = over; while (over > 0) { const old = [...nodes.values()].filter(v => v.state === 'ready' && v.used < turn && !v.kids && v.l >= KEEP).sort((a, b) => a.used - b.used); if (!old.length) break; for (const v of old) { if (over <= 0) break; over -= v.bytes; drop(v); } } return from - over; },
    sample: new THREE.Mesh(new THREE.BufferGeometry().setAttribute('normal', new THREE.BufferAttribute(new Int8Array(4), 4, true)), skin(PIXEL, new THREE.Vector3(0, 0, 1), PIXEL, 1)), // never shown: lets the graphics driver prepare the shader before the first tile is there
    // Asks for the coarsest tiles at once, long before the first picture: they arrive while the rest of the place is put together
    early() { for (let l = 0; l <= Math.min(level, 2); l++) for (let y = 0; y < 2 ** l; y++) for (let x = 0; x < 2 ** l; x++) { const v = nodeOf(l, x, y); if (v?.state === 'new' && tiles[v.key] & 2) queue.push(v); } pump(); }, // only tiles with a picture of their own: the others use the one above, which must be there first
    // Waits for the first picture: coarse tiles everywhere in view. The fine ones follow while the place is already shown.
    async ready(cam, pixels, time = 12000) { const t = performance.now(); coarse = 4; do { L.update(cam, pixels, { force: true }); await new Promise(r => setTimeout(r, 15)); stream.step(0, 20); } while ((busy || queue.length || !total || stream.queue) && performance.now() - t < time); coarse = 1; L.update(cam, pixels, { force: true }); },
  };
  stream.parts.push(L);

  // ---------- which land lies in the shadow of other land, worked out in the background whenever the sun has moved
  {
    const K = Math.min(512, n), bytes = new Uint8Array(K * K).fill(255), map = new THREE.DataTexture(bytes, K, K, THREE.RedFormat); map.magFilter = map.minFilter = THREE.LinearFilter; map.unpackAlignment = 1; map.needsUpdate = true; if (far) { U.shadeFar.value = map; U.shadeFarHalf.value = HALF; } else { U.shade.value = map; U.shadeHalf.value = HALF; } L.textures.push(map);
    let running = false, next = null; L.sunlight = async (dir, done) => { next = [{ x: dir.x, y: dir.y, z: dir.z }, done]; if (running) return; running = true; while (next) { const [d, f] = next; next = null; try { bytes.set(await pool.run({ do: 'sun', path: land.path, around: around?.path, dir: d })); map.needsUpdate = true; f?.(); } catch (e) { L.onError(e); } } running = false; };
  }
  return L;
}
export { INVENTED };

// Bridges: a flat deck from bank to bank. The map says where they run; height, thickness and railings are made up.
export function addBridges(stage, decks) {
  if (!decks?.length) return; const P = [], T = [], STONE = [.3, .285, .25], ROAD = [.062, .064, .07], PATH = [.2, .195, .18], tri = (a, b, c, t) => { for (const q of [a, b, c]) { P.push(q[0], q[2], -q[1]); T.push(...t); } }, quad = (a, b, c, d, t = STONE) => { tri(a, b, c, t); tri(a, c, d, t); };
  for (const b of decks) { const w = b.w / 2, at = b.p.map((p, i) => { const a = b.p[Math.max(0, i - 1)], c = b.p[Math.min(b.p.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = -(c[1] - a[1]) / l, ny = (c[0] - a[0]) / l; return (o, h = 0) => [p[0] + nx * o, p[1] + ny * o, b.z[i] - .12 + h]; }), foot = b.w < 3.4; // a footbridge has no carriageway
    for (let i = 1; i < at.length; i++) { const A = at[i - 1], B = at[i]; quad(A(-w), B(-w), B(w), A(w), foot ? PATH : ROAD);
      for (const k of [0, 1]) { const s = k ? -1 : 1, free = !b.side || (b.side[i - 1][k] && b.side[i][k]), o = s * w, e = s * (w + 1.6); if (!free) { quad(A(o, -1), B(o, -1), B(s * (w + 3), -1), A(s * (w + 3), -1)); quad(A(o, -.02), B(o, -.02), B(s * (w + 3), -.02), A(s * (w + 3), -.02), ROAD); continue; } // the gap to the neighbour is closed
        quad(A(o), B(o), B(o, .13), A(o, .13)); quad(A(o, .13), B(o, .13), B(e, .13), A(e, .13), PATH); quad(A(e, -1), B(e, -1), B(e, 1.1), A(e, 1.1)); const n = s * (w + 1.35); quad(A(n, .13), B(n, .13), B(n, 1.1), A(n, 1.1)); quad(A(n, 1.1), B(n, 1.1), B(e, 1.1), A(e, 1.1)); }
      quad(A(-w - 1.6, -1), B(-w - 1.6, -1), B(w + 1.6, -1), A(w + 1.6, -1)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(T, 3)); g.computeVertexNormals(); const o = new THREE.Mesh(g, tag(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }), '.6,.6,.6', [INVENTED, INVENTED])); o.castShadow = o.receiveShadow = true; stage.layers.terrain.add(o);
}
