// Places Mapillary photos in the laser scan. Mapillary has already worked out, for every drive or walk, how its photos stand to each other
// and where thousands of points in them lie in space. GPS leaves such a group a few metres off, so the whole group is slid and turned
// until its points lie on the walls of the scanned houses; then each photo is nudged once more with the points around it.
import fs from 'node:fs';
import { WORK } from './photo-paths.mjs';
import zlib from 'node:zlib';
import { C, D, ground, HALF, N, RAD, S } from './photo-pose.mjs';
import { roofAt } from './facade-measure.mjs';
import { cloudUrl, get } from './street-photos.mjs';

// how far every quarter-metre cell is from the nearest outside wall, and how high that wall goes
const Q = .25, M = 2 * HALF / Q, REACH = 8, TURN = 3;
let near, high, low, tall; // low, tall: the scan's lowest and highest surface within half a metre of each of its cells
function walls() {
  low = new Float32Array(N * N); tall = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let a = 1e9, b = -1e9; for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) { const v = S[Math.min(N - 1, Math.max(0, j + q)) * N + Math.min(N - 1, Math.max(0, i + r))]; if (v < a) a = v; if (v > b) b = v; } low[j * N + i] = a; tall[j * N + i] = b; }
  near = new Float32Array(M * M).fill(99); high = new Float32Array(M * M); const put = [];
  for (const h of D.houses) h.p.forEach((p, i) => { if (!h.walls[i]) return; const q = h.p[(i + 1) % h.p.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), top = roofAt(h, p); for (let d = 0; d <= L; d += Q * .7) put.push([p[0] + (q[0] - p[0]) * d / L, p[1] + (q[1] - p[1]) * d / L, top]); });
  const R = 3 / Q; for (const [x, y, top] of put) { const a = (x + HALF) / Q, b = (y + HALF) / Q; for (let j = Math.max(0, b - R | 0); j <= Math.min(M - 1, b + R); j++) for (let i = Math.max(0, a - R | 0); i <= Math.min(M - 1, a + R); i++) { const d = Math.hypot(i + .5 - a, j + .5 - b) * Q; if (d < near[j * M + i]) { near[j * M + i] = d; high[j * M + i] = top; } } }
}
// How well the points agree with the scan after moving them: on a wall is best, on any upright edge of the scan (a tree, a car) is good,
// inside something solid or in thin air is bad. wide = how forgiving
function fit(P, m, wide) {
  const c = Math.cos(m.turn), s = Math.sin(m.turn); let sum = 0;
  for (let i = 0; i < P.length; i += 3) { const x = c * (P[i] - m.cx) - s * (P[i + 1] - m.cy) + m.cx + m.dx, y = s * (P[i] - m.cx) + c * (P[i + 1] - m.cy) + m.cy + m.dy, a = (x + HALF) / Q | 0, b = (y + HALF) / Q | 0; if (a < 0 || b < 0 || a >= M || b >= M) continue; const o = b * M + a, z = P[i + 2] + m.dz, t = Math.min(N - 1, (y + HALF) / C | 0) * N + Math.min(N - 1, (x + HALF) / C | 0); if (near[o] < wide && z < high[o] + .5) sum += 1 - near[o] / wide; if (z > tall[t] + .4) sum -= Math.min(.5, (z - tall[t] - .4) * .25); else if (z < low[t] - .4) sum -= Math.min(.5, (low[t] - .4 - z) * .25); else if (tall[t] - low[t] > 1.5) sum += .25; }
  return sum / (P.length / 3);
}
const moved = (m, x, y) => { const c = Math.cos(m.turn), s = Math.sin(m.turn); return [c * (x - m.cx) - s * (y - m.cy) + m.cx + m.dx, s * (x - m.cx) + c * (y - m.cy) + m.cy + m.dy]; };
// points on the road show how high the group floats
function level(P, m) { const n = new Float32Array(160); for (let i = 0; i < P.length; i += 3) { const [x, y] = moved(m, P[i], P[i + 1]); if (Math.abs(x) > HALF || Math.abs(y) > HALF) continue; const v = Math.round((P[i + 2] - ground(x, y)) / .25) + 80; if (v >= 0 && v < 160) n[v]++; } return n; }
function search(P, m, span, turn, step, tstep, wide) { let best = { ...m, score: -1 }; for (let t = -turn; t <= turn + 1e-9; t += tstep) for (let i = -span; i <= span + 1e-9; i += step) for (let j = -span; j <= span + 1e-9; j += step) { const q = { ...m, turn: m.turn + t, dx: m.dx + i, dy: m.dy + j }, s = fit(P, q, wide); if (s > best.score) best = { ...q, score: s }; } return best; }
const thin = (a, most) => { const n = a.length / 3, k = n / most; if (k <= 1) return a; const o = []; for (let i = 0; i < most; i++) { const j = (i * k | 0) * 3; o.push(a[j], a[j + 1], a[j + 2]); } return o; }; // an even pick, to keep the search quick
const above = (P, m) => { const o = []; for (let i = 0; i < P.length; i += 3) { const [x, y] = moved(m, P[i], P[i + 1]); if (Math.abs(x) > HALF || Math.abs(y) > HALF) continue; if (P[i + 2] + m.dz - ground(x, y) > 2) o.push(P[i], P[i + 1], P[i + 2]); } return Float64Array.from(thin(o, 6000)); };

