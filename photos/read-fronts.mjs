// Reads the real fronts of houses out of 360-degree street photos (photo-round.mjs): cuts every front out of its best photos, flattens it, and lets an open AI model
// that runs on this computer (find-parts.mjs) mark windows, doors, garage doors and steps. Writes data/round/<house>-<n>.jpg and data/round/found.json; merge-fronts.mjs makes one plan per house of it.
//   node photos/read-fronts.mjs [only streets with this name]
// Kept light, so that the computer stays usable: first all the cutting, then the model that finds things, each in a process of its own that starts afresh after a few houses. It can be stopped at any time and goes on where it was.
import fs from 'node:fs'; import os from 'node:os';
import { env, RawImage } from '@huggingface/transformers';
import { allFronts, ground, project } from './photo-pose.mjs';
import { couldSee, wallLine } from './facade-measure.mjs';
import { placeByCloud, placeByTag, revive } from './photo-cloud.mjs';
import { nudged, settle } from './photo-skyline.mjs';
import { meta, WORK } from './photo-paths.mjs';
import { chooseRound, detail, listRound } from './photo-round.mjs';
import { get } from './street-photos.mjs';
import { label } from './photo-labels.mjs';
import { quiet } from './quiet.mjs';
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
env.cacheDir = process.env.TERRASCAPE_MODELS || 'data/models'; os.setPriority(os.constants.priority.PRIORITY_LOW);

