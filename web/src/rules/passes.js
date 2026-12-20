// The rules at work on a place that is laid out (0.9.37). Each pass looks for one thing that cannot be, moves or trims it as little as it can, and answers how often it had to.
// What somebody measured or mapped is moved or cut, never thrown away whole; what the app made up itself may go. The rules in words are in index.js.
import { edgeOf, S } from '../data/streets.js';
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), fixed = f => f.kind === 6 || f.kind === 7 || f.hold || f.post || f.bed || f.leaf || f.look;
export const sure = f => !!f.mapped || f.v?.[0] === 0; // in the map, or seen by the laser

// Fences, walls and hedges stop at the back of the pavement. One that runs along it and a little on it moves back; one that runs across it or over a street opens there
export function fencesOff(fences, st, houseAt) {
  const count = { moved: 0, cut: 0, stray: 0 }, out = []; for (const f of fences) { const l = dist(f.a, f.b); if (fixed(f) || l < .05) { out.push(f); continue; }
    const u = [(f.b[0] - f.a[0]) / l, (f.b[1] - f.a[1]) / l], T = (f.thick || .06) / 2, n = Math.max(1, Math.ceil(l / .5)), at = t => [f.a[0] + u[0] * t, f.a[1] + u[1] * t], deep = [], walk = []; let along = 0, room = 1e9, side = 0, parked = 0;
    for (let i = 0; i <= n; i++) { const p = at(l * i / n), q = st.at(...p), d = q.R < T + .05 ? 9 : q.P < -T && q.I > 0 ? -q.P : 0; deep.push(d); if (d) walk.push(d); if (q.A < -.3 && q.area?.k === 'parking') parked++; if (d && d < 9) { along += Math.abs(q.ux * u[0] + q.uy * u[1]); room = Math.min(room, q.R); const r = st.nearRoad(...p, 14); if (r) { const k = (p[0] - r.x) * -u[1] + (p[1] - r.y) * u[0]; side += Math.sign(k); } } }
    if (!sure(f) && parked > n * .5) { count.stray++; continue; } // nobody builds a wall across a car park
    if (!walk.length) { out.push(f); continue; }
    const flat = walk.filter(d => d < 9), mid = [...flat].sort((a, b) => a - b)[flat.length >> 1] || 0;
    if (flat.length > deep.length * .6 && flat.length === walk.length && along / flat.length > .9) { const go = Math.max(...flat) + T + .04;
      if (go < 1.6) { const s = Math.sign(side) || 1, v = [-u[1] * s * go, u[0] * s * go], a = [f.a[0] + v[0], f.a[1] + v[1]], b = [f.b[0] + v[0], f.b[1] + v[1]]; if ([a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]].every(p => houseAt(...p) < 0)) { out.push({ ...f, a, b }); count.moved++; continue; } }
      if (room > 1.8 && mid > .5) { out.push(f); continue; } // a real wall with enough pavement before it: the paving behind it is what is wrong, and nobody sees it
    }
    let start = null; count.cut++; for (let i = 0; i <= n; i++) { const ok = deep[i] < .12, t = l * i / n; if (ok && start === null) start = t; if ((!ok || i === n) && start !== null) { const e = ok ? t : l * (i - 1) / n; if (e - start > .45) out.push({ ...f, a: at(start), b: at(e) }); start = null; } } }
  return { fences: out, count }; }

// The way from a door to the pavement stays open: a fence, wall or hedge that still crosses one gets a gap there. ways: [[door, pavement]]
export function openWays(fences, ways, half = .6) {
  const B = 12, by = new Map(), key = (x, y) => Math.floor(x / B) * 100003 + Math.floor(y / B); for (const w of ways) { const k = key((w[0][0] + w[1][0]) / 2, (w[0][1] + w[1][1]) / 2); (by.get(k) || by.set(k, []).get(k)).push(w); } let opened = 0; const out = [];
  for (const f of fences) { const l = dist(f.a, f.b); if (f.kind === 6 || f.kind === 7 || f.hold || f.post || f.leaf || l < .05) { out.push(f); continue; } const u = [(f.b[0] - f.a[0]) / l, (f.b[1] - f.a[1]) / l], cuts = [], seen = new Set(), n = Math.ceil(l / B);
    for (let s = 0; s <= n; s++) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const w of by.get(key(f.a[0] + u[0] * l * s / n + i * B, f.a[1] + u[1] * l * s / n + j * B)) || []) { if (seen.has(w)) continue; seen.add(w); const r = [w[1][0] - w[0][0], w[1][1] - w[0][1]], c = r[0] * u[1] - r[1] * u[0]; if (Math.abs(c) < .05 * Math.hypot(...r)) continue; const q = [f.a[0] - w[0][0], f.a[1] - w[0][1]], t = (q[0] * u[1] - q[1] * u[0]) / c, e = (q[0] * r[1] - q[1] * r[0]) / c; if (t > 0 && t < 1 && e > 0 && e < l) cuts.push(e); }
    if (!cuts.length) { out.push(f); continue; } cuts.sort((a, b) => a - b); opened += cuts.length; let from = 0; for (const e of [...cuts, l + half]) { if (e - half - from > .3) out.push({ ...f, a: [f.a[0] + u[0] * from, f.a[1] + u[1] * from], b: [f.a[0] + u[0] * Math.min(l, e - half), f.a[1] + u[1] * Math.min(l, e - half)] }); from = Math.max(from, e + half); } }
  return { fences: out, opened }; }

