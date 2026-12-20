// A whole place, packed small and unpacked again. A place is a folder of files (see web/src/data/place.js and land.js); here it is a Map from file name to bytes.
// What can be worked out from something else is left out: coarser tiles come from the finest ones, and everything that only a build needs stays at home.
import { Bits, Reader, Writer } from './bits.js';
import { heights, inkTile, kinds } from './grid.js';
import { readJson, writeJson } from './json.js';
import { deflate, GOOD, inflate, joinInk, joinPicture, K, P, Pyramid, queue, readGround, writeGround } from './tiles.js';

const enc = new TextEncoder(), dec = new TextDecoder(), asJson = b => JSON.parse(dec.decode(b)), toJson = v => enc.encode(JSON.stringify(v)), floats = b => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.byteLength & ~3))), bytes = a => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
// How fine heights are kept. The ground of a laser scan to 2 cm, what stands on it to 5 cm, and the land far around, which is measured every 30 m, to 25 cm
const FINE = { ground: .02, surface: .05, ring: .25 };
// How exactly the edges of water and roads are kept, in 32nds of a cell
const SHARP = { '': 2, 'town/': 3, 'land/': 4 }, leastOf = land => Math.max(0, Math.round(128 - 12 / (2 * land.half / 2 ** land.level / 256) * 32));
export const LISTS = ['place.json', 'details.json', 'air-fronts.json', 'fronts.json', 'cars.json', 'skyline.json', 'far.json', 'town/place.json'];
const DROP = ['measured', 'estimate', 'ledger'];

const tilesOf = (files, at) => [...files.keys()].filter(n => n.startsWith(at + 'tiles/'));
// files: Map of the folder. pics: { decode(bytes) -> { w, h, data }, encode(rgba, w, h, quality) -> bytes }. Answers a list of streams { n: name, b: bytes }, and more values for the header
// lean: the pictures come from cropPlace with lean and are as small as they should be
export async function packPlace(files, pics, tell = () => {}, lean = false) {
  const out = [], put = (n, b) => out.push({ n, b }), grid = (n, f) => { const c = new Writer(), head = f(c); put(n, c.end()); return head; }, about = asJson(files.get('about.json')), head = { lands: {}, grids: {} };
  put('about.json', writeJson(Object.fromEntries(Object.entries(about).filter(([k]) => !DROP.includes(k))))); for (const n of LISTS) if (files.has(n)) { put(n, writeJson(asJson(files.get(n)))); await tell('lists'); }
  const square = (n, T, step) => { if (!files.has(n)) return; const b = files.get(n), a = new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), w = Math.round(Math.sqrt(a.length)); if (w * w !== a.length) return; const v = new Int32Array(a.length); for (let i = 0; i < v.length; i++) v[i] = Math.round(a[i] / step); grid(n, c => heights(c, v, w, w)); head.grids[n] = [w, step]; };
  if (!files.has('land.json')) square('ground.bin', Float32Array, FINE.ground); await tell('ground'); square('surface.bin', Float32Array, FINE.surface); await tell('surface'); const town = files.has('town/place.json'); square('far.bin', Int16Array, town ? 10 : 2); /* decimetres; with a town around, only the water looks at it */
  if (files.has('built.bin') && !town) { const b = files.get('built.bin'); put('built.bin', await deflate(b, 'deflate-raw')); }
  for (const n of ['aerial.jpg', 'light.jpg', 'far.jpg']) if (files.has(n)) { if (lean && n !== 'far.jpg') { put(n, files.get(n)); continue; } const p = await pics.decode(files.get(n)); put(n, await pics.encode(p.data, p.w, p.h, n === 'far.jpg' && town ? .35 : GOOD[n])); await tell('picture'); }
  for (const at of ['', 'town/', 'land/']) if (files.has(at + 'land.json')) {
    const { tiles, ...land } = asJson(files.get(at + 'land.json')), N = land.n + 1, raw = await readGround(files.get(at + 'ground.bin'), N), step = at === 'land/' ? Math.max(1, Math.round(FINE.ring / land.unit)) : 1, v = new Int32Array(N * N); for (let i = 0; i < v.length; i++) v[i] = Math.round(raw[i] / step);
    const have = Object.keys(tiles), inks = have.filter(t => t.startsWith(land.level + '-') && tiles[t] & 1), shots = have.filter(t => t.startsWith(land.picLevel + '-') && tiles[t] & 2); head.lands[at] = { ...land, step, fine: SHARP[at], inks, shots, tiles: have };
    grid(at + 'ground.bin', c => heights(c, v, N, N)); grid(at + 'cover.bin', c => {}); out.pop(); const cover = await inflate(files.get(at + 'cover.bin')), wet = await inflate(files.get(at + 'wet.bin')); grid(at + 'cover.bin', c => kinds(c, cover, land.n, land.n)); grid(at + 'wet.bin', c => kinds(c, wet, N, N)); await tell('land');
    const c = new Writer(), know = {}, edge = Bits(2), right = new Map(), top = new Map(); for (const t of sorted(inks)) { const [, x, y] = t.split('-').map(Number), T = await inflate(files.get(`${at}tiles/${t}.bin`)); if (T.length !== K * K * 4) throw new Error('A tile is damaged'); const l = right.get(`${x - 1}-${y}`), u = top.get(`${x}-${y - 1}`); right.delete(`${x - 1}-${y}`);
      let a = !!l, b = !!u; for (let j = 0; j < K && a; j++) for (let e = 0; e < 4; e++) if (T[j * K * 4 + e] !== l[(j * K + K - 1) * 4 + e]) { a = false; break; } for (let i = 0; i < K && b; i++) for (let e = 0; e < 4; e++) if (T[i * 4 + e] !== u[((K - 1) * K + i) * 4 + e]) { b = false; break; } c.bit(edge, 0, a ? 1 : 0); c.bit(edge, 1, b ? 1 : 0);
      inkTile(c, T, K, a ? l : null, b ? u : null, know, SHARP[at], leastOf(land)); right.set(`${x}-${y}`, T); top.set(`${x}-${y}`, T); top.delete(`${x}-${y - 1}`); await tell('drawing'); } put(at + 'ink', c.end());
    const line = queue(6); for (const t of shots) { const n = `${at}tiles/${t}.jpg`, s = { n, b: files.get(n) }; out.push(s); if (!lean) await line(async () => { const p = await pics.decode(s.b); s.b = await pics.encode(p.data, p.w, p.h, GOOD[at]); await tell('picture'); }); } await line.end();
  } return { head, streams: out };
}
const sorted = l => [...l].sort((a, b) => { const p = a.split('-'), q = b.split('-'); return p[2] - q[2] || p[1] - q[1]; });
const check = (v, what) => { if (!v) throw new Error(`This file is damaged: ${what}`); };

