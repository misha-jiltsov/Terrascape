// The distant city: turns the coarse 5 m height grid into separate buildings that follow the local street direction.
// Heights and positions come from the laser scan, roof colours from the aerial photo. Wall colours and windows are invented.
const CELL = 6.5, PATCH = 400, MAX_A = 4, MAX_B = 7; // metres, metres, and the largest footprint in cells
const WALLS = [[.72, .69, .62], [.80, .78, .73], [.62, .58, .52], [.70, .62, .52], [.60, .63, .65], [.78, .72, .60], [.66, .52, .44], [.74, .76, .77]];

// Direction the buildings of each patch face, 0 to 90 degrees, from the slopes of the height grid.
function directions(FZ, FM) {
  const n = Math.ceil(FM.w / PATCH), bins = 90, hist = Array.from({ length: n * n }, () => new Float64Array(bins)), N = FM.n;
  for (let j = 2; j < N - 2; j++) for (let i = 2; i < N - 2; i++) {
    const z = (a, b) => FZ[(j + b) * N + i + a], gx = (z(1, -1) + 2 * z(1, 0) + z(1, 1) - z(-1, -1) - 2 * z(-1, 0) - z(-1, 1)) / 80, gy = (z(-1, 1) + 2 * z(0, 1) + z(1, 1) - z(-1, -1) - 2 * z(0, -1) - z(1, -1)) / 80, g = Math.hypot(gx, gy);
    if (g < 2) continue; const a = ((Math.atan2(gy, gx) * 180 / Math.PI) % 90 + 90) % 90; hist[Math.min(n - 1, j * FM.c / PATCH | 0) * n + Math.min(n - 1, i * FM.c / PATCH | 0)][a | 0] += Math.min(g, 12);
  }
  return hist.map((_, o) => {
    const sum = new Float64Array(bins), pj = o / n | 0, pi = o % n;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const i = pi + a, j = pj + b; if (i < 0 || j < 0 || i >= n || j >= n) continue; for (let k = 0; k < bins; k++) sum[k] += hist[j * n + i][k] * (a || b ? .4 : 1); }
    let best = 0, score = -1; for (let k = 0; k < bins; k++) { let s = 0; for (let d = -6; d <= 6; d++) s += sum[(k + d + bins) % bins] * (7 - Math.abs(d)); if (s > score) { score = s; best = k; } }
    return (best + .5) * Math.PI / 180;
  });
}

// The corners of many faces, in arrays that double when they are full
class Faces {
  constructor() { this.n4 = 0; this.room = 0; this.grow(2048); }
  grow(room) { const old = this.room ? this : null; this.room = room; for (const [k, T, size] of [['p', Float32Array, 12], ['n', Int8Array, 12], ['uv', Float32Array, 8], ['wall', Float32Array, 8], ['col', Uint8Array, 16], ['prov', Uint8Array, 8]]) { const a = new T(room * size); if (old) a.set(this[k]); this[k] = a; } }
  // pts: four corners. light: its direction. uv: one spot in the photo. wall: windows along and up, or null for a roof
  add(pts, nx, ny, nz, uv, wall, r, g, b, from) {
    if (this.n4 === this.room) this.grow(this.room * 2); const f = this.n4++;
    for (let q = 0; q < 4; q++) { const o = f * 4 + q, v = pts[q]; this.p[o * 3] = v[0]; this.p[o * 3 + 1] = v[2]; this.p[o * 3 + 2] = -v[1]; this.n[o * 3] = nx * 127; this.n[o * 3 + 1] = nz * 127; this.n[o * 3 + 2] = -ny * 127; this.uv[o * 2] = uv[0]; this.uv[o * 2 + 1] = uv[1]; if (wall) { this.wall[o * 2] = wall[q][0]; this.wall[o * 2 + 1] = wall[q][1]; } this.col[o * 4] = Math.min(255, r); this.col[o * 4 + 1] = Math.min(255, g); this.col[o * 4 + 2] = Math.min(255, b); this.col[o * 4 + 3] = wall ? 255 : 0; this.prov[o * 2] = from[0]; this.prov[o * 2 + 1] = from[1]; }
  }
  done() { const n = this.n4, i = new Uint32Array(n * 6); for (let f = 0; f < n; f++) { const o = f * 4; i.set([o, o + 1, o + 2, o, o + 2, o + 3], f * 6); } return { p: this.p.slice(0, n * 12), n: this.n.slice(0, n * 12), uv: this.uv.slice(0, n * 8), wall: this.wall.slice(0, n * 8), col: this.col.slice(0, n * 16), prov: this.prov.slice(0, n * 8), i }; }
}

