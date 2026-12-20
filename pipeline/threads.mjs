// Shares heavy work out over the processor's cores. Two cores stay free: one for the window and its 3D view, one for the rest of the computer.
import os from 'node:os';
import { Worker } from 'node:worker_threads';
import { branch } from './tiler.mjs';
import { reader } from './mosaic.mjs';
import { unpack } from './scan.mjs';

export const threads = Math.max(1, Math.min(+process.env.THREADS || 5, os.cpus().length - 2));

let free = Promise.resolve(); // one piece of heavy work at a time, so that two do not ask for twice the threads and memory
export const cutTiles = o => { const mine = free.then(() => cut(o)); free = mine.catch(() => {}); return mine; };
// Cuts land into tiles. ink: areas and lines of the map. picture: what mosaic.mjs read, shared between the threads without copying. out(file, data). at(done, all)
async function cut({ ink, level, picLevel, half, hole, picture, out, index, at, count = threads }) {
  const W = 2 ** level, size = 2 * half / W, cells = new Map(), square = v => Math.max(0, Math.min(W - 1, Math.floor((v + half) / size))), total = W * W, o = { level, picLevel, half, hole, picture }; let done = 0, waiting = [];
  for (const [k, list] of [['a', ink.areas], ['l', ink.lines]]) for (const v of list) for (let j = square(v.box[1] - 24); j <= square(v.box[3] + 24); j++) for (let i = square(v.box[0] - 24); i <= square(v.box[2] + 24); i++) { const c = j * W + i; (cells.get(c) || cells.set(c, { a: [], l: [] }).get(c))[k].push(v); }
  const tick = async () => { if (++done % 8 === 0) { at(done, total); await new Promise(r => setImmediate(r)); } }, write = (name, kind, data) => { index[name] = (index[name] || 0) + (kind === '.bin' ? 1 : kind ? 2 : 0); if (data) waiting.push(out(name + kind, data)); }, given = new Map();
  const own = { ...o, cells, at: reader(picture) }, top = Math.min(level, 2);
  if (count > 1 && level > 2) {
    const jobs = []; for (let y = 0; y < 2 ** top; y++) for (let x = 0; x < 2 ** top; x++) jobs.push([x, y]); const k = 2 ** (level - top), todo = jobs.slice(), workers = [];
    try {
      await Promise.all(Array.from({ length: Math.min(count, jobs.length) }, () => new Promise((ok, no) => {
        const w = new Worker(new URL('./tiler.mjs', import.meta.url), { workerData: { cut: o }, resourceLimits: { maxYoungGenerationSizeMb: 24 } }); workers.push(w); let now = null; w.on('error', no); w.on('exit', c => c && no(new Error(`A thread ended (${c})`)));
        const next = () => { now = todo.shift(); if (!now) return ok(); const part = new Map(); for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) { const c = (now[1] * k + b) * W + now[0] * k + a; if (cells.has(c)) part.set(c, cells.get(c)); } w.postMessage({ l: top, x: now[0], y: now[1], cells: part }); };
        w.on('message', m => { if (m.tick) { if (++done % 8 === 0) at(done, total); } else if (m.error) no(new Error(m.error)); else if (m.done) { given.set(`${top}-${now[0]}-${now[1]}`, m.done); next(); } else write(m.name, m.kind, m.data); }); next();
      })));
    } catch (e) { if (process.env.STRICT) throw e; given.clear(); for (const n of Object.keys(index)) delete index[n]; done = 0; } // without threads the same work is done here, only slower
    finally { for (const w of workers) w.removeAllListeners(), w.terminate(); }
  }
  await branch(own, 0, 0, 0, async (n, k, d) => write(n, k, d), tick, given); await Promise.all(waiting); at(total, total);
}

// Unpacks tiles of laser scans on several threads and hands their points on in the order of the list, so that the result is always the same.
// get(tile): the file or null. box: only points inside it, in the metres of the file. take(tile): answers the function that receives the points. after(tile, points read)
export async function unpackEach(list, get, box, take, after, count = threads) {
  const workers = [], idle = [], wish = []; let broken = count < 2 || list.length < 3;
  const start = () => { const w = new Worker(new URL('./unpacker.mjs', import.meta.url)); workers.push(w); w.on('error', e => { broken = true; w.now?.no(e); }); w.on('message', m => { const j = w.now; w.now = null; const n = wish.shift(); n ? n(w) : idle.push(w); m.error ? j.no(new Error(m.error)) : j.ok(m); }); return w; };
  const worker = () => idle.length ? idle.pop() : workers.length < count ? start() : new Promise(ok => wish.push(ok));
  const work = async t => { const f = await get(t); if (!f || broken) return f && { f }; const w = await worker(); try { return await new Promise((ok, no) => { w.now = { ok, no }; w.postMessage({ file: f, box }); }); } catch (e) { if (process.env.STRICT) throw e; return { f }; } };
  try {
    const going = []; let next = 0; for (const t of list) {
      while (next < list.length && going.length < count + 2) { const p = work(list[next++]); p.catch(() => {}); going.push(p); } const r = await going.shift(), put = take(t); let read = 0;
      if (r?.f) read = await unpack(r.f, put); else if (r) { read = r.read; const { xyz, marks } = r; if (r.n) { const { S, O } = r.form; for (let i = 0; i < r.n * 3; i += 3) put(xyz[i] * S[0] + O[0], xyz[i + 1] * S[1] + O[1], xyz[i + 2] * S[2] + O[2], marks[i], marks[i + 1], marks[i + 2]); } } after(t, read); await null;
    }
  } finally { for (const w of workers) w.removeAllListeners(), w.terminate(); }
}