// The other way round: the folder as the viewer reads it
export async function unpackPlace({ head, streams }, pics, tell = () => {}) {
  const files = new Map(), got = new Map(streams.map(s => [s.n, s.b])), need = n => { const b = got.get(n); check(b, n); return b; };
  files.set('about.json', toJson(readJson(need('about.json')))); for (const n of LISTS) if (got.has(n)) { files.set(n, toJson(readJson(got.get(n)))); await tell('lists'); }
  for (const [n, [w, step]] of Object.entries(head.grids || {})) { check(['ground.bin', 'surface.bin', 'far.bin'].includes(n) && Number.isInteger(w) && w > 1 && w <= 4096, 'grid'); const v = heights(new Reader(need(n)), new Int32Array(w * w), w, w); let a; if (n === 'far.bin') a = Int16Array.from(v, z => z * step); else { a = new Float32Array(v.length); for (let i = 0; i < a.length; i++) a[i] = v[i] * step; } files.set(n, bytes(a)); await tell('ground'); }
  if (got.has('built.bin')) files.set('built.bin', await inflate(got.get('built.bin'), 'deflate-raw', 4e6)); for (const n of ['aerial.jpg', 'light.jpg', 'far.jpg']) if (got.has(n)) files.set(n, got.get(n));
  for (const [at, all] of Object.entries(head.lands || {})) {
    check(['', 'town/', 'land/'].includes(at), 'land'); const { step, fine, inks, shots, tiles, ...land } = all, { n, level, picLevel, half, hole } = land, N = n + 1; check(Number.isInteger(n) && n > 0 && n <= 8192 && Number.isInteger(level) && level >= 0 && level <= 8 && Number.isInteger(picLevel) && picLevel >= 0 && picLevel <= level, 'land');
    const v = heights(new Reader(need(at + 'ground.bin')), new Int32Array(N * N), N, N), raw = new Uint16Array(N * N); for (let i = 0; i < raw.length; i++) raw[i] = Math.max(0, Math.min(65535, v[i] * step)); files.set(at + 'ground.bin', await writeGround(raw, N)); files.set(at + 'cover.bin', await deflate(kinds(new Reader(need(at + 'cover.bin')), new Uint8Array(n * n), n, n))); files.set(at + 'wet.bin', await deflate(kinds(new Reader(need(at + 'wet.bin')), new Uint8Array(N * N), N, N))); await tell('land');
    const name = /^\d-\d{1,3}-\d{1,3}$/, index = {}, ink = new Map(); for (const t of tiles) { check(name.test(t), 'tiles'); index[t] = 0; } const c = new Reader(need(at + 'ink')), know = {}, edge = Bits(2);
    const above = (bit, ext, write) => async (l, x, y, T) => { const k = `${l}-${x}-${y}`; if (!(k in index)) return; index[k] |= bit; files.set(`${at}tiles/${k}${ext}`, await write(T)); await tell('drawing'); }, drawn = new Pyramid(joinInk, above(1, '.bin', T => deflate(T))), shown = new Pyramid(joinPicture, above(2, '.jpg', T => pics.encode(T, P, P, .85)));
    const has = new Set(inks), pic = new Set(shots); for (const t of [...inks, ...shots]) check(t in index, 'tiles');
    for (let y = 0; y < 2 ** level; y++) { for (let x = 0; x < 2 ** level; x++) { const t = `${level}-${x}-${y}`; if (!has.has(t)) { await drawn.add(level, x, y); continue; } const a = c.bit(edge, 0), b = c.bit(edge, 1), T = inkTile(c, new Uint8Array(K * K * 4), K, a ? ink.get(`${x - 1}-${y}`) : null, b ? ink.get(`${x}-${y - 1}`) : null, know, fine, leastOf(land)); ink.set(`${x}-${y}`, T); files.set(`${at}tiles/${t}.bin`, await deflate(T)); index[t] |= 1; await drawn.add(level, x, y, T); await tell('drawing'); } for (let x = 0; x < 2 ** level; x++) ink.delete(`${x}-${y - 1}`); }
    for (let y = 0; y < 2 ** picLevel; y++) for (let x = 0; x < 2 ** picLevel; x++) { const t = `${picLevel}-${x}-${y}`; if (!pic.has(t)) { await shown.add(picLevel, x, y); continue; } const b = need(`${at}tiles/${t}.jpg`); files.set(`${at}tiles/${t}.jpg`, b); index[t] |= 2; if (picLevel) { const p = await pics.decode(b); check(p.w === P && p.h === P, 'picture'); await shown.add(picLevel, x, y, p.data); } await tell('picture'); }
    files.set(at + 'land.json', toJson({ ...land, tiles: index }));
  } return files;
}
