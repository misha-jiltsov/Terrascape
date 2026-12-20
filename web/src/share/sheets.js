// Ground, land cover, water and pictures of several places, laid over each other like sheets with soft edges, and written as one folder of land in the same form as pipeline/land.mjs does it.
import { deflate, GOOD, joinInk, joinPicture, K, M, P, Pyramid, queue, writeGround } from './tiles.js';

const toJson = v => new TextEncoder().encode(JSON.stringify(v)); export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// src answers questions (see world.js), t leads from the metres of the new place to those of src, weight(x, y) is 0 to 1, up is added to its heights. The last sheet of a list lies on top.
export const sheet = (src, t, weight = null, up = 0) => ({ src, t, weight, up });
const over = (sheets, x, y, ask) => { let sum = 0, left = 1; for (let i = sheets.length - 1; i >= 0 && left > .002; i--) { const s = sheets[i], w = s.weight ? s.weight(x, y) : 1; if (w <= 0) continue; const v = ask(s, x * s.t.s + s.t.tx, y * s.t.s + s.t.ty); if (v !== v) continue; sum += v * w * left; left *= 1 - w; } return left > .998 ? NaN : sum / (1 - left); };
const top = (sheets, x, y, ask) => { for (let i = sheets.length - 1; i >= 0; i--) { const s = sheets[i]; if (s.weight && s.weight(x, y) < .5) continue; const v = ask(s, x * s.t.s + s.t.tx, y * s.t.s + s.t.ty); if (v >= 0) return v; } return 0; };
const heightOf = (s, a, b) => s.src.z(a, b) + s.up;
export const heightOn = (sheets, x, y) => over(sheets, x, y, heightOf);
// A sharp picture that is looked at from far away: the mean of nine spots, r metres apart, so that nothing flickers
export const gentle = (src, r) => src.res > r ? src : { ...src, rgb(x, y, o) { let n = 0, a = 0, b = 0, c = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (src.rgb(x + i * r, y + j * r, o)) { a += o[0]; b += o[1]; c += o[2]; n++; } if (!n) return false; o[0] = a / n; o[1] = b / n; o[2] = c / n; return true; } };

// Neighbours first, so that the four parts of a coarser tile are ready soon after each other and little has to be kept
const inOrder = n => { const l = []; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let k = 0; for (let b = 0; b < 10; b++) k |= (x >> b & 1) << 2 * b | (y >> b & 1) << 2 * b + 1; l.push([k, x, y]); } return l.sort((a, b) => a[0] - b[0]); };

