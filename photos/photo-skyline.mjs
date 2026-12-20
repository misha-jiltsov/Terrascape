// Nudges a 360-degree street photo into place by its skyline. The points Mapillary gives for a drive lie on the walls, so they say how far away the houses are,
// but a row of equal walls looks the same a metre further along the street. Roofs do not: where one house ends and a higher one starts, the skyline has a step, and the laser scan knows where that step is.
//   node photos/photo-skyline.mjs           nudges every placed photo, writes data/photos/round-nudges.json
import fs from 'node:fs'; import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { RawImage } from '@huggingface/transformers';
import { C, foot, HALF, N, RAD, S } from './photo-pose.mjs';
import { WORK } from './photo-paths.mjs';

// The photo's skyline: [{ a, e, k }] a: direction in the photo, e: angle above its middle, k: 'house' where a smooth wall or roof meets the sky there, 'free' where leaves or anything else do
// (then only this is known: no house can be higher there). Found from colour alone: the sky is smooth from the top down, until something else begins. Compared with the labels of an AI model on 21 photos
// it is within 1.5 degrees in about nine of ten directions, and 200 times as fast.
export function skylineOf(im) {
  const W = 1440, H = 720, d = im.data, o = [], px = new Float32Array(W * H * 3), fx = im.width / W, fy = im.height / H, n = Math.max(1, fx | 0);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let r = 0, g = 0, b = 0, c = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = (((y * fy | 0) + j) * im.width + (x * fx | 0) + i) * 3; r += d[q]; g += d[q + 1]; b += d[q + 2]; c++; } const t = (y * W + x) * 3; px[t] = r / c; px[t + 1] = g / c; px[t + 2] = b / c; }
  for (let x = 0; x < W; x += 2) {
    const at = y => (y * W + x) * 3; let y = H * .1 | 0, s = [0, 1, 2].map(c => px[at(y) + c]), miss = 0, end = -1;
    for (; y < H * .56; y++) {
      const t = at(y), L = (px[t] + px[t + 1] + px[t + 2]) / 3, l = (s[0] + s[1] + s[2]) / 3, diff = Math.abs(L - l) + Math.abs((px[t] - px[t + 2]) - (s[0] - s[2])) * .7, q = at(y - 2), edge = Math.abs(px[q] - px[t]) + Math.abs(px[q + 1] - px[t + 1]) + Math.abs(px[q + 2] - px[t + 2]);
      if (diff < 26 && (px[t + 2] >= px[t] - 6 || L > 200) && L > 70 && (miss ? diff < 16 : edge < 75)) { end = y; miss = 0; for (let c = 0; c < 3; c++) s[c] += (px[t + c] - s[c]) * .15; continue; } if (++miss <= 7) continue; // a wire is thinner than this
      // the edge of a cloud, or of a roof? Below a cloud's edge there is more smooth sky
      let calm = 0; for (let k = y + 1; k < y + 26 && k < H * .55; k++) { const q = at(k), p = at(k - 1), side = (k * W + (x + W - 4) % W) * 3; if (Math.abs(px[q] - px[p]) + Math.abs(px[q + 1] - px[p + 1]) + Math.abs(px[q + 2] - px[p + 2]) < 12 && Math.abs(px[q + 1] - px[side + 1]) < 9 && px[q + 2] >= px[q] - 4 && (px[q] + px[q + 1] + px[q + 2]) / 3 > 90) calm++; }
      if (calm < 22) break; y++; s = [0, 1, 2].map(c => px[at(y) + c]); miss = 0;
    }
    if (end < H * .13 || miss < 7) continue; let green = 0, rough = 0, m = 0; for (let k = end + 3; k < end + 15 && k < H; k++) { const t = at(k); green += (2 * px[t + 1] - px[t] - px[t + 2]) / (px[t] + px[t + 1] + px[t + 2] + 30); rough += Math.abs(px[t + 1] - px[at(k - 1) + 1]); m++; } o.push({ a: ((x + 1) / W - .5) * 2 * Math.PI, e: (.5 - (end + 1) / H) * Math.PI, k: green / m < .03 && rough / m < 16 ? 'house' : 'free' });
  }
  return o;
}

