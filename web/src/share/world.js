// Reads the folder of a place and answers questions about any spot of it: how high the ground is, what grows there, where water and roads are, what the picture from above shows.
// All answers are in the metres of that place; heights are above the sea.
import { boxOf, frameOf, inside } from './frame.js';
import { inflate, K, M, P, readGround } from './tiles.js';

const dec = new TextDecoder(), json = (files, n) => files.has(n) ? JSON.parse(dec.decode(files.get(n))) : null, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const copy = (b, T) => new T(b.buffer.slice(b.byteOffset, b.byteOffset + Math.floor(b.byteLength / T.BYTES_PER_ELEMENT) * T.BYTES_PER_ELEMENT));
const picture = p => ({ w: p.w, h: p.h, d: p.data });
function sample(im, u, v, o) { // u, v: 0 to 1 from the top left corner
  const x = clamp(u * im.w - .5, 0, im.w - 1.001), y = clamp(v * im.h - .5, 0, im.h - 1.001), i = x | 0, j = y | 0, a = x - i, b = y - j, s = (j * im.w + i) * 4, t = s + im.w * 4, d = im.d; for (let e = 0; e < 3; e++) o[e] = (d[s + e] * (1 - a) + d[s + 4 + e] * a) * (1 - b) + (d[t + e] * (1 - a) + d[t + 4 + e] * a) * b; return true;
}
const WIDE = { motorway: 22, trunk: 15, primary: 10, secondary: 8.5, tertiary: 7.5, residential: 6, unclassified: 6, living_street: 6, minor: 6, service: 4, busway: 6, track: 3, path: 1.8, footway: 1.8, rail: 3.2, raceway: 10, pier: 4 }, INK = t => t === 'rail' ? 3 : /^(path|track|footway|steps|cycleway|pedestrian)$/.test(t) ? 2 : 1;