const matrix = ([x, y, z]) => { const a = Math.hypot(x, y, z) || 1e-9, c = Math.cos(a), s = Math.sin(a), t = 1 - c; x /= a; y /= a; z /= a; return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]; };
// What flatten() needs to know about a camera: where it stands and where a spot in the scene lands in its picture
function camera(shot, cam, photo, off, m) {
  const R = shot.R || matrix(shot.rotation), T = shot.translation, c = Math.cos(-m.turn), s = Math.sin(-m.turn), C = [0, 1, 2].map(i => -(R[i] * T[0] + R[3 + i] * T[1] + R[6 + i] * T[2])), [x, y] = moved(m, C[0] + off[0], C[1] + off[1]), z = C[2] + m.dz;
  const see = (X, Y, Z) => {
    const a = X - m.cx - m.dx, b = Y - m.cy - m.dy, px = c * a - s * b + m.cx - off[0], py = s * a + c * b + m.cy - off[1], pz = Z - m.dz, d = R[6] * px + R[7] * py + R[8] * pz + T[2];
    if (cam.ball) { const u = R[0] * px + R[1] * py + R[2] * pz + T[0], v = R[3] * px + R[4] * py + R[5] * pz + T[1], far = Math.hypot(u, d); return [Math.atan2(u, d) / (2 * Math.PI), -Math.atan2(v, far) / (2 * Math.PI), Math.hypot(far, v)]; } // a photo all round: across is the direction, up is the angle
    if (d < .5) return null;
    const u = (R[0] * px + R[1] * py + R[2] * pz + T[0]) / d, v = (R[3] * px + R[4] * py + R[5] * pz + T[1]) / d, r = u * u + v * v, k1 = cam.k1 || 0, k2 = cam.k2 || 0; if (1 + 3 * k1 * r + 5 * k2 * r * r < .15) return null; // the lens formula folds back on itself out there
    const g = photo.f * (1 + k1 * r + k2 * r * r); return [u * g, -v * g, d];
  };
  return { R, x, y, z, up: z - ground(x, y), f: cam.ball ? 1 / (2 * Math.PI) : photo.f, see };
}

