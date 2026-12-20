// Turns each recognised house (outline + fitted roof) into a detailed building, and collects the pieces all buildings are made of. The same rules hold everywhere (plainHouses.js, facade.js).
import * as THREE from '../../three.module.js';
import { MEASURED, ESTIMATED, INVENTED } from '../data/provenance.js';
import { clip, lookOf, roofAt, roofParts, seedOf, styleOf, topOf, wallTop } from './styles.js';
import { plainHouse } from './plainHouses.js';
import { enough } from './photoFronts.js';
import { Pieces } from './pieces.js';
// What a wall looks like from close by. It follows the material of each building, not the region
export const SKIN={plain:0,brick:1,stone:2,boards:3};let skin=0;export const setSkin=k=>{skin=typeof k==='number'?k:SKIN[k]||0;},skinNow=()=>Object.keys(SKIN)[skin];
let made=[INVENTED,INVENTED]; // where the part being built comes from: [shape, colour]
const as=(shape,colour,build)=>{const old=made;made=[shape,colour];build();made=old;};
export const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const hex=h=>{const c=new THREE.Color(h);return[c.r,c.g,c.b];},WALLS=['#e9e2d0','#f1efe8','#c9d6dc','#b9c7b0','#b7bcc0','#ead9a6','#d9c7a8','#cf9f86','#a9a08f','#9fb3c4','#e3d3c3','#8e9aa0','#d5dccf'].map(hex),ACC=['#7d2f2b','#2f4560','#3f5a3e','#b98b3e','#5b3a4e','#6b7f8f'].map(hex),WHITE=hex('#f4f1e8'),STONE=hex('#b3aca0'),DARK=hex('#39404a'),DOORS=['#5c2f22','#2d3e4d','#33483a','#4a3426','#7a2d28'].map(hex);
export class Bucket{constructor(){this.q=[];this.p=[];this.n=[];this.c=[];this.v=[];this.boxes=new Pieces;this.panes=new Pieces;this.niches=new Pieces;this.tubes=new Pieces;this.troughs=new Pieces;}
 // one flat piece on a wall, and the inside of a hole in it. s: what is behind a pane of glass, or which dirt (render/rooms.js). Each pane has a number of its own, the same for its glass and its light
 pane(f,u0,u1,v0,v1,w,k,s=0){if(u1>u0&&v1>v0){const o=f.at(0,0,0),r=Math.abs(Math.sin(u0*12.9898+v0*78.233+o[0]*3.77+o[1]*1.13)*43758.5453)%1;this.panes.put(f,u0,u1,v0,v1,w,w+.01,k,made,s,1+Math.floor(r*254));}}
 tube(f,u0,u1,v0,v1,w0,w1,k){if(v1>v0)this.tubes.put(f,u0,u1,v0,v1,w0,w1,k,made);}
 trough(f,u0,u1,v0,v1,w0,w1,k){if(u1>u0)this.troughs.put(f,u0,u1,v0,v1,w0,w1,k,made);}
 niche(f,u0,u1,v0,v1,w0,w1,k){this.niches.put(f,u0,u1,v0,v1,w0,w1,k,made,skin);}
 // the pieces of this list by kind, as plain arrays
 pieces(hand){const o={box:this.boxes.data(hand),pane:this.panes.data(hand),niche:this.niches.data(hand),tube:this.tubes.data(hand),trough:this.troughs.data(hand)};for(const k in o)if(!o[k])delete o[k];return o;}
 tri(a,b,c,k){const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];let x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;const l=Math.hypot(x,y,z);if(l<1e-7)return;x/=l;y/=l;z/=l;for(const q of[a,b,c]){this.p.push(q[0],q[2],-q[1]);this.n.push(x,z,-y);this.c.push(k[0],k[1],k[2]);this.v.push(made[0],made[1],skin);}}
 // a wall whose windows the shader draws. q: for each corner [windows along, floors up], kind: see plainHouses.js
 face(v,q,kind,k,from){const old=made;if(from)made=from;for(let i=2;i<v.length;i++){const n=this.p.length;this.tri(v[0],v[i-1],v[i],k);if(this.p.length>n)for(const e of[0,i-1,i])this.q.push(q[e][0],q[e][1],kind);}made=old;}
 quad(a,b,c,d,k){this.tri(a,b,c,k);this.tri(a,c,d,k);}
 geo(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));const n=this.p.length/3,N=new Int8Array(n*4),C=new Uint16Array(n*4),V=new Uint8Array(n*4);for(let i=0;i<n;i++){for(let e=0;e<3;e++){N[i*4+e]=Math.round(this.n[i*3+e]*127);C[i*4+e]=Math.max(0,Math.min(1,this.c[i*3+e]))*65535;}C[i*4+3]=65535;V[i*4]=this.v[i*3];V[i*4+1]=this.v[i*3+1];V[i*4+2]=this.v[i*3+2];}
  g.setAttribute('normal',new THREE.BufferAttribute(N,4,true));g.setAttribute('color',new THREE.BufferAttribute(C,4,true));g.setAttribute('prov',new THREE.BufferAttribute(V,4));if(this.q.length)g.setAttribute('bay',new THREE.Float32BufferAttribute(this.q,3));return g;}}