// how steeply the houses of the scan rise in one direction, and whether a roof close by makes it
export function roofs(x, y, z, c, s) { let m = -9, at = 0; for (let d = 3; d < 110; d += d < 40 ? .35 : .8) { const X = x + c * d, Y = y + s * d; if (X < -HALF || Y < -HALF || X >= HALF || Y >= HALF) return at ? [m, at] : null; const q = ((Y + HALF) / C | 0) * N + ((X + HALF) / C | 0); if (foot[q] < 0) continue; const t = (S[q] - z) / d; if (t > m) { m = t; at = d; } } return at ? [m, at] : [-9, 0]; }

const spin = (f, [x, y, z]) => { const a = x - f.yaw * y + f.ty * z, b = y + f.yaw * x - f.tx * z, c = z - f.ty * x + f.tx * y, n = Math.hypot(x, y, z) / Math.hypot(a, b, c); return [a * n, b * n, c * n]; }; // small turns only
// The same camera after a nudge
export const nudged = (p, f) => !f ? p : { ...p, x: p.x + f.x, y: p.y + f.y, z: p.z + f.z, up: p.up + f.z, see: (X, Y, Z) => { const [a, b, c] = spin({ yaw: -f.yaw, tx: -f.tx, ty: -f.ty }, [X - p.x - f.x, Y - p.y - f.y, Z - p.z - f.z]); return p.see(p.x + a, p.y + b, p.z + c); } };

// pose: from photo-cloud.mjs. turn: how far that turned the whole group. Answers { x, y, z, yaw, tx, ty, before, after, n } or null
const apart = (l, n) => { const o = []; for (const q of l) { if (!o.some(p => Math.hypot(p.f.x - q.f.x, p.f.y - q.f.y) < 1.5)) o.push(q); if (o.length === n) break; } return o; };
const FINE = 1.5;
export function nudge(pose, turn, cols) {
  const R = pose.R, ct = Math.cos(turn), st = Math.sin(turn), D = cols.map(({ a, e, k }) => { const u = Math.cos(e) * Math.sin(a), v = -Math.sin(e), w = Math.cos(e) * Math.cos(a), x = R[0] * u + R[3] * v + R[6] * w, y = R[1] * u + R[4] * v + R[7] * w, z = R[2] * u + R[5] * v + R[8] * w; return { d: [ct * x - st * y, st * x + ct * y, z], house: k === 'house' }; });
  const solid = D.filter(c => c.house).length; if (solid < 40) return null;
  const cost = (f, cap = 5) => { let s = 0, w = 0; const x = pose.x + f.x, y = pose.y + f.y, z = pose.z + f.z; for (const c of D) { const [a, b, e] = spin(f, c.d), h = Math.hypot(a, b), r = roofs(x, y, z, a / h, b / h); if (!r) { s += .4; w++; continue; } const diff = (Math.atan(r[0]) - Math.atan(e / h)) / RAD; if (c.house) { s += Math.min(1, Math.abs(diff) / cap); w++; } else if (r[1] && diff > 0) { s += .5 * Math.min(1, diff / cap); w += .5; } else w += .5; } return s / w + .006 * Math.hypot(f.x, f.y) + .02 * Math.abs(f.z) + .4 * (Math.abs(f.tx) + Math.abs(f.ty)) + .15 * Math.abs(f.yaw); };
  const zero = { x: 0, y: 0, z: 0, yaw: 0, tx: 0, ty: 0 }, before = cost(zero, FINE), starts = []; for (let i = -10; i <= 10; i += 1) for (let j = -10; j <= 10; j += 1) if (Math.hypot(i, j) <= 10) for (const yaw of [-.04, 0, .04]) { const f = { ...zero, x: i, y: j, yaw }; starts.push({ f, e: cost(f) }); } starts.sort((a, b) => a.e - b.e);
  const walk = (f, cap) => { let e = cost(f, cap); const d = { x: .6, y: .6, z: .3, yaw: .02, tx: .012, ty: .012 }; for (let r = 0; r < 26; r++) { let any = false; for (const k in d) for (const s of [1, -1]) { const g = { ...f, [k]: f[k] + s * d[k] }; if (Math.abs(g.z) > 1.2 || Math.hypot(g.tx, g.ty) > .09 || Math.hypot(g.x, g.y) > 12) continue; const q = cost(g, cap); if (q < e) { f = g; e = q; any = true; d[k] *= 1.2; break; } } if (!any) { for (const k in d) d[k] *= .5; if (d.x < .04) break; } } return { f, e }; };
  // first roughly, then with everything left out that is more than FINE degrees off: a wire, a lamp post, a cloud taken for a wall
  const ends = [{ f: zero }, ...apart(starts, 7)].map(q => walk(walk(q.f, 4).f, FINE)).sort((a, b) => a.e - b.e), b = ends[0], rest = ends.find(q => Math.hypot(q.f.x - b.f.x, q.f.y - b.f.y) > 1); return { ...b.f, before, after: b.e, rest: rest ? rest.e - b.e : 1, n: solid };
}