// Photos that come with no points of their own (Panoramax): placed where their location tag says, looking the way their compass says, the camera 2.5 m above the ground.
// The skyline step (photo-skyline.mjs) then moves them by up to 10 m and turns them a little; one whose skyline does not fit after that is not used.
export function placeByTag(photos, place) {
  const poses = {}, m = { turn: 0, dx: 0, dy: 0, dz: 0, cx: 0, cy: 0 }, off = [0, 0];
  for (const p of photos) {
    if (p.heading === undefined) continue; const x = (p.lon - place.LON) * 111320 * place.k, y = (p.lat - place.LAT) * 110540; if (Math.abs(x) > HALF || Math.abs(y) > HALF) continue;
    const a = p.heading * RAD, R = [Math.cos(a), -Math.sin(a), 0, 0, 0, -1, Math.sin(a), Math.cos(a), 0], C = [x, y, ground(x, y) + 2.5], T = [0, 3, 6].map(i => -(R[i] * C[0] + R[i + 1] * C[1] + R[i + 2] * C[2])); // rows: right, down, ahead
    const from = [{ R, translation: T }, { ball: 1 }, { f: p.f }, off, m], c = camera(...from); poses[p.id] = { from, fit: 0, group: p.cluster, rival: .05, points: 0, moved: 0, nudged: 0, up: c.up, tag: 1 };
  }
  return revive(poses);
}
// poses as kept in data/photos/cloud-poses.json, made usable again
export const revive = poses => { for (const q of Object.values(poses)) q.pose = camera(...q.from); return poses; };