// what a walker bumps into or climbs, besides the house itself (data/solids.js): a box on a wall, or any outline
const stand=(h,p,top,base)=>{(h.solids||=[]).push({p:p.map(a=>[a[0],a[1]]),top,base});};
export const standBox=(h,f,z,u0,u1,w0,w1,top)=>stand(h,[f.at(u0,0,w0),f.at(u1,0,w0),f.at(u1,0,w1),f.at(u0,0,w1)],z+top);
const frame=(p,q,z)=>{const dx=q[0]-p[0],dy=q[1]-p[1],L=Math.hypot(dx,dy),ux=dx/L,uy=dy/L;return{L,at:(u,v,w=0)=>[p[0]+ux*u+uy*w,p[1]+uy*u-ux*w,z+v]};};
let sink=null;export const collect=fn=>{const old=sink;sink=fn;return old;}; // while a front is fitted together its boxes go to fit.js first
const box=(B,f,u0,u1,v0,v1,w0,w1,k,s=0)=>{if(u1-u0<.004||v1-v0<.002||sink&&sink(B,f,u0,u1,v0,v1,w0,w1,k,s,made))return;B.boxes.put(f,u0,u1,v0,v1,w0,w1,k,made,s);}; // s: 0 paint, otherwise its surface, see TRIM in buildings.js
export{box,frame};
export function buildHouses(D,groundAt,roadAt,roadType,about){
 const look=about?lookOf(about):'plain';
 const K={wall:new Bucket,roof:new Bucket,plain:new Bucket,trim:new Bucket,trim2:new Bucket,glass:new Bucket,lit:new Bucket,face:new Bucket};
 const blocks=new Map();for(const h of D.houses){K.near=(x,y)=>{const bx=Math.floor(x/45),by=Math.floor(y/45),bk=bx+','+by;if(!blocks.has(bk))blocks.set(bk,{x:bx*45+22,y:by*45+22,b:new Bucket,s:new Bucket});K.trim2=blocks.get(bk).b;K.stain=blocks.get(bk).s;};K.near(...h.p[0]);const R=rng(h.id),roof=h.roof,gable=roof.k==='gable',ridge=p=>gable?p[0]*roof.nx+p[1]*roof.ny-roof.v0:1;
  const rz=p=>gable?Math.max(h.g+2.4,roof.r-roof.s*Math.abs(ridge(p))):roof.z;const seen=h.front||{},paint=h.colour||seen.colour,known=!!paint,wallC=known?hex(paint):WALLS[R()*WALLS.length|0],acc=ACC[R()*ACC.length|0],trim=R()<.85||known?WHITE:acc,door=DOORS[R()*DOORS.length|0];
  const lift=(h.row&&h.roof.k==='flat'&&h.row.lead.rc||h.rc||[104,100,96]).map(v=>Math.max(.04,Math.max(0,Math.min(.9,(v/255-.27)/.6))**1.5)),roofC=h.roofColour?hex(h.roofColour):gable?lift.map((v,i)=>Math.min(v,.2)*[1.05,1,.97][i]):(m=>lift.map((v,i)=>lift[0]>lift[2]*2?v:(m*.85+v*.15)*Math.min(1,.3/m)*[1.02,1,.97][i]))((lift[0]+lift[1]+lift[2])/3);/* felt, asphalt and gravel are grey, and one block has one roof; only clear red tiles keep their colour */
  const area=Math.abs(h.p.reduce((s,p,i)=>{const q=h.p[(i+1)%h.p.length];return s+p[0]*q[1]-q[0]*p[1];},0)/2),style=styleOf(h,look,rng(seedOf(h)^77),topOf(h)-h.g,area);
  h.signs=undefined;setSkin(0);plainHouse({K,h,style,R,roofC,area,groundAt,roadAt,as,around:D.around});
 }
 delete K.trim2;delete K.stain;delete K.near;return{...Object.fromEntries(Object.entries(K).map(([k,b])=>[k,b.geo()])),pieces:Object.fromEntries(Object.entries(K).map(([k,b])=>[k,b.pieces()])),blocks:[...blocks.values()].map(o=>({x:o.x,y:o.y,geo:o.b.geo(),pieces:o.b.pieces(),stain:o.s.pieces()}))};}