// One folder of land: the place itself, the town around or the land far around
export async function openLand(files, at, pics) {
  const j = json(files, at + 'land.json'); if (!j) return null; const N = j.n + 1, n = j.n, C = j.cell, H = j.half, [raw, cover, wet] = await Promise.all([readGround(files.get(at + 'ground.bin'), N), inflate(files.get(at + 'cover.bin')), inflate(files.get(at + 'wet.bin'))]), inks = new Map(), shots = new Map(), L = 2 ** j.level, Q = 2 ** j.picLevel, S = 2 * H / L, W = 2 * H / Q, per = S / M;
  const land = {
    json: j, at, half: H, hole: j.hole || 0, N, C, raw, cover, wet, inks, shots, per, res: W / P, kind: 'land',
    z(x, y) { if (Math.abs(x) > H || Math.abs(y) > H) return NaN; const u = clamp((x + H) / C, 0, N - 1.001), v = clamp((y + H) / C, 0, N - 1.001), i = u | 0, k = v | 0, a = u - i, b = v - k, o = k * N + i; return j.base + j.unit * ((raw[o] * (1 - a) + raw[o + 1] * a) * (1 - b) + (raw[o + N] * (1 - a) + raw[o + N + 1] * a) * b); },
    coverAt: (x, y) => Math.abs(x) > H || Math.abs(y) > H ? -1 : cover[clamp((y + H) / C | 0, 0, n - 1) * n + clamp((x + H) / C | 0, 0, n - 1)], wetAt: (x, y) => Math.abs(x) > H || Math.abs(y) > H ? -1 : wet[clamp(Math.round((y + H) / C), 0, N - 1) * N + clamp(Math.round((x + H) / C), 0, N - 1)],
    // Reads the drawing and the picture of a part, in metres
    async load([a, b, c, d], what = null) {
      const span = (k, size) => [clamp((a + H) / size | 0, 0, k - 1), clamp((b + H) / size | 0, 0, k - 1), clamp((c + H) / size | 0, 0, k - 1), clamp((d + H) / size | 0, 0, k - 1)]; if (a > H || b > H || c < -H || d < -H) return; const [i0, j0, i1, j1] = span(L, S), [p0, q0, p1, q1] = span(Q, W);
      const spare = (m, most, use) => { for (const k of m.keys()) { if (m.size <= most) break; if (!use(k)) m.delete(k); } }; // what was looked at longest ago goes first
      if (what !== 'picture') spare(inks, 80, k => k % L >= i0 && k % L <= i1 && (k / L | 0) >= j0 && (k / L | 0) <= j1); if (what !== 'ink') spare(shots, 48, k => k % Q >= p0 && k % Q <= p1 && (k / Q | 0) >= q0 && (k / Q | 0) <= q1);
      if (what !== 'picture') for (let y = j0; y <= j1; y++) for (let x = i0; x <= i1; x++) { const k = y * L + x, f = `${at}tiles/${j.level}-${x}-${y}`; if (inks.has(k)) continue; inks.set(k, !(`${j.level}-${x}-${y}` in j.tiles) ? undefined : files.has(f + '.bin') ? await inflate(files.get(f + '.bin')) : null); }
      if (what !== 'ink') for (let y = q0; y <= q1; y++) for (let x = p0; x <= p1; x++) { const k = y * Q + x, f = `${at}tiles/${j.picLevel}-${x}-${y}.jpg`; if (!shots.has(k)) shots.set(k, files.has(f) ? picture(await pics.decode(files.get(f))) : undefined); }
    },
    has: (x, y) => Math.abs(x) <= H && Math.abs(y) <= H && !(Math.abs(x) < land.hole && Math.abs(y) < land.hole),
    // Distances to the edges of water, roads, paths and rails in metres, more than 0 inside. Answers whether this spot is drawn at all
    ink(x, y, o) { if (!land.has(x, y)) return false; const i = clamp((x + H) / S | 0, 0, L - 1), k = clamp((y + H) / S | 0, 0, L - 1), T = inks.get(k * L + i); if (T === undefined) return false; if (T === null) { o[0] = o[1] = o[2] = o[3] = -12; return true; } const u = clamp((x + H - i * S) / per, 0, M - .001), v = clamp((y + H - k * S) / per, 0, M - .001), a = u | 0, b = v | 0, f = u - a, g = v - b, s = (b * K + a) * 4; for (let e = 0; e < 4; e++) o[e] = ((T[s + e] * (1 - f) + T[s + 4 + e] * f) * (1 - g) + (T[s + K * 4 + e] * (1 - f) + T[s + K * 4 + 4 + e] * f) * g - 128) / 32 * per; return true; },
    rgb(x, y, o) { if (!land.has(x, y)) return false; const i = clamp((x + H) / W | 0, 0, Q - 1), k = clamp((y + H) / W | 0, 0, Q - 1), T = shots.get(k * Q + i); return T ? sample(T, (x + H) / W - i, 1 - ((y + H) / W - k), o) : false; },
  }; return land;
}
// The middle of a place from a laser scan: fine grids and one picture. What land has to know besides comes from the town's map
async function openScan(files, about, D, town, pics) {
  const N = D.n, C = D.cell, H = D.half, sea = about.sea || 0, G = copy(files.get('ground.bin'), Float32Array), S = copy(files.get('surface.bin'), Float32Array); let photo = null, shade = null;
  const at = (A, x, y) => { if (Math.abs(x) > H || Math.abs(y) > H) return NaN; const u = clamp((x + H) / C - .5, 0, N - 1.001), v = clamp((y + H) / C - .5, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * N + i; return sea + (A[o] * (1 - a) + A[o + 1] * a) * (1 - b) + (A[o + N] * (1 - a) + A[o + N + 1] * a) * b; };
  // Lines and water as the pipeline draws them, from the lists
  const roads = (town?.roads || D.roads || []).map(r => ({ p: r.p, w: (r.w || WIDE[r.t] || 4) / 2, ink: INK(r.t), box: boxOf(r.p) })).filter(r => r.box[0] < H + 12 && r.box[1] < H + 12 && r.box[2] > -H - 12 && r.box[3] > -H - 12), water = (D.water || []).map(w => ({ rings: w, box: boxOf(w.flat()) })), wet = (x, y) => water.some(w => x > w.box[0] && y > w.box[1] && x < w.box[2] && y < w.box[3] && w.rings.reduce((c, r) => c !== inside(x, y, r), false));
  const toLine = (x, y, a, b) => { const u = b[0] - a[0], v = b[1] - a[1], t = clamp(((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1), 0, 1); return Math.hypot(x - a[0] - t * u, y - a[1] - t * v); }, B = 24, cells = new Map(), key = (i, j) => i * 10007 + j;
  for (const r of roads) for (let i = 1; i < r.p.length; i++) { const [a, b] = [r.p[i - 1], r.p[i]], q = r.w + 12; for (let y = Math.floor((Math.max(-H, Math.min(a[1], b[1]) - q)) / B); y <= Math.floor(Math.min(H, Math.max(a[1], b[1]) + q) / B); y++) for (let x = Math.floor(Math.max(-H, Math.min(a[0], b[0]) - q) / B); x <= Math.floor(Math.min(H, Math.max(a[0], b[0]) + q) / B); x++) { const k = key(x, y); (cells.get(k) || cells.set(k, []).get(k)).push([a, b, r.w, r.ink]); } }
  for (const w of water) for (const p of w.rings) for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; for (let y = Math.floor(Math.max(-H, Math.min(a[1], b[1]) - 12) / B); y <= Math.floor(Math.min(H, Math.max(a[1], b[1]) + 12) / B); y++) for (let x = Math.floor(Math.max(-H, Math.min(a[0], b[0]) - 12) / B); x <= Math.floor(Math.min(H, Math.max(a[0], b[0]) + 12) / B); x++) { const k = key(x, y); (cells.get(k) || cells.set(k, []).get(k)).push([a, b, 0, 0]); } }
  return {
    kind: 'laser', half: H, hole: 0, N, C, G, S, res: .5, z: (x, y) => at(G, x, y), top: (x, y) => at(S, x, y), coverAt: (x, y) => town?.land?.coverAt(x, y) ?? -1, wetAt: (x, y) => Math.abs(x) > H || Math.abs(y) > H ? -1 : wet(x, y) ? 3 : 0,
    async load() { photo ||= picture(await pics.decode(files.get('aerial.jpg'))); this.res = 2 * H / photo.w; if (files.has('light.jpg')) shade ||= picture(await pics.decode(files.get('light.jpg'))); }, has: (x, y) => Math.abs(x) <= H && Math.abs(y) <= H, photo: () => photo, shade: () => shade,
    ink(x, y, o) { if (Math.abs(x) > H || Math.abs(y) > H) return false; o[0] = o[1] = o[2] = o[3] = -12; let shore = 1e9; for (const [a, b, w, e] of cells.get(key(Math.floor(x / B), Math.floor(y / B))) || []) { const d = toLine(x, y, a, b); if (!e) { if (d < shore) shore = d; } else if (w - d > o[e]) o[e] = w - d; } if (water.length) o[0] = wet(x, y) ? Math.min(12, shore) : -Math.min(12, shore); return true; },
    rgb: (x, y, o) => Math.abs(x) <= H && Math.abs(y) <= H && !!photo && sample(photo, (x + H) / 2 / H, 1 - (y + H) / 2 / H, o), dark: (x, y, o) => !!(shade || photo) && sample(shade || photo, (x + H) / 2 / H, 1 - (y + H) / 2 / H, o),
  };
}
export async function openWorld(files, pics) {
  const about = json(files, 'about.json'), D = json(files, 'place.json'), wide = about.kind === 'land', world = { files, about, D, wide, frame: frameOf({ lat: about.lat, lon: about.lon, half: wide ? json(files, 'land.json').half : D.half, sea: about.sea || 0 }), details: json(files, 'details.json'), air: json(files, 'air-fronts.json'), fronts: json(files, 'fronts.json'), cars: json(files, 'cars.json'), sky: json(files, 'skyline.json') };
  const T = json(files, 'town/place.json'); world.ring = await openLand(files, 'land/', pics); world.town = T ? { ...T, land: await openLand(files, 'town/', pics) } : null; world.main = wide ? await openLand(files, '', pics) : await openScan(files, about, D, world.town, pics); return world;
}