export const PIX = .025, OVER = 1; // metres per pixel of a flattened front, metres shown beyond each end of it
const NEAR = +process.env.FRONTS_NEAR || 0; /* metres: only fronts this close to the middle of the place, for a quick look */
const STEP = process.env.FRONTS_STEP, MOST = STEP === 'find' ? 3300 : 1000, FREE = STEP === 'find' ? 1500 : 2500; // MB: what a process may use (the model that finds things takes 2700 by itself), and what has to stay free for everything else
/* while the model reads, what it has read is put together (merge-fronts.mjs) every 20 minutes, so that the place gets better as it goes and not only at the end */
if (!STEP) { let merged = Date.now(); for (const step of ['cut', 'find']) for (let code = 3, tries = 0; code; ) { const r = spawnSync(process.execPath, ['--max-old-space-size=512', ...process.argv.slice(1)], { stdio: 'inherit', windowsHide: true, env: { ...process.env, FRONTS_STEP: step } }); code = r.status; if (code && code !== 3 && ++tries > 2) process.exit(1); if (step === 'find' && code === 3 && Date.now() - merged > (+process.env.FRONTS_MERGE_EVERY || 20) * 60000) { spawnSync(process.execPath, ['--max-old-space-size=1024', fileURLToPath(new URL('./merge-fronts.mjs', import.meta.url))], { stdio: 'ignore', windowsHide: true }); merged = Date.now(); console.log('PROGRESS merge-early 1 1'); } } process.exit(0); }
let most = 0; const memory = () => { const m = process.memoryUsage.rss() / 1048576; most = Math.max(most, m); return m; }, rest = async (held = 0, leave) => { let told = false; while (os.freemem() / 1048576 < FREE - held) { leave?.(); if (!told) log('waiting: other programs need the memory'); told = true; await new Promise(r => setTimeout(r, 5000)); } }, again = n => { if (n >= 8 || memory() > MOST) { log(`starting afresh after ${n} fronts, ${Math.round(most)} MB at most`); process.exit(3); } }; // waits while memory is short
const VIEWS = 4, log = t => console.log(new Date().toTimeString().slice(0, 8), t), only = process.argv[2] ? new RegExp(process.argv[2]) : /(?:)/;
const M = meta(), P = await detail(chooseRound(await listRound(M, log), M).photos, log), file = WORK + 'photos/round-poses.json', out = WORK + 'round/'; fs.mkdirSync(out, { recursive: true });
let poses; try { poses = revive(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { poses = { ...(await placeByCloud(P.filter(p => p.source !== 'Panoramax'), M, log)).poses, ...placeByTag(P.filter(p => p.source === 'Panoramax'), M) }; fs.writeFileSync(file, JSON.stringify(poses, (k, v) => k === 'pose' ? undefined : v)); }
// nudged into place by their skyline (photo-skyline.mjs); a photo whose skyline still does not fit is not used
let fix = {}; try { fix = JSON.parse(fs.readFileSync(WORK + 'photos/round-nudges.json', 'utf8')); } catch { log('the photos have not been lined up by their skyline yet: run photo-skyline.mjs first'); } for (const [id, f] of Object.entries(settle(poses, fix))) { poses[id].pose = nudged(poses[id].pose, f); poses[id].sky = f.out ? 9 : f.after; }
let found = {}; try { found = JSON.parse(fs.readFileSync(out + 'found.json', 'utf8')); } catch { /* first time */ }

// photos stay in memory while the houses near them are read
const pictures = new Map(), picture = async p => { if (pictures.has(p.id)) return pictures.get(p.id); const f = `${WORK}photos/${p.id}.jpg`; if (!fs.existsSync(f)) fs.writeFileSync(f, await get(p.url, 'bytes')); const im = (await RawImage.read(f)).rgb(); pictures.set(p.id, im); if (pictures.size > 2) pictures.delete(pictures.keys().next().value); return im; };
const list = allFronts().map(f => ({ ...f, w: wallLine(f.h, f.w) })).filter(f => only.test(f.h.st || '') && (!NEAR || Math.hypot((f.w.p[0] + f.w.q[0]) / 2, (f.w.p[1] + f.w.q[1]) / 2) < NEAR)).sort((a, b) => Math.round(a.w.p[0] / 40) - Math.round(b.w.p[0] / 40) || a.w.p[1] - b.w.p[1]);
const save = () => fs.writeFileSync(out + 'found.json', JSON.stringify(found));
if (STEP === 'find') {
  // the model takes much memory: it is loaded only when the computer is free, and goes when it no longer is
  const go = () => { log('the model makes room and comes back when the computer is free'); process.exit(3); }; await rest(-2700); await quiet(log); let READER = { qwen: 'qwen3-vl', standin: 'standin' }[process.env.FRONTS_READER] || 'grounding-dino', { findParts } = await import(READER !== 'grounding-dino' ? './find-parts-vl.mjs' : './find-parts.mjs'), fresh = v => !v.boxes || (v.by || 'grounding-dino') !== READER; /* read again with the reader now chosen */ let n = 0; const todo = Object.entries(found).filter(([, f]) => f.views.some(fresh)); const total = Object.values(found).filter(f => f.views.length).length; log(`${todo.length} fronts to search`);
  for (const [id, f] of todo) { if (n) { await rest(700, go); await quiet(log, go); } for (const [i, v] of f.views.entries()) if (fresh(v)) { let got; try { got = await findParts((await RawImage.read(`${out}${id}-${i}.jpg`)).rgb()); } catch (e) { if (!e.unable) throw e; log(`${e.message}. The standard reader goes on`); console.log('READER standard'); READER = 'grounding-dino'; ({ findParts } = await import('./find-parts.mjs')); if (!fresh(v)) continue; got = await findParts((await RawImage.read(`${out}${id}-${i}.jpg`)).rgb()); } /* the better reader could not: the standard one */ v.by = READER; v.boxes = got.map(q => ({ k: q.k, s: +q.s.toFixed(2), b: q.b.map((e, j) => +(e * v.pix - (j % 2 ? 0 : OVER)).toFixed(2)) })); } save(); console.log(`PROGRESS find ${total - todo.length + n + 1} ${total}`); again(++n); } // metres: from the left end of the front, and down from `top`
  log(`finished, ${Math.round(memory() && most)} MB at most`); process.exit(0);
}
let done = 0; for (const [n, { id, of, h, k, w }] of list.entries()) {
  if (found[id]) continue; await rest(); const v = [];
  for (const p of P) { const q = poses[p.id]; if (!q || q.rival < .02 || q.up < .7 || q.up > 4 || q.sky > .62 || q.tag && q.sky === undefined) continue; /* a photo placed by its tag alone must have been lined up by its skyline */ const s = couldSee(h, k, w, q.pose, p.width, p.height); if (s && s.share >= .4 && s.scale > 15) v.push({ p, q, s, side: Math.sign((q.pose.x - (w.p[0] + w.q[0]) / 2) * (w.q[0] - w.p[0]) + (q.pose.y - (w.p[1] + w.q[1]) / 2) * (w.q[1] - w.p[1])), w: s.share * s.facing * Math.min(1, s.scale / 45) * (1.1 - (q.sky ?? .6)) }); }
  // different drives, and from the left as well as from the right: one sees past the tree that stands in the way of the other
  v.sort((a, b) => b.w - a.w); const drives = new Set(), take = []; for (const side of [1, -1, 0, 0, 0, 0, 0]) { const x = v.find(x => (!side || x.side === side) && !drives.has(x.p.cluster)); if (x && take.length < VIEWS) { drives.add(x.p.cluster); take.push(x); } }
  const z0 = Math.min(ground(...w.p), ground(...w.q)) - .8, top = Math.max(h.roof.z, h.high) + 1.5, W = Math.round((w.L + 2 * OVER) / PIX), H = Math.round((top - z0) / PIX), ux = (w.q[0] - w.p[0]) / w.L, uy = (w.q[1] - w.p[1]) / w.L, views = [];
  for (const [i, x] of take.entries()) try {
    const im = await picture(x.p), d = new Uint8ClampedArray(W * H * 3), light = new Uint32Array(256); for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) { const u = X * PIX - OVER, q = project(x.q.pose, w.p[0] + ux * u, w.p[1] + uy * u, top - y * PIX); if (!q) continue; const a = Math.min(im.width - 1, Math.max(0, (q[0] + .5) * im.width | 0)), b = Math.min(im.height - 1, Math.max(0, im.height / 2 - q[1] * im.width | 0)), o = (b * im.width + a) * 3, t = (y * W + X) * 3; for (let c = 0; c < 3; c++) d[t + c] = im.data[o + c]; if (y > H * .3) light[im.data[o + 1]]++; }
    // a front in the shade is brightened, so that the model can make out its windows. The lightness before that is kept, for the colours
    let sum = 0, mid = 0; const half = light.reduce((a, b) => a + b, 0) / 2; while (mid < 255 && sum < half) sum += light[mid++]; const g = mid < 90 ? Math.log(105 / 255) / Math.log(Math.max(8, mid) / 255) : 1, bright = new Uint8ClampedArray(d.length); for (let t = 0; t < d.length; t++) bright[t] = 255 * (d[t] / 255) ** g;
    const name = `${out}${id}-${i}`, image = new RawImage(bright, W, H, 3), scale = Math.min(1, 1000 / Math.max(W, H)), small = await image.resize(Math.round(W * scale), Math.round(H * scale)); fs.rmSync(name + '.lab', { force: true }); await small.save(name + '.jpg'); await label(name + '.jpg');
    views.push({ photo: x.p.id, source: x.p.source || 'Mapillary', licence: x.p.licence, author: x.p.author, year: x.p.year, page: x.p.page, drive: x.p.cluster, mid, gamma: +g.toFixed(2), share: +x.s.share.toFixed(2), scale: Math.round(x.s.scale), far: Math.round(x.s.far), facing: +x.s.facing.toFixed(2), rival: +x.q.rival.toFixed(3), sky: x.q.sky === undefined ? undefined : +x.q.sky.toFixed(3), side: x.side, pix: +(PIX / scale).toFixed(5) });
  } catch (e) { log(`${h.no || h.id}: ${e.message}`); }
  found[id] = { of, p: w.p, q: w.q, eave: +h.roof.z.toFixed(2), no: h.no, st: h.st, L: +w.L.toFixed(2), top: +top.toFixed(2), z0: +z0.toFixed(2), out: +w.out.toFixed(2), views }; save(); if (n % 5 === 0) console.log(`PROGRESS cut ${n + 1} ${list.length}`); again(++done); if (n % 10 === 9 || only.source !== '(?:)' && n < 3) log(`${n + 1} of ${list.length} fronts`);
}
log(`cutting finished, ${Math.round(memory() && most)} MB at most`); process.exit(0);