// Photos of one drive were nudged one by one, yet they must all be off by about the same. One that went its own way gets the middle of its drive; alone and far off, it is not used.
// Answers what to do with each photo: { id: nudge }, with out: true for those to leave out
export function settle(poses, fixes) {
  const drives = new Map(), mid = l => { l.sort((a, b) => a - b); return l[l.length >> 1]; }, o = {}; for (const id in fixes) if (fixes[id] && poses[id]) { const q = poses[id], k = `${q.from[3]}|${q.group}`; (drives.get(k) || drives.set(k, []).get(k)).push([id, fixes[id]]); }
  for (const l of drives.values()) { const m = Object.fromEntries(['x', 'y', 'z', 'yaw', 'tx', 'ty', 'after'].map(k => [k, mid(l.map(q => q[1][k]))])), near = l.filter(([, f]) => Math.hypot(f.x - m.x, f.y - m.y) < 1.3).length, agree = l.length > 2 && near >= l.length / 2; for (const [id, f] of l) o[id] = agree ? Math.hypot(f.x - m.x, f.y - m.y) < 1.3 ? f : { ...m, after: m.after + .1 } : { ...f, out: Math.hypot(f.x, f.y) > 4 || Math.abs(f.yaw) > .06 || (l.length > 1 && near < 2) || (f.rest < .03 && Math.hypot(f.x, f.y) > 1.5) }; }
  return o;
}

// One photo takes a few seconds, so several run side by side: the first process hands out the work
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { revive } = await import('./photo-cloud.mjs'), file = WORK + 'photos/round-nudges.json', poses = revive(JSON.parse(fs.readFileSync(WORK + 'photos/round-poses.json', 'utf8')));
  if (process.send) process.on('message', async ({ id, url, name }) => { try { const { get } = await import('./street-photos.mjs'), f = `${WORK}photos/${name}`; /* a smaller copy where the source has one: the skyline needs no more */ if (!fs.existsSync(f)) fs.writeFileSync(f, await get(url, 'bytes')); process.send({ id, fix: nudge(poses[id].pose, poses[id].from[4].turn, skylineOf((await RawImage.read(f)).rgb())) }); } catch (e) { process.send({ id, why: e.message }); } });
  else {
    const { fork } = await import('node:child_process'), { meta } = await import('./photo-paths.mjs'), { chooseRound, detail, listRound } = await import('./photo-round.mjs'), M = meta(), urls = new Map((await detail(chooseRound(await listRound(M, () => {}), M).photos, () => {})).map(p => [p.id, p.small ? [p.small, p.id + '-sd.jpg'] : [p.url, p.id + '.jpg']])); let out = {}; try { out = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first time */ }
    const todo = Object.keys(poses).filter(id => !(id in out) && poses[id].rival >= .02 && poses[id].up > .7 && poses[id].up < 4), all = todo.length, began = Date.now(); let n = 0, open = 0; console.log(`${all} photos to line up`);
    const save = () => fs.writeFileSync(file, JSON.stringify(out)); for (let i = 0; i < Math.max(1, Math.min(2, os.cpus().length >> 2)); i++) { const p = fork(process.argv[1]); os.setPriority(p.pid, os.constants.priority.PRIORITY_LOW); open++; const next = () => { const id = todo.shift(); if (id) p.send({ id, url: urls.get(id)[0], name: urls.get(id)[1] }); else { p.kill(); if (!--open) { save(); console.log('finished'); process.exit(0); } } }; p.on('message', m => { if (m.why) console.log(m.id, m.why); else out[m.id] = m.fix; if (++n % 25 === 0) { save(); console.log(`${n} of ${all} in ${(Date.now() - began) / 1000 | 0} s`); } next(); }); next(); }
  }
}
