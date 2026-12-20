// Brooks and ditches that the map draws as a single line. Nobody gives them a height: the line was painted on whatever the ground did there, so the water climbed banks and lay over slopes.
// Here each gets a bed. Across the water lies level, along it the water only ever falls, and it lies below the lowest ground on either side, so the banks always stand above it.
// Under streets and houses the ground stays as it is: there the water runs through a pipe.
import { clamp } from '../core/util.js';

const T = 64, M = 256, DEEP = .12, MOST = 3, BANK = 5, SLOPE = .55; // quads along a tile; pixels of its drawing; metres below the lowest ground; the deepest cut, where a bank stands in the way; how wide and how steep the banks are
// land: from loadLand, whose heights G change. inkOf(level, x, y): the drawing of water of a tile or null. covered(x, y): below a street or a house.
// Answers, for the workers that shape the tiles, { at, raw }: the points that changed and their stored heights, and wet and pipe: where the water is seen and where it runs below; or null
export async function digBrooks(land, inkOf, covered) {
  const { G, N, C, HALF, level, tiles, wet, unit } = land; if (C > 3 || !tiles) return null; // on coarser land a brook is narrower than the distance between two points
  // which of the finest tiles hold water is read off the coarse ones first. 80: up to a pixel and a half beside the water, as a brook can be narrower than their pixels
  const top = Math.min(level, 2), down = 2 ** (level - top), jobs = []; for (let y = 0; y < 2 ** top; y++) for (let x = 0; x < 2 ** top; x++) if (tiles[`${top}-${x}-${y}`] & 1) jobs.push(inkOf(top, x, y).then(a => { const some = new Set(); if (a) for (let o = 0; o < (M + 1) ** 2; o++) if (a[o * 4] > 80) { const i = o % (M + 1), j = o / (M + 1) | 0; for (const e of [-1, 1]) for (const f of [-1, 1]) some.add(clamp((j + f) * down / M | 0, 0, down - 1) * down + clamp((i + e) * down / M | 0, 0, down - 1)); } return [...some].map(k => [x * down + k % down, y * down + (k / down | 0)]); }));
  const bed = new Uint8Array(N * N), metre = C * T / M / 32, list = [], lake = (i, j) => { for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (wet[clamp(j + b, 0, N - 1) * N + clamp(i + a, 0, N - 1)]) return true; return false; };
  await Promise.all((await Promise.all(jobs)).flat().filter(([x, y]) => tiles[`${level}-${x}-${y}`] & 1).map(async ([x, y]) => { const a = await inkOf(level, x, y); if (a) for (let j = 0; j <= T; j++) for (let i = 0; i <= T; i++) if ((a[(j * 4 * (M + 1) + i * 4) * 4] - 128) * metre > -.75 * C) { const X = x * T + i, Y = y * T + j, o = Y * N + X; if (!bed[o] && !lake(X, Y)) { bed[o] = 1; list.push(o); } } }));
  if (!list.length) return null; list.sort((a, b) => a - b); // the order in which tiles arrive must not matter
  const around = function* (o) { const i = o % N, j = o / N | 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if ((a || b) && i + a >= 0 && j + b >= 0 && i + a < N && j + b < N) yield o + b * N + a; }, d = new Int32Array(N * N).fill(-1);
  const walk = from => { const order = [from]; d[from] = 0; for (let k = 0; k < order.length; k++) for (const q of around(order[k])) if (bed[q] && d[q] < 0) { d[q] = d[order[k]] + 1; order.push(q); } return order; }, clear = l => { for (const o of l) d[o] = -1; };
  const Z = new Map(), seen = new Uint8Array(N * N), group = new Int32Array(N * N).fill(-1);
  for (const start of list) {
    if (seen[start]) continue; let part = walk(start); for (const o of part) seen[o] = 1; if (part.length < 4) { for (const o of part) bed[o] = 0; clear(part); continue; }
    // one end of the brook, then the other; the lower one is where the water goes
    const low = l => l.reduce((m, o) => Math.min(m, G[o]), 1e9), a = part.at(-1); clear(part); part = walk(a); const b = part.at(-1), zb = low(part.slice(-9)), za = low(part.slice(0, 9)); if (zb < za) { clear(part); part = walk(b); }
    // pieces across the brook, one behind the other from the outlet up
    const pieces = []; for (const o of part) { if (group[o] >= 0) continue; const bin = d[o] / 3 | 0, k = pieces.length, all = [o]; group[o] = k; for (let i = 0; i < all.length; i++) for (const q of around(all[i])) if (bed[q] && group[q] < 0 && (d[q] / 3 | 0) === bin) { group[q] = k; all.push(q); } const open = all.filter(q => !covered(q % N * C - HALF, (q / N | 0) * C - HALF)).map(q => G[q]).sort((x, y) => x - y), z = open.length ? open[open.length * .1 | 0] - DEEP : 1e9; pieces.push({ bin, all, open: z, z }); }
    for (const p of [...pieces].sort((x, y) => y.bin - x.bin)) for (const o of p.all) for (const q of around(o)) if (bed[q]) { const e = pieces[group[q]]; if (e.bin === p.bin - 1 && p.z < e.z) e.z = Math.max(p.z, e.open < 1e8 ? e.open - MOST : -1e9); }
    for (const p of pieces) for (const o of p.all) Z.set(o, p.z < 1e8 ? p.z : G[o]);
    for (let k = 0; k < 8; k++) { const next = part.map(o => { let s = Z.get(o), n = 1; for (const q of around(o)) if (bed[q]) { s += Z.get(q); n++; } return s / n; }); part.forEach((o, i) => Z.set(o, next[i])); } // steps between the pieces become a slope
    clear(part); for (const o of part) group[o] = -1;
  }
  const at = [], raw = [], lift = land.base - land.sea, put = (o, z) => { const r = clamp(Math.round((z - lift) / unit), 0, 65535); G[o] = r * unit + lift; at.push(o); raw.push(r); }, brook = new Uint8Array(N * N), rim = new Map();
  for (const [o, z] of Z) { if (covered(o % N * C - HALF, (o / N | 0) * C - HALF)) continue; put(o, z); brook[o] = 1; for (const q of around(o)) if (!bed[q]) rim.set(q, Math.max(rim.get(q) ?? -1e9, z + .06)); }
  // the banks: just above the water beside it, and from there no steeper than grass holds
  let edge = rim; const done = new Set([...Z.keys(), ...rim.keys()]); for (let k = 1; k <= Math.ceil(BANK / C) && edge.size; k++) {
    const next = new Map(); for (const [o, z] of edge) { if (covered(o % N * C - HALF, (o / N | 0) * C - HALF)) continue; const most = z + (k - .6) * C * SLOPE; if (G[o] < z && k === 1) put(o, z); else if (G[o] > most) put(o, most); else if (k > 1) continue; for (const q of around(o)) if (!done.has(q)) next.set(q, Math.min(next.get(q) ?? 1e9, z)); }
    for (const q of next.keys()) done.add(q); edge = next;
  }
  land.brook = brook; return land.bed = { at: Uint32Array.from(at), raw: Uint16Array.from(raw), wet: Uint32Array.from([...Z.keys()].filter(o => brook[o])), pipe: Uint32Array.from([...Z.keys()].filter(o => !brook[o])) };
}