// floorAt(x, y): ground height; leafyAt(x, y): is it green in the photo; limitAt(x, y): tallest allowed (real towers are drawn separately); skip(x, y): leave empty
export function buildCity({ FZ, FM, sea, floorAt, leafyAt, limitAt, skip }) {
  const n = Math.ceil(FM.w / PATCH), angles = directions(FZ, FM), chunks = Array.from({ length: 64 }, () => new Faces()); let count = 0, seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const height = (x, y) => { const u = Math.min(FM.n - 1.001, Math.max(0, (x - FM.x0) / FM.c - .5)), v = Math.min(FM.n - 1.001, Math.max(0, (y - FM.y0) / FM.c - .5)), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * FM.n + i; return ((FZ[o] * (1 - a) + FZ[o + 1] * a) * (1 - b) + (FZ[o + FM.n] * (1 - a) + FZ[o + FM.n + 1] * a) * b) / 10 - sea; };
  for (let pj = 0; pj < n; pj++) for (let pi = 0; pi < n; pi++) {
    const t = angles[pj * n + pi], ux = Math.cos(t), uy = Math.sin(t), cx = FM.x0 + (pi + .5) * PATCH, cy = FM.y0 + (pj + .5) * PATCH, K = Math.ceil(PATCH * .71 / CELL), W = 2 * K + 1, H = new Float32Array(W * W), Z = new Float32Array(W * W);
    const world = (a, b) => [cx + ux * a * CELL - uy * b * CELL, cy + uy * a * CELL + ux * b * CELL];
    for (let b = -K; b <= K; b++) for (let a = -K; a <= K; a++) {
      const [x, y] = world(a, b); if (Math.abs(x - cx) > PATCH / 2 || Math.abs(y - cy) > PATCH / 2 || x < FM.x0 + 15 || y < FM.y0 + 15 || x > FM.x0 + FM.w - 15 || y > FM.y0 + FM.w - 15 || skip(x, y)) continue;
      const f = floorAt(x, y), h = Math.min(height(x, y) - f, limitAt(x, y)); if (h > 3.5 && !leafyAt(x, y)) { H[(b + K) * W + a + K] = h; Z[(b + K) * W + a + K] = f; }
    }
    for (let b = 0; b < W; b++) for (let a = 0; a < W; a++) { // grow a rectangle of similar height from each free cell
      const h0 = H[b * W + a]; if (!h0) continue; const fits = (i, j) => { const h = H[j * W + i]; return h > 0 && Math.abs(h - h0) < 2.2 + h0 * .12; }; let w = 1, d = 1;
      for (;;) { let grew = false; if (w < MAX_A && a + w < W) { let ok = true; for (let j = 0; j < d; j++) ok &&= fits(a + w, b + j); if (ok) { w++; grew = true; } } if (d < MAX_B && b + d < W) { let ok = true; for (let i = 0; i < w; i++) ok &&= fits(a + i, b + d); if (ok) { d++; grew = true; } } if (!grew) break; }
      let h = 0, f = 1e9; for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const o = (b + j) * W + a + i; h += Z[o] + H[o]; f = Math.min(f, Z[o]); H[o] = 0; } h /= w * d;
      const gap = .35 + random() * .5, a0 = (a - K - .5) * CELL + gap, a1 = a0 + w * CELL - 2 * gap, b0 = (b - K - .5) * CELL + gap, b1 = b0 + d * CELL - 2 * gap, at = (p, q) => [cx + ux * p - uy * q, cy + uy * p + ux * q], c = [at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)], mid = at((a0 + a1) / 2, (b0 + b1) / 2);
      const C = chunks[Math.min(7, (mid[1] - FM.y0) / FM.w * 8 | 0) * 8 + Math.min(7, (mid[0] - FM.x0) / FM.w * 8 | 0)], uv = [(mid[0] - FM.x0) / FM.w, (mid[1] - FM.y0) / FM.w], k = WALLS[random() * WALLS.length | 0], shade = .85 + random() * .25, z0 = f - 3;
      const face = (pts, nx, ny, nz, wall, from) => C.add(pts, nx, ny, nz, uv, wall, k[0] * shade * 255, k[1] * shade * 255, k[2] * shade * 255, from);
      face(c.map(q => [...q, h]), 0, 0, 1, null, [1, 0]);
      for (let e = 0; e < 4; e++) { const p = c[e], q = c[(e + 1) % 4], L = Math.hypot(q[0] - p[0], q[1] - p[1]), bays = Math.max(1, Math.round(L / 3.3)), floors = Math.max(1, Math.round((h - f) / 3.3)), v0 = -3 * floors / (h - f); face([[...p, z0], [...q, z0], [...q, h], [...p, h]], (q[1] - p[1]) / L, -(q[0] - p[0]) / L, 0, [[0, v0], [bays, v0], [bays, floors], [0, floors]], [1, 2]); }
      count++;
    }
  }
  return { count, chunks: chunks.filter(c => c.n4).map(c => c.done()), angles };
}

// Windows are drawn by the shader and fade to an even tone before they get small enough to flicker.
export const CITY_VERTEX_HEAD = 'attribute vec2 wall;attribute vec4 tone;varying vec2 vQ;varying vec4 vT;';
export const CITY_VERTEX = 'vQ=wall;vT=tone;';
export const CITY_FRAGMENT_HEAD = 'varying vec2 vQ;varying vec4 vT;';
export const CITY_FRAGMENT = `diffuseColor.rgb=pow(max(vec3(0.),(diffuseColor.rgb-.055)*1.28),vec3(1.06));
if(vT.a>.5){vec2 fw=fwidth(vQ)*1.2,f=fract(vQ);float sharp=step(.5,cityWindows)*(1.-smoothstep(.3,.75,max(fw.x,fw.y)/min(1.,cityWindows*.6+.2)));
vec2 a=smoothstep(vec2(.24,.26)-fw,vec2(.24,.26)+fw,f)*(1.-smoothstep(vec2(.76,.78)-fw,vec2(.76,.78)+fw,f));float w=a.x*a.y*step(0.,vQ.y);
vec3 k=vT.rgb*vT.rgb;diffuseColor.rgb=mix(k*.86,mix(k,vec3(.10,.13,.17),w*.72),sharp);float on=step(.62,hs(floor(vQ)+floor(vT.rg*91.)));totalEmissiveRadiance+=vec3(1.,.66,.3)*night*on*mix(.07,w*.55,sharp);if(w*sharp>.5)pv=vec2(2.);}`;