// old: the folder it changes, when only a part (box) is new and everything else stays as it is
// lean: only what an exported file holds, so no coarser tiles, and the pictures just as good as they are kept there
export async function writeLand({ at, half, level, picLevel, hole = 0, base, unit = .02, n = 64 * 2 ** level, info, old = null, box = null, lean = false }, sheets, files, pics, tell) {
  const N = n + 1, C = 2 * half / n, raw = old ? Float64Array.from(old.raw) : new Float64Array(N * N), cover = old ? old.cover.slice() : new Uint8Array(n * n), wet = old ? old.wet.slice() : new Uint8Array(N * N), [a, b, c, d] = box || [-half, -half, half, half], from = v => clamp(Math.floor((v + half) / C), 0, n), to = v => clamp(Math.ceil((v + half) / C), 0, n), was = base;
  let low = 1e9, high = -1e9; if (old) for (let o = 0; o < raw.length; o++) raw[o] = base + raw[o] * unit; else raw.fill(NaN);
  for (let j = from(b); j <= to(d); j++) { for (let i = from(a); i <= to(c); i++) { const x = i * C - half, y = j * C - half, o = j * N + i, z = heightOn(sheets, x, y); if (z === z) { raw[o] = z; low = Math.min(low, z); high = Math.max(high, z); } wet[o] = top(sheets, x, y, (s, p, q) => s.src.wetAt(p, q)); if (i < n && j < n) cover[j * n + i] = top(sheets, x + C / 2, y + C / 2, (s, p, q) => s.src.coverAt(p, q)); } if (!(j % 32)) await tell('ground', j / N); }
  if (old) { low = Math.min(old.json.low, low); high = Math.max(old.json.high, high); } base = Math.min(was ?? Math.floor(low), Math.floor(low)); if ((high - base) / unit > 65000) unit = (high - base) / 65000;
  const whole = new Uint16Array(N * N); for (let o = 0; o < raw.length; o++) whole[o] = clamp(Math.round(((raw[o] === raw[o] ? raw[o] : low) - base) / unit), 0, 65535); files.set(at + 'ground.bin', await writeGround(whole, N)); files.set(at + 'cover.bin', await deflate(cover)); files.set(at + 'wet.bin', await deflate(wet));

  // ---------- the drawing and the picture, finest tiles first
  const index = old ? { ...old.json.tiles } : {}, L = 2 ** level, Q = 2 ** picLevel, size = 2 * half / L, wide = 2 * half / Q, per = size / M, least = Math.max(0, Math.round(128 - 12 / per * 32)), o4 = [0, 0, 0, 0], rgb = [0, 0, 0], covered = (x, y, s) => hole && x >= -hole && y >= -hole && x + s <= hole && y + s <= hole, hits = (x, y, s) => !box || (x < c && x + s > a && y < d && y + s > b);
  const load = async (x, y, s, what) => { for (const q of sheets) { const p = [[x - 2, y - 2], [x + s + 2, y + s + 2]].map(p => [p[0] * q.t.s + q.t.tx, p[1] * q.t.s + q.t.ty]); await q.src.load?.([...p[0], ...p[1]], what); } };
  // a coarser tile is written when something below it is new, and not where another scene fills the ground
  const above = (bit, ext, write) => async (l, x, y, T) => { const s = 2 * half / 2 ** l, x0 = x * s - half, y0 = y * s - half, k = `${l}-${x}-${y}`; if (covered(x0, y0, s) || !hits(x0, y0, s)) return; index[k] = (index[k] || 0) | bit; files.set(`${at}tiles/${k}${ext}`, await write(T)); await tell('drawing', 1); };
  const none = { add: async () => {} }, drawn = lean ? none : new Pyramid(joinInk, above(1, '.bin', T => deflate(T))), seen2 = lean ? none : new Pyramid(joinPicture, above(2, '.jpg', T => pics.encode(T, P, P, .88))), line = queue(6);
  let k2 = 0; for (const [, x, y] of inOrder(L)) {
    const x0 = x * size - half, y0 = y * size - half, n0 = `${level}-${x}-${y}`; if (covered(x0, y0, size)) { await drawn.add(level, x, y); continue; } if (!hits(x0, y0, size)) { await old.load([x0 + 1, y0 + 1, x0 + size - 1, y0 + size - 1], 'ink'); await drawn.add(level, x, y, old.inks.get(y * L + x) || undefined); continue; }
    await load(x0, y0, size, 'ink'); const T = new Uint8Array(K * K * 4); let any = false;
    for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) {
      const X = x0 + i * per, Y = y0 + j * per, s4 = (j * K + i) * 4; let left = 1, s0 = 0, s1 = 0, s2 = 0, s3 = 0; for (let k = sheets.length - 1; k >= 0 && left > .002; k--) { const s = sheets[k], w = s.weight ? s.weight(X, Y) : 1; if (w <= 0 || !s.src.ink(X * s.t.s + s.t.tx, Y * s.t.s + s.t.ty, o4)) continue; const f = w * left; s0 += o4[0] * f; s1 += o4[1] * f; s2 += o4[2] * f; s3 += o4[3] * f; left *= 1 - w; }
      const all = 1 - left; if (all < .002) { T[s4] = T[s4 + 1] = T[s4 + 2] = T[s4 + 3] = least; continue; } const g = 32 / per / all; T[s4] = clamp(Math.round(128 + s0 * g), least, 255); T[s4 + 1] = clamp(Math.round(128 + s1 * g), least, 255); T[s4 + 2] = clamp(Math.round(128 + s2 * g), least, 255); T[s4 + 3] = clamp(Math.round(128 + s3 * g), least, 255); if (!any && (T[s4] > least || T[s4 + 1] > least || T[s4 + 2] > least || T[s4 + 3] > least)) any = true;
    }
    const f = `${at}tiles/${n0}.bin`; index[n0] = (index[n0] || 0) & 2; if (any) { files.set(f, await deflate(T)); index[n0] |= 1; } else files.delete(f); await drawn.add(level, x, y, any ? T : undefined); await tell('drawing', ++k2 / L / L);
  }
  k2 = 0; for (const [, x, y] of inOrder(Q)) {
    const x0 = x * wide - half, y0 = y * wide - half, n0 = `${picLevel}-${x}-${y}`; if (covered(x0, y0, wide)) { await seen2.add(picLevel, x, y); continue; } if (!hits(x0, y0, wide)) { await old.load([x0 + 1, y0 + 1, x0 + wide - 1, y0 + wide - 1], 'picture'); await seen2.add(picLevel, x, y, old.shots.get(y * Q + x)?.d); continue; }
    await load(x0, y0, wide, 'picture'); const T = new Uint8ClampedArray(P * P * 4).fill(255);
    for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) {
      const X = x0 + (i + .5) / P * wide, Y = y0 + wide - (j + .5) / P * wide, s4 = (j * P + i) * 4; let left = 1, r = 0, g = 0, e = 0; for (let k = sheets.length - 1; k >= 0 && left > .002; k--) { const s = sheets[k], w = s.weight ? s.weight(X, Y) : 1; if (w <= 0 || !s.src.rgb(X * s.t.s + s.t.tx, Y * s.t.s + s.t.ty, rgb)) continue; const f = w * left; r += rgb[0] * f; g += rgb[1] * f; e += rgb[2] * f; left *= 1 - w; }
      const all = 1 - left; if (left > .998) { T[s4] = 106; T[s4 + 1] = 112; T[s4 + 2] = 106; } else { T[s4] = r / all; T[s4 + 1] = g / all; T[s4 + 2] = e / all; }
    } { const f = `${at}tiles/${n0}.jpg`; files.set(f, null); await line(async () => { files.set(f, await pics.encode(T, P, P, lean ? GOOD[at] : .88)); }); } index[n0] = (index[n0] || 0) | 2; await seen2.add(picLevel, x, y, T); await tell('picture', ++k2 / Q / Q);
  }
  await line.end();
  // the viewer asks for every level from the top, so tiles with nothing of their own are listed too
  for (let l = 0; l < level; l++) for (let y = 0; y < 2 ** l; y++) for (let x = 0; x < 2 ** l; x++) { const s = 2 * half / 2 ** l; if (!covered(x * s - half, y * s - half, s)) index[`${l}-${x}-${y}`] ??= 0; }
  const seen = {}; for (const k of cover) seen[k] = (seen[k] || 0) + 1; files.set(at + 'land.json', toJson({ ...info, format: 1, half, level, picLevel, cell: C, n, base, unit, low, high, hole, cover: true, seen, tiles: index })); return base;
}