export async function placeByCloud(photos, place, log = () => {}) {
  if (!near) walls(); const groups = {}, poses = {}; for (const p of photos) if (p.cluster) (groups[p.cluster] ??= []).push(p); fs.mkdirSync(WORK + 'photos/clouds', { recursive: true }); const report = [];
  const todo = Object.entries(groups).filter(([id]) => !fs.existsSync(`${WORK}photos/clouds/${id}.json`)); if (todo.length) log(`fetching the points of ${todo.length} groups`);
  await Promise.all(Array.from({ length: 6 }, async () => { for (let t; (t = todo.pop());) try { const url = await cloudUrl(t[1][0]), b = url ? await get(url, 'bytes', 2) : Buffer.from('{}'); let u = b; try { u = zlib.inflateSync(b); } catch { /* not packed */ } fs.writeFileSync(`${WORK}photos/clouds/${t[0]}.json`, u); } catch (e) { log(`group ${t[0]}: ${e.message}`); } }));
  for (const [id, list] of Object.entries(groups)) {
    const file = `${WORK}photos/clouds/${id}.json`, J = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}; if (Array.isArray(J) ? !J.length : !J.points) { report.push({ id, photos: list.length, why: 'Mapillary has no points for it' }); continue; }
    const g = Array.isArray(J) ? J[0] : J, o = g.reference_lla, off = [(o.longitude - place.LON) * 111320 * place.k, (o.latitude - place.LAT) * 110540], cells = new Set(), P = [];
    for (const { coordinates: c } of Object.values(g.points)) { const x = c[0] + off[0], y = c[1] + off[1]; if (Math.abs(x) > HALF + 15 || Math.abs(y) > HALF + 15) continue; const key = [x * 2 | 0, y * 2 | 0, c[2] * 2 | 0].join(); if (!cells.has(key)) { cells.add(key); P.push(x, y, c[2]); } }
    if (P.length < 900) { report.push({ id, photos: list.length, why: 'too few points' }); continue; }
    let m = { turn: 0, dx: 0, dy: 0, dz: 0, cx: 0, cy: 0 }; for (let i = 0; i < P.length; i += 3) { m.cx += P[i] / (P.length / 3); m.cy += P[i + 1] / (P.length / 3); }
    // the group names its photos in its own way, so tell them by where they stand and how they are turned
    const shots = Object.values(g.shots).map(s => ({ s, c: camera(s, {}, {}, off, m), R: matrix(s.rotation) })), shotOf = new Map(); for (const p of list) { if (!p.rotation) continue; const R = matrix(p.rotation), x = (p.lon - place.LON) * 111320 * place.k, y = (p.lat - place.LAT) * 110540; let best = null; for (const q of shots) { const d = Math.hypot(q.c.x - x, q.c.y - y), t = Math.acos(Math.min(1, (R.reduce((n, v, i) => n + v * q.R[i], 0) - 1) / 2)) / RAD; if (d < 3 && t < 3 && (!best || d + t < best.e)) best = { e: d + t, s: q.s }; } if (best) shotOf.set(p, best.s); }
    const cams = list.map(p => { const s = shotOf.get(p); return s ? camera(s, g.cameras[s.camera], p, off, { ...m }) : null; }).filter(Boolean); if (!cams.length) { report.push({ id, photos: list.length, why: 'photos not in the group' }); continue; }
    const floor = m => { const n = level(P, m), eye = cams.map(c => c.z - ground(...moved(m, c.x, c.y))).sort((a, b) => a - b)[cams.length >> 1]; let best = 0, at = eye - 1.8; for (let v = 1; v < 159; v++) { const z = (v - 80) * .25, up = eye - z; if (up < .9 || up > 3.2) continue; const c = n[v - 1] + n[v] * 2 + n[v + 1]; if (c > best) { best = c; at = z; } } return -at; };
    m.dz = floor(m); let A = above(P, m); if (A.length < 600) { report.push({ id, photos: list.length, why: 'too few points above the ground' }); continue; }
    m = search(A, m, REACH, TURN * RAD, 1, 1 * RAD, 2); m = search(A, m, 1, 1 * RAD, .5, .5 * RAD, 1.2); m.dz = floor(m); A = above(P, m); m = search(A, m, .5, .5 * RAD, .25, .25 * RAD, .8);
    const rival = (() => { let top = -9; for (let i = -REACH; i <= REACH; i++) for (let j = -REACH; j <= REACH; j++) if (Math.hypot(i, j) > 2) top = Math.max(top, fit(A, { ...m, dx: m.dx + i, dy: m.dy + j }, .8)); return top; })();
    let n = 0; for (const p of list) {
      const s = shotOf.get(p); if (!s) continue; const c0 = camera(s, g.cameras[s.camera], p, off, m), B = []; for (let i = 0; i < A.length; i += 3) { const [x, y] = moved(m, A[i], A[i + 1]); if (Math.hypot(x - c0.x, y - c0.y) < 45) B.push(A[i], A[i + 1], A[i + 2]); }
      let q = m, own = fit(B, m, .8) ; if (B.length > 900) { const t = { ...m }; let r = search(Float64Array.from(thin(B, 1500)), t, 1.5, 1.5 * RAD, .25, .5 * RAD, .8); r.score = fit(B, r, .8); if (r.score > own + .01) { q = r; own = r.score; } }
      const lens = g.cameras[s.camera], from = [{ rotation: s.rotation, translation: s.translation }, lens.projection_type === 'spherical' || lens.projection_type === 'equirectangular' ? { ball: 1 } : { k1: lens.k1, k2: lens.k2 }, { f: p.f }, off, q], c = camera(...from); poses[p.id] = { from, fit: own, group: m.score, rival: m.score - rival, points: B.length / 3, moved: Math.hypot(q.dx, q.dy), nudged: Math.hypot(q.dx - m.dx, q.dy - m.dy), up: c.up }; n++;
    }
    log(`group of ${list.length} photos: ${(m.score * 100).toFixed(0)}% on walls, ${(m.score - rival).toFixed(2)} better than the next best place`);
    report.push({ id, year: list[0].year, photos: list.length, placed: n, points: A.length / 3, fit: +m.score.toFixed(3), rival: +(m.score - rival).toFixed(2), shift: [m.dx, m.dy, m.dz].map(v => +v.toFixed(1)).join(), turn: +(m.turn / RAD).toFixed(1) });
  }
  return { poses: revive(poses), report };
}
