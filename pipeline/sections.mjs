// Large places with laser detail. The region is cut into fixed squares of the world map (see section.mjs). Each is read once, on one of several threads, and its result is kept.
// So a stopped build goes on where it was, a place that grows only needs its new squares, and places that touch share them. The raw laser files are deleted once nobody needs them.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { Worker } from 'node:worker_threads';
import { scansAt } from './coverage.mjs';
import { inside, regionOf, tileX, tileY } from './region.mjs';
import { cornersOf, squareOf, unpackGround, Z } from './section.mjs';

export const EDITION = 2; // counts up when sections have to be read again because the way of reading them got better
const MEMORY = 650; // MB that one thread needs at most
export const workersFor = (free = os.freemem()) => Math.max(1, Math.min(+process.env.SECTIONS || 5, os.cpus().length - 2, Math.floor(free / 1048576 * .6 / MEMORY)));
// 15 points on each m² read the same houses and roofs as six times as many: in one test both missed the scan by 29 cm and found 281 houses. The rest of the download is spared.
export const POINTS = 15, pointsOf = job => Math.min(job.points || POINTS, POINTS);
const keyOf = (job, x, y) => `sections/${EDITION}-${crypto.createHash('sha1').update(JSON.stringify([job.cell || .5, pointsOf(job), job.first || '', job.imagery === 'satellite'])).digest('hex').slice(0, 8)}/${Z}_${x}_${y}.bin`;

// The squares that any of the shapes touches
export function sectionsOf(G) {
  const [w, s] = G.geo(-G.HALF, -G.HALF), [e, n] = G.geo(G.HALF, G.HALF), shapes = G.square ? [[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * G.HALF, b * G.HALF])] : G.shapes || [G.shape], out = [];
  const cross = (p, q, a, b) => { const o = (u, v, t) => Math.sign((v[0] - u[0]) * (t[1] - u[1]) - (v[1] - u[1]) * (t[0] - u[0])); return o(p, q, a) !== o(p, q, b) && o(a, b, p) !== o(a, b, q); };
  for (let y = Math.floor(tileY(n, Z)); y <= Math.floor(tileY(s, Z)); y++) for (let x = Math.floor(tileX(w, Z)); x <= Math.floor(tileX(e, Z)); x++) { const c = cornersOf(x, y).map(G.local), edge = (p, i) => [p[i], p[(i + 1) % p.length]]; if (shapes.some(p => p.some(q => inside(...q, c)) || c.some(q => inside(...q, p)) || p.some((_, i) => c.some((_, j) => cross(...edge(p, i), ...edge(c, j)))))) out.push([x, y]); }
  return out;
}
const read = async file => { const b = await fs.readFile(file).catch(() => null); if (!b) return null; try { const n = b.readUInt32LE(0), head = JSON.parse(zlib.inflateSync(b.subarray(4, 4 + n))); return { head, ground: b.subarray(4 + n) }; } catch { return null; } };
// Which squares are there already: { all, have, todo }
export async function stateOf(net, G, job) { const all = sectionsOf(G), have = [], todo = []; for (const t of all) (await net.has(keyOf(job, ...t)) ? have : todo).push(t); return { all, have, todo }; }