// Paint lies on the carriageway or in a car park, nowhere else. What hangs over a kerb is cut off there
export function paintOn(marks, st) {
  let cut = 0, gone = 0; const out = []; for (const m of marks) { if (m.disc) { const R = st.at(...m.a).R; if (R > -.5) { gone++; continue; } out.push(-R < m.disc + .2 ? { ...m, disc: -R - .2, w: 2 * (-R - .2) } : m); continue; }
    const l = dist(m.a, m.b), n = Math.max(1, Math.min(40, Math.ceil(l / .5))), u = [(m.b[0] - m.a[0]) / (l || 1), (m.b[1] - m.a[1]) / (l || 1)], on = t => { const x = m.a[0] + u[0] * t, y = m.a[1] + u[1] * t, w = Math.min(.25, m.w / 2); for (const s of w > .12 ? [0, 1, -1] : [0]) { const q = st.at(x - u[1] * w * s, y + u[0] * w * s); if (q.R > .03 && !(q.A < .05 && q.area?.k === 'parking' && q.P > 0) && !(q.V < 0 && m.bay) || q.I < 0) return false; } return true; };
    const ok = Array.from({ length: n + 1 }, (_, i) => on(l * i / n)); if (ok.every(Boolean)) { out.push(m); continue; } let start = null, kept = 0; const at = t => [m.a[0] + u[0] * t, m.a[1] + u[1] * t]; for (let i = 0; i <= n; i++) { if (ok[i] && start === null) start = i; if ((!ok[i] || i === n) && start !== null) { const e = ok[i] ? i : i - 1; if (e > start) { out.push({ ...m, a: at(l * start / n), b: at(l * e / n) }); kept++; } start = null; } } if (kept) cut++; else gone++; }
  return { marks: out, count: cut + gone }; }

// A tree in a pavement or a paved square stands in a square of earth with an edge round it. trees: [{ x, y, h }]. flats: gets the pits
const PAVED = new Set([S.asphalt, S.slabs, S.concrete, S.brick, S.sett]);
// hard(x, y): ground that no map calls paved, but that is drawn so because the town is dense there
export function treePits(trees, st, flats, ground, houseAt, hard) {
  const yards = flats.filter(f => !f.pit && PAVED.has(f.k)).map(f => ({ p: f.p, b: [Math.min(...f.p.map(q => q[0])), Math.min(...f.p.map(q => q[1])), Math.max(...f.p.map(q => q[0])), Math.max(...f.p.map(q => q[1]))] })), seen = new Set(), by = new Map(), B = 20, cell = (x, y) => Math.floor(x / B) * 100003 + Math.floor(y / B); for (const y of yards) for (let i = Math.floor(y.b[0] / B); i <= Math.floor(y.b[2] / B); i++) for (let j = Math.floor(y.b[1] / B); j <= Math.floor(y.b[3] / B); j++) { const k = i * 100003 + j; (by.get(k) || by.set(k, []).get(k)).push(y); } let n = 0, bare = 0;
  for (const t of trees) { const q = st.at(t.x, t.y), u = q.ux || q.uy ? [q.ux, q.uy] : [1, 0]; let room = 0; if (q.R < 0 && q.I > 0) { bare++; continue; } if (q.I < 0) continue; if (q.P < 0) room = Math.min(q.R - .12, 1); else if (q.A < 0 && PAVED.has(q.area?.surface)) room = 1; else if (q.F < 0 && PAVED.has(q.path?.surface) || q.V < 0) room = .7; else { for (const y of by.get(cell(t.x, t.y)) || []) if (t.x > y.b[0] && t.x < y.b[2] && t.y > y.b[1] && t.y < y.b[3] && edgeOf(t.x, t.y, y.p) < -.2) { room = .8; break; } if (!room && hard?.(t.x, t.y)) room = .7; if (!room) continue; }
    const k = `${Math.round(t.x)},${Math.round(t.y)}`; if (seen.has(k)) continue; seen.add(k); const h = clamp(Math.min(room, .35 + (t.h || 8) * .035), .32, 1), box = e => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [t.x + u[0] * a * e - u[1] * b * e, t.y + u[1] * a * e + u[0] * b * e]); if (box(h).some(p => houseAt(...p) >= 0)) { bare++; continue; }
    const z = ground(t.x, t.y), d = .6, ax = (ground(t.x + d, t.y) - ground(t.x - d, t.y)) / 2 / d, ay = (ground(t.x, t.y + d) - ground(t.x, t.y - d)) / 2 / d, lean = Math.hypot(ax, ay) > .15 ? 0 : 1, base = { c: [t.x, t.y], z, ax: ax * lean, ay: ay * lean, marks: [], pit: 1 }, inner = box(h - .09);
    flats.push({ ...base, k: S.kerb, t: [138, 134, 126], p: box(h), hole: inner, z: z - .02 }, { ...base, k: S.earth, t: [86, 68, 50], p: inner, z: z - .04 }); n++; }
  return { pits: n, bare }; }
