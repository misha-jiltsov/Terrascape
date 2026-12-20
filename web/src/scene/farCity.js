// The wider city, 5 km across, and the mapped downtown towers.
import * as THREE from '../../three.module.js';
import { MEASURED, ESTIMATED, INVENTED } from '../data/provenance.js';
import { clamp } from '../core/util.js';
import { tag, texture, grid, addGrid, VERTEX } from '../render/materials.js';
import { buildCity, CITY_VERTEX_HEAD, CITY_VERTEX, CITY_FRAGMENT_HEAD, CITY_FRAGMENT } from './cityShapes.js';

export function addFarCity(stage, { FM, FZ, sky, farPhoto, mapped, SEA: level, HALF, about }) {
  const SEA = level - (FM.base || 0); // far heights count from their own base, so that they fit 16 bits high in the mountains too
  const near = (x, y, m) => Math.abs(x) < HALF - m && Math.abs(y) < HALF - m;
  const FW = FM.n / 2, farShape = grid(FW, (o, x, y) => { const i = o % FW * 2, j = (o / FW | 0) * 2, a = j * FM.n + i; return Math.max(FZ[a], FZ[a + 1], FZ[a + FM.n], FZ[a + FM.n + 1]) / 10 - SEA - (near(x, y, -6) ? 5 : 0); }, FM.x0, FM.y0, FM.c * 2, (x, y) => !near(x, y, 16)), farTexture = texture(farPhoto);
  // improved far city: smooth ground, plus a simple block for every built-up 10 m square
  const tall = new Float32Array(FW * FW), floor = new Float32Array(FW * FW), known = new Uint8Array(FW * FW);
  for (let j = 0; j < FW; j++) for (let i = 0; i < FW; i++) { const a = j * 2 * FM.n + i * 2; tall[j * FW + i] = (FZ[a] + FZ[a + 1] + FZ[a + FM.n] + FZ[a + FM.n + 1]) / 40 - SEA; }
  // The ground under the houses: the lowest height within three cells, then the mean within four. Both can be done along rows first and along columns after.
  {
    const along = (a, r, s, t, f) => { const out = new Float64Array(FW * FW), line = new Float64Array(FW + 2 * r); for (let j = 0; j < FW; j++) { for (let i = 0; i < line.length; i++) line[i] = a[j * t + Math.min(FW - 1, Math.max(0, i - r)) * s]; f(line, out, j * t, s, 2 * r + 1); } return out; };
    const least = (v, out, o, s, n) => { for (let i = 0; i < FW; i++) { let m = v[i]; for (let k = 1; k < n; k++) if (v[i + k] < m) m = v[i + k]; out[o + i * s] = m; } }, sum = (v, out, o, s, n) => { for (let i = 0; i < FW; i++) { let m = 0; for (let k = 0; k < n; k++) m += v[i + k]; out[o + i * s] = m; } };
    const low = along(along(tall, 3, 1, FW, least), 3, FW, 1, least), mean = along(along(low, 4, 1, FW, sum), 4, FW, 1, sum); for (let o = 0; o < FW * FW; o++) floor[o] = mean[o] / 81;
  }
  for (const b of sky) { const xs = b.p.map(p => p[0]), ys = b.p.map(p => p[1]), q = FM.c * 2; for (let j = Math.max(0, (Math.min(...ys) - 14 - FM.y0) / q | 0); j <= Math.min(FW - 1, (Math.max(...ys) + 14 - FM.y0) / q | 0); j++) for (let i = Math.max(0, (Math.min(...xs) - 14 - FM.x0) / q | 0); i <= Math.min(FW - 1, (Math.max(...xs) + 14 - FM.x0) / q | 0); i++) known[j * FW + i] = 1; }
  const small = document.createElement('canvas'); small.width = small.height = FW; const sc = small.getContext('2d', { willReadFrequently: true }); sc.drawImage(farPhoto, 0, 0, FW, FW); const rgb = sc.getImageData(0, 0, FW, FW).data;
  // Blocks stand only where the map has a building. Without that list (Alamo Square) only the photo's green keeps trees from becoming houses.
  const unmapped = o => { if (!mapped) return false; const a = (o / FW | 0) * 2 * FM.n + o % FW * 2; for (const b of [a, a + 1, a + FM.n, a + FM.n + 1]) if (mapped[b >> 3] >> (b & 7) & 1) return false; return true; };
  // A roof under a tree: the laser measured the crown, not the roof. Where the photo is green, a house is therefore no taller than its neighbours in the open, or than a usual house.
  const isLeafy = o => { const c = ((FW - 1 - (o / FW | 0)) * FW + o % FW) * 4; return rgb[c + 1] > Math.max(rgb[c], rgb[c + 2]) + 3; }, roofs = new Float32Array(FW * FW).fill(1e9);
  if (mapped) for (let j = 0; j < FW; j++) for (let i = 0; i < FW; i++) { const o = j * FW + i, h = tall[o] - floor[o]; if (h < 3.5 || unmapped(o)) continue; const rough = Math.max(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => { const q = Math.min(FW - 1, Math.max(0, j + b)) * FW + Math.min(FW - 1, Math.max(0, i + a)); return unmapped(q) ? tall[q] - floor[q] : 0; })); if (!isLeafy(o) && !(rough > 7 && h < 25)) continue; const list = []; for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) { const x = i + a, y = j + b, q = y * FW + x; if (x < 0 || y < 0 || x >= FW || y >= FW || isLeafy(q) || unmapped(q)) continue; const v = tall[q] - floor[q]; if (v > 3) list.push(v); } list.sort((a, b) => a - b); roofs[o] = Math.max(4, Math.min(h, list.length > 4 ? list[list.length * .35 | 0] : 7, 14)); }
  const built = new Float32Array(FW * FW); for (let j = 0; j < FW; j++) for (let i = 0; i < FW; i++) { const o = j * FW + i, c = ((FW - 1 - j) * FW + i) * 4, h = tall[o] - floor[o], leafy = rgb[c + 1] > Math.max(rgb[c], rgb[c + 2]) + 3; if (h > 3.5 && !(mapped ? unmapped(o) : leafy) && !near(FM.x0 + (i + .5) * FM.c * 2, FM.y0 + (j + .5) * FM.c * 2, -8)) built[o] = Math.max(1, Math.round(Math.min(roofs[o], known[o] ? Math.min(h, 20) : h) / 3.4)) * 3.4; }
  const farTidy = grid(FW, (o, x, y) => floor[o] + (built[o] || near(x, y, -22) || (mapped && !isLeafy(o)) ? 0 : Math.min(9, Math.max(0, tall[o] - floor[o]))) - (near(x, y, -6) ? 5 : 0), FM.x0, FM.y0, FM.c * 2, (x, y) => !near(x, y, 16));
  const farFloor = (px, py) => { const u = clamp((px - FM.x0) / (FM.c * 2) - .5, 0, FW - 1.001), v = clamp((py - FM.y0) / (FM.c * 2) - .5, 0, FW - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * FW + i; return (floor[o] * (1 - a) + floor[o + 1] * a) * (1 - b) + (floor[o + FW] * (1 - a) + floor[o + FW + 1] * a) * b; };
  const farCell = (px, py) => Math.min(FW - 1, Math.max(0, (py - FM.y0) / (FM.c * 2) | 0)) * FW + Math.min(FW - 1, Math.max(0, (px - FM.x0) / (FM.c * 2) | 0));
  const city = buildCity({ FZ, FM, sea: SEA, floorAt: farFloor, limitAt: (px, py) => { const o = farCell(px, py); return Math.min(roofs[o], known[o] ? 20 : 1e9); }, skip: (px, py) => near(px, py, -8),
    leafyAt: (px, py) => { const o = farCell(px, py); if (mapped) return unmapped(o); const c = ((FW - 1 - (o / FW | 0)) * FW + o % FW) * 4; return rgb[c + 1] > Math.max(rgb[c], rgb[c + 2]) + 3; } });
  const plainMaterial = tag(new THREE.MeshBasicMaterial({ map: farTexture }), '.45,.5,.55', [MEASURED, MEASURED]); addGrid(stage.raw, farShape, FW, 8, plainMaterial);
  const farGroundMaterial = tag(new THREE.MeshStandardMaterial({ map: farTexture, roughness: 1 }), '.45,.5,.55', [ESTIMATED, MEASURED], {
    // purple ground is street in the shade of a photo; water is never redder than it is green
    fragment: 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17),smoothstep(1.1,1.4,(diffuseColor.b+.01)/(diffuseColor.g+.01))*smoothstep(.75,1.,(diffuseColor.r+.01)/(diffuseColor.g+.01))*smoothstep(.2,.08,diffuseColor.g));diffuseColor.rgb=pow(max(vec3(0.),(diffuseColor.rgb-.055)*1.28),vec3(1.06));float gr=smoothstep(0.,.05,diffuseColor.g-max(diffuseColor.r,diffuseColor.b));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.15,.06),gr*.6);' });
  addGrid(stage.layers.city, farTidy, FW, 8, farGroundMaterial);
  // A satellite picture is too coarse to tell a roof from the trees beside it, so roofs take only its brightness, not its green
  let roofTexture = farTexture; if (about.imagery === 'satellite') { const c = document.createElement('canvas'); c.width = c.height = FW; const x = c.getContext('2d'), d = sc.getImageData(0, 0, FW, FW); for (let o = 0; o < d.data.length; o += 4) { const m = 40 + (d.data[o] + d.data[o + 1] + d.data[o + 2]) / 3 * .5; for (const [e, k] of [1.05, 1, .95].entries()) d.data[o + e] = m * k * .8 + d.data[o + e] * .2; } x.putImageData(d, 0, 0); roofTexture = texture(c); }
  const cityMaterial = tag(new THREE.MeshStandardMaterial({ map: roofTexture, roughness: .95 }), '.95,.55,.25', VERTEX, { vertexHead: CITY_VERTEX_HEAD, vertex: CITY_VERTEX, fragmentHead: CITY_FRAGMENT_HEAD, fragment: CITY_FRAGMENT });
  for (const t of city.chunks) {
    const g = new THREE.BufferGeometry(); for (const [k, a, size, norm] of [['position', t.p, 3], ['normal', t.n, 3, true], ['uv', t.uv, 2], ['wall', t.wall, 2], ['tone', t.col, 4, true], ['prov', t.prov, 2]]) g.setAttribute(k, new THREE.BufferAttribute(a, size, !!norm)); g.setIndex(new THREE.BufferAttribute(t.i, 1)); stage.layers.city.add(new THREE.Mesh(g, cityMaterial));
  }
  {
    const P = [], Nn = [], Cc = [], pal = ['#cfc6b6', '#b9b4aa', '#dcd8ce', '#8d8f94', '#a58f78', '#6d5a4c'].map(h => new THREE.Color(h));
    for (const b of sky) {
      let a = 0; for (let i = 0, j = b.p.length - 1; i < b.p.length; j = i++) a += b.p[j][0] * b.p[i][1] - b.p[i][0] * b.p[j][1]; if (a < 0) b.p.reverse();
      const cx = b.p.reduce((s, p) => s + p[0], 0) / b.p.length, cy = b.p.reduce((s, p) => s + p[1], 0) / b.p.length;
      if (cx < FM.x0 + 120 || cy < FM.y0 + 120 || cx > FM.x0 + FM.w - 120 || cy > FM.y0 + FM.w - 120) continue;
      const o = Math.floor((cy - FM.y0) / FM.c) * FM.n + Math.floor((cx - FM.x0) / FM.c); let lo = 1e9; for (let q = -22; q <= 22; q++) for (let r = -22; r <= 22; r++) lo = Math.min(lo, FZ[o + q * FM.n + r] / 10);
      b.z = lo - SEA; b.drawn = true;
      const z0 = lo - SEA, z1 = z0 + b.h, pyramid = b.s === 'pyramidal', k = /555 California/.test(b.n || '') ? pal[5] : pal[Math.abs(Math.round(cx * 7 + cy * 3)) % 5], v = (p, z) => new THREE.Vector3(p[0], z, -p[1]);
      const tri = (p, q, r) => { const n = new THREE.Vector3().subVectors(q, p).cross(new THREE.Vector3().subVectors(r, p)).normalize(); for (const w of [p, q, r]) { P.push(w.x, w.y, w.z); Nn.push(n.x, n.y, n.z); Cc.push(k.r, k.g, k.b); } };
      for (let i = 0; i < b.p.length; i++) { const p = b.p[i], q = b.p[(i + 1) % b.p.length]; if (pyramid) tri(v(p, z0), v(q, z0), v([cx, cy], z1)); else { tri(v(p, z0), v(q, z0), v(q, z1)); tri(v(p, z0), v(q, z1), v(p, z1)); } }
      if (!pyramid) for (const f of THREE.ShapeUtils.triangulateShape(b.p.map(p => new THREE.Vector2(...p)), [])) tri(v(b.p[f[0]], z1), v(b.p[f[1]], z1), v(b.p[f[2]], z1));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
    stage.layers.skyline.add(new THREE.Mesh(g, tag(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, side: THREE.DoubleSide }), '.95,.55,.25', [MEASURED, INVENTED], { fragment: `{vec3 fn=normalize(cross(dFdx(vW),dFdy(vW)));if(abs(fn.y)<.5){vec2 q=vec2(dot(vW.xz,normalize(vec2(-fn.z,fn.x)+1e-4)),vW.y);float aa=smoothstep(4200.,900.,distance(vW,cam));float w=smoothstep(.25,.4,abs(fract(q.x/4.2)-.5))*.55+smoothstep(.2,.35,abs(fract(q.y/3.9)-.5))*.45;diffuseColor.rgb*=mix(.74,.5+.6*w,aa);}}` })));
  }
  return { plainMaterial, materials: [plainMaterial, farGroundMaterial, cityMaterial], blocks: city.count };
}
