// Step 1: download open data for one square of the real world: laser scan (USGS), aerial photo (USGS/NAIP), map outlines (OpenStreetMap).
import fs from 'node:fs'; import {createRequire} from 'node:module';
const {createLazPerf}=createRequire(import.meta.url)('laz-perf');
const LAT=37.7764,LON=-122.4334,HALF=210,SCAN='CA_SanFrancisco_1_B23';
const k=Math.cos(LAT*Math.PI/180),cx=LON*20037508.34/180,cy=Math.log(Math.tan((90+LAT)*Math.PI/360))*6378137,h=HALF/k,box=[cx-h,cy-h,cx+h,cy+h];
const base=`https://s3-us-west-2.amazonaws.com/usgs-lidar-public/${SCAN}/`,J=async u=>{const r=await fetch(u);if(!r.ok)throw new Error(r.status+' '+u);return r.json();};
const ept=await J(base+'ept.json'),B=ept.bounds,size=B[3]-B[0];console.log('scan projection',ept.srs.horizontal,'| format',ept.dataType,'| total points',ept.points);
const hit=key=>{const[d,x,y]=key.split('-').map(Number),s=size/2**d,a=B[0]+x*s,b=B[1]+y*s;return a<box[2]&&a+s>box[0]&&b<box[3]&&b+s>box[1];};
const tiles=[];async function walk(root){const H=await J(base+`ept-hierarchy/${root}.json`),sub=[];for(const[key,n]of Object.entries(H)){if(!hit(key))continue;if(n===-1){if(key!==root)sub.push(key);}else if(n>0)tiles.push([key,n]);}await Promise.all(sub.map(walk));}
await walk('0-0-0-0');const uniq=[...new Map(tiles)];console.log('scan tiles to read',uniq.length,'holding',uniq.reduce((s,t)=>s+t[1],0),'points');
const LP=await createLazPerf(),out=[];let mb=0,next=0;
await Promise.all(Array.from({length:12},async()=>{while(next<uniq.length){const[key]=uniq[next++];let f;for(let t=0;t<4&&!f;t++)try{const r=await fetch(base+`ept-data/${key}.laz`);if(r.ok)f=new Uint8Array(await r.arrayBuffer());}catch{}
  if(!f){console.log('missed tile',key);continue;}mb+=f.length/1e6;const v=new DataView(f.buffer),S=[0,1,2].map(i=>v.getFloat64(131+8*i,true)),O=[0,1,2].map(i=>v.getFloat64(155+8*i,true));
  const p=LP._malloc(f.length);LP.HEAPU8.set(f,p);const z=new LP.LASZip();z.open(p,f.length);const n=z.getCount(),fmt=z.getPointFormat()&63,q=LP._malloc(z.getPointLength());
  for(let i=0;i<n;i++){z.getPoint(q);const d=new DataView(LP.HEAPU8.buffer,q,30),X=d.getInt32(0,true)*S[0]+O[0],Y=d.getInt32(4,true)*S[1]+O[1];if(X<box[0]||X>box[2]||Y<box[1]||Y>box[3])continue;
    const b=d.getUint8(14);out.push((X-cx)*k,(Y-cy)*k,d.getInt32(8,true)*S[2]+O[2],fmt>=6?d.getUint8(16):d.getUint8(15)&31,fmt>=6?b&15:b&7,fmt>=6?b>>4:(b>>3)&7);}
  z.delete();LP._free(p);LP._free(q);}}));
const a=new Float32Array(out);fs.writeFileSync('data/points.bin',Buffer.from(a.buffer));const c={};let lo=1e9,hi=-1e9;for(let i=0;i<a.length;i+=6){c[a[i+3]]=(c[a[i+3]]||0)+1;lo=Math.min(lo,a[i+2]);hi=Math.max(hi,a[i+2]);}
console.log(`kept ${(a.length/6/1e6).toFixed(2)}M points (${(a.length/6/(4*HALF*HALF)).toFixed(0)} per square metre), read ${mb.toFixed(0)} MB, heights ${lo.toFixed(1)} to ${hi.toFixed(1)}`);console.log('labels in the scan (1 unlabelled, 2 ground, 3-5 plants, 6 building):',c);
for(const[n,u]of[['aerial.jpg',`https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage?bbox=${box}&bboxSR=3857&imageSR=3857&size=1400,1400&format=jpg&f=image`]]){for(let t=0;t<4;t++){const r=await fetch(u);console.log(n,r.status);if(r.ok){fs.writeFileSync('data/'+n,Buffer.from(await r.arrayBuffer()));break;}}}
const dl=HALF/110540,dn=HALF/(111320*k),bb=[LAT-dl,LON-dn,LAT+dl,LON+dn].map(x=>x.toFixed(6));
const q=`[out:json][timeout:90];(way["building"](${bb});way["building:part"](${bb});way["highway"](${bb});way["leisure"](${bb});node["natural"="tree"](${bb});relation["building"](${bb}););out body geom;`;
const r=await fetch('https://overpass-api.de/api/interpreter',{method:'POST',body:'data='+encodeURIComponent(q),headers:{'Content-Type':'application/x-www-form-urlencoded','User-Agent':'place-prototype/0.1'}});const m=await r.json();fs.writeFileSync('data/osm.json',JSON.stringify(m));
const cnt={};for(const e of m.elements){const t=e.tags||{},n=t.building?'building':t.highway?'street/path':t.leisure?'leisure':t.natural?'tree':'other';cnt[n]=(cnt[n]||0)+1;}console.log('map',r.status,cnt);
fs.writeFileSync('data/meta.json',JSON.stringify({LAT,LON,HALF,k}));