// index: the list of laser scans (web/coverage/us-lidar.json), already read. Answers everything that stands in the region, in the metres of G, and height(x, y) of the bare ground above the sea.
export async function readSections({ net, G, job, index, say, at }) {
  // shapes that are to be read again from scratch. Squares they share with other shapes are read again as well.
  for (const i of job.reread || []) if (job.outlines?.[i]) for (const t of sectionsOf(regionOf(job.outlines[i]))) await fs.rm(path.join(net.folder, keyOf(job, ...t)), { force: true });
  const { all, have, todo } = await stateOf(net, G, job), file = t => path.join(net.folder, keyOf(job, ...t)), key = t => t.join('/'), done = new Set(have.map(key)), files = new Map(), failed = []; let finished = 0, gone = 0, bytes = 0; const began = performance.now(), going = new Map();
  say(`Laser detail in ${all.length} sections${have.length ? `; ${have.length} are there already` : ''}`); const middle = all.reduce((s, t) => [s[0] + t[0] / all.length, s[1] + t[1] / all.length], [0, 0]); todo.sort((a, b) => Math.hypot(a[0] - middle[0], a[1] - middle[1]) - Math.hypot(b[0] - middle[0], b[1] - middle[1]));
  const tick = () => { const part = [...going.values()].reduce((a, b) => a + b, 0); at((finished + part) / (todo.length || 1), `${have.length + finished} of ${all.length} sections, ${(bytes / 1e6).toFixed(0)} MB`); };
  if (todo.length) {
    const list = todo.slice(), workers = [], count = Math.min(workersFor(), todo.length);
    // a raw file may go when all squares that use it, and all their neighbours, are done
    const sweep = async () => { for (const [f, users] of files) if (users.every(([x, y]) => { for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (todo.some(t => t[0] === x + a && t[1] === y + b) && !done.has(`${x + a}/${y + b}`)) return false; return true; })) { files.delete(f); await fs.rm(path.join(net.folder, f), { force: true }).then(() => gone++, () => {}); } };
    try {
      await Promise.all(Array.from({ length: count }, () => new Promise((ok, no) => {
        const w = new Worker(new URL('./section.mjs', import.meta.url), { workerData: { sections: net.folder } }); workers.push(w); let now = null, tries = 0;
        const next = () => { now = list.shift(); tries = 0; if (!now) return ok(); ask(); }, ask = () => { const S = squareOf(...now); w.postMessage({ x: now[0], y: now[1], scans: index ? scansAt(index, S, S.HALF) : [], job: { cell: job.cell, points: pointsOf(job), first: job.first, imagery: job.imagery, buildings: job.buildings, trees: job.trees, cars: job.cars } }); };
        w.on('error', no); w.on('message', async m => { try {
          if (m.away !== undefined) return net.onAway(m.away); if (m.at !== undefined) { going.set(key(now), m.at); return tick(); } if (m.error) { if (m.offline) throw Object.assign(new Error(m.error), { offline: true }); if (tries++ < 1) return ask(); failed.push(now); say(`One section has no laser detail. ${m.error}`, 'warning'); }
          else { const { files: f = [], head = { none: true }, ground = new Uint8Array() } = m.done.none ? {} : m.done, text = zlib.deflateSync(JSON.stringify(head)), size = Buffer.alloc(4); size.writeUInt32LE(text.length); const to = file(now); await fs.mkdir(path.dirname(to), { recursive: true }); await fs.writeFile(to + '.part', Buffer.concat([size, text, ground])); await fs.rename(to + '.part', to); bytes += m.bytes; net.add(m.bytes, 0, 0); for (const q of f) (files.get(q) || files.set(q, []).get(q)).push(now); }
          done.add(key(now)); going.delete(key(now)); finished++; tick(); await sweep(); next();
        } catch (e) { no(e); } }); next();
      })));
    } finally { for (const w of workers) w.removeAllListeners(), w.terminate(); }
  }
  // ---------- put together
  const squares = new Map(), houses = [], trees = [], cars = [], scans = new Map(), seen = new Set(), errors = [], right = []; let imagery = null, points = 0, empty = 0;
  for (const t of all) {
    const r = await read(file(t)); if (!r || r.head.none) { empty++; continue; } const { head } = r, K = G.k / head.k, ax = (head.cx - G.cx) * G.k, ay = (head.cy - G.cy) * G.k, to = (x, y) => [+(ax + x * K).toFixed(2), +(ay + y * K).toFixed(2)]; squares.set(key(t), { head, z: unpackGround(head, r.ground) }); points += head.points; imagery = imagery === 'satellite' || !imagery ? head.imagery : imagery; for (const s of head.scans) scans.set(s.id, s); if (head.roofError) errors.push(head.roofError); if (head.learned) right.push(head.learned.right);
    for (const h of head.houses) { if (seen.has(h.id)) continue; const p = h.p.map(q => to(...q)), m = p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]); if (!G.built(...m)) continue; seen.add(h.id); const f = { ...h.roof }; if (f.nx !== undefined) f.v0 = +(f.v0 * K + f.nx * ax + f.ny * ay).toFixed(3); for (const z of ['z', 'r']) if (f[z] !== undefined) f[z] += head.base; if (f.rings) f.rings = f.rings.map(([z, k]) => [z + head.base, k]); if (f.c) f.c = to(...f.c); houses.push({ ...h, p, g: h.g + head.base, roof: f }); }
    for (const [from, into] of [[head.trees, trees], [head.cars, cars]]) for (const o of from) { const [x, y] = to(o.x, o.y); if (G.built(x, y)) into.push({ ...o, x, y }); }
  }
  const find = (x, y) => { const [lon, lat] = G.geo(x, y); return squares.get(`${Math.floor(tileX(lon, Z))}/${Math.floor(tileY(lat, Z))}`); };
  // Neighbours overlap, and their ground differs by a few centimetres. Over 14 m across a border one passes into the other.
  const EASE = [-7, -5, -3, -1, 1, 3, 5, 7], height = (x, y) => { const q = find(x, y), c = [[-7, -7], [7, -7], [7, 7], [-7, 7]].map(([a, b]) => find(x + a, y + b)); if (!q || c.every(o => o === q)) return q ? from(q, x, y) : NaN; let n = 0, t = 0; const known = new Map(); for (const b of EASE) for (const a of EASE) { const o = find(x + a, y + b); if (!o) continue; if (!known.has(o)) known.set(o, from(o, x, y)); n++; t += known.get(o); } return t / n; };
  const from = ({ head: h, z }, x, y) => { const n = h.ground.n, u = Math.min(n - 1.001, Math.max(0, (((x / G.k + G.cx) - h.cx) * h.k + h.half) / h.ground.step)), v = Math.min(n - 1.001, Math.max(0, (((y / G.k + G.cy) - h.cy) * h.k + h.half) / h.ground.step)), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * n + i; return (z[o] * (1 - a) + z[o + 1] * a) * (1 - b) + (z[o + n] * (1 - a) + z[o + n + 1] * a) * b + h.base; };
  const mid = l => l.length ? l.sort((a, b) => a - b)[l.length >> 1] : null; if (!squares.size) return null;
  say(`${houses.length.toLocaleString('en')} houses, ${trees.length.toLocaleString('en')} trees and ${cars.length.toLocaleString('en')} parked cars from ${squares.size} sections`); if (empty) say(`${empty} of ${all.length} sections have no laser scan and are built from world-wide data`, 'warning');
  return { height, has: (x, y) => !!find(x, y), houses, trees, cars, scans: [...scans.values()], imagery, points, sections: all.map(key), bare: empty, fresh: todo.length, roofError: mid(errors), right: mid(right), deleted: gone, seconds: (performance.now() - began) / 1000 };
}
