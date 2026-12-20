// House fronts as street photos show them (fronts.json, made by photos/read-fronts.mjs and photos/merge-fronts.mjs): every window, door, garage door and stair where it really is.
// Works the same for any house anywhere: nothing here knows a style, a street or a city. What no photo could see is filled in from the rest of the same front and marked as predicted.
import { roomAt } from '../data/forecourt.js';
import { cutWall } from './facade.js';
import { leaf as doorLeaf } from './edges.js';
import { ESTIMATED, INVENTED, MEASURED, PREDICTED } from '../data/provenance.js';
import { box, frame, standBox } from './houseShapes.js';
import { bandAt, roofAt } from './styles.js';

const PANE = [.5, .56, .62], STONE = [.42, .40, .37], LEAF = [.16, .11, .08], WHITE = [.82, .80, .75], linear = c => c && [1, 3, 5].map(i => (parseInt(c.slice(i, i + 2), 16) / 255) ** 2.2);
const mid = l => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; }, cx = p => (p.u[0] + p.u[1]) / 2, cz = p => (p.z[0] + p.z[1]) / 2, wide = p => p.u[1] - p.u[0], high = p => p.z[1] - p.z[0];

// Enough of the front seen to build it from the photos? Otherwise the house gets a usual front for its region, marked as invented
export const several = h => !!h.seen && h.seen.some(f => f.parts.filter(p => p.k === 'window').length >= 2);
export const enough = f => !!f && f.seen >= .3 && f.parts.filter(p => p.k === 'window').length >= 2;

// Is this wall of the outline part of the photographed front? By its place, so it does not matter how the corners are numbered
export function inFront(f, w) { const ux = (f.q[0] - f.p[0]) / f.L, uy = (f.q[1] - f.p[1]) / f.L; let a = 0; for (const p of [w.p, w.q]) { const x = p[0] - f.p[0], y = p[1] - f.p[1], u = x * ux + y * uy, d = x * uy - y * ux; if (u < -.3 || u > f.L + .3 || Math.abs(d) > 2) return false; a = u - a; } return a > .2; }

// Windows of one storey stand at one height
export function rowsOf(parts) { const rows = []; for (const p of parts.filter(p => p.k === 'window').sort((a, b) => cz(a) - cz(b))) { const r = rows.at(-1); if (r && cz(p) - mid(r.map(cz)) < 1.2) r.push(p); else rows.push([p]); } return rows; }

// Where the photos were blocked by a tree or a van, the pattern of the rest goes on: a window where its row and its column cross
export function complete(f) {
  const rows = rowsOf(f.parts), win = rows.flat(), cols = [], more = [], blind = (u, z) => { if (!f.blind) return false; const [nu, nz, cells] = f.blind, i = Math.floor(u / f.L * nu), j = Math.floor((f.top - z) / (f.top - f.z0) * nz); return i >= 0 && j >= 0 && i < nu && j < nz && cells[j * nu + i] === '1'; };
  for (const p of [...win].sort((a, b) => cx(a) - cx(b))) { const c = cols.at(-1); if (c && cx(p) - mid(c.map(cx)) < .6) c.push(p); else cols.push([p]); }
  const pitch = mid(rows.slice(1).map((r, i) => mid(r.map(cz)) - mid(rows[i].map(cz)))), levels = rows.map(r => ({ z: mid(r.map(cz)), h: mid(r.map(high)) })); if (pitch > 2.3 && pitch < 4.6) for (let i = 1; i < rows.length; i++) { const gap = levels[i].z - levels[i - 1].z, n = Math.round(gap / pitch); for (let k = 1; k < n; k++) levels.push({ z: levels[i - 1].z + gap * k / n, h: levels[i].h }); }
  for (const l of levels) for (const c of cols) { if (c.length < 2 && rows.length > 1) continue; const u = mid(c.map(cx)), w = mid(c.map(wide)), p = { k: 'window', u: [u - w / 2, u + w / 2], z: [l.z - l.h / 2, l.z + l.h / 2], n: 0 }; if (!blind(u, l.z)) continue; if ([...f.parts, ...more].some(q => q.k !== 'steps' && q.u[0] < p.u[1] + .12 && q.u[1] > p.u[0] - .12 && q.z[0] < p.z[1] + .15 && q.z[1] > p.z[0] - .15)) continue; more.push(p); }
  return [...f.parts, ...more];
}

// Three windows side by side, a narrow one on each side of a wide one: that is how a slanted bay looks from the front. How far it stands out is not measured, so it is predicted
function baysOf(parts, taken) {
  const out = []; for (const r of rowsOf(parts)) { const s = [...r].sort((a, b) => cx(a) - cx(b)); for (let i = 1; i < s.length - 1; i++) { const [a, b, c] = [s[i - 1], s[i], s[i + 1]], near = b.u[0] - a.u[1] < .55 && c.u[0] - b.u[1] < .55, whole = c.u[1] - a.u[0]; if (!near || whole < 1.7 || whole > 4.4 || Math.max(wide(a), wide(c)) > wide(b) * .8 || taken(a, c)) continue; const u = [a.u[0] - .12, c.u[1] + .12], old = out.find(o => Math.abs(o.u[0] - u[0]) < .7 && Math.abs(o.u[1] - u[1]) < .7); if (old) { old.sets.push([a, b, c]); } else out.push({ u, sets: [[a, b, c]] }); i++; } }
  for (const o of out) { const all = o.sets.flat(); o.inner = [mid(o.sets.map(s => (s[0].u[1] + s[1].u[0]) / 2)), mid(o.sets.map(s => (s[1].u[1] + s[2].u[0]) / 2))]; o.z = [Math.min(...all.map(p => p.z[0])) - .55, Math.max(...all.map(p => p.z[1])) + .4]; o.deep = Math.min(.95, (o.u[1] - o.u[0]) * .28); o.w = new Set(all); } return out;
}

// chain: the walls of the outline that make up the front, each { p, q, f } with f a frame whose zero height is 0
// Draws what is on the front, and answers in holes where its windows and doors need a hole in the wall, so that their glass stands back in it (facade.js cuts them)
export function photoFront({ K, h, photo, chain, wallC, wallFrom, R, own, groundAt, roadAt, as }) {
  const holes = [], WALL = wallC.map(v => v * .8), free = (wall, u0, u1, z0, z1, deep, n) => { if (u0 < .03 || u1 > wall.f.L - .03 || holes.some(o => o.wall === wall.w && o.u0 < u1 + .03 && o.u1 > u0 - .03 && o.z0 < z1 + .03 && o.z1 > z0 - .03)) return 0; holes.push({ wall: wall.w, u0, u1, z0, z1, deep, n }); return deep; }, sunk = (f, d) => d ? { L: f.L, at: (u, v, w = 0) => f.at(u, v, w - d) } : f;
  const [px, py] = photo.p, [qx, qy] = photo.q, L = photo.L, ux = (qx - px) / L, uy = (qy - py) / L, along = p => (p[0] - px) * ux + (p[1] - py) * uy, out = p => (p[0] - px) * uy - (p[1] - py) * ux, trim = linear(photo.trim) || WHITE, parts = complete(photo);
  const walls = chain.map(w => ({ w, f: frame(w.p, w.q, 0), a: along(w.p), b: along(w.q), d: (out(w.p) + out(w.q)) / 2 })).filter(w => w.b - w.a > .25), eave = Math.min(...chain.flatMap(w => [roofAt(h, w.p), roofAt(h, w.q)]));
  // the piece of wall a thing is on, and where along it. A narrow slanted piece shows its windows foreshortened, so they get their width back
  const on = p => { const u = cx(p); let w = null; for (const s of walls) if (u >= s.a - .05 && u <= s.b + .05 && (!w || s.d > w.d + .05)) w = s; w ||= walls.reduce((m, s) => Math.abs((s.a + s.b) / 2 - u) < Math.abs((m.a + m.b) / 2 - u) ? s : m); const k = w.f.L / (w.b - w.a), W = Math.min(wide(p) * k, w.f.L - .08); return { f: w.f, u: Math.max(W / 2 + .04, Math.min(w.f.L - W / 2 - .04, (u - w.a) * k)), w: W, s: w }; };
  const from = p => p.n > 1 ? MEASURED : p.n ? ESTIMATED : PREDICTED, tint = photo.trim ? ESTIMATED : INVENTED;
  const opening = (f, u, w, z0, z1, src, d = 0) => as(src, tint, () => {
    const g = sunk(f, d), a = g.at, t = z1 - z0; K.trim.quad(a(u - w / 2 - .09, z0 - .07, .04), a(u + w / 2 + .09, z0 - .07, .04), a(u + w / 2 + .09, z1 + .1, .04), a(u - w / 2 - .09, z1 + .1, .04), trim); K.glass.pane(g, u - w / 2, u + w / 2, z0, z1, .055, PANE); if (d) for (const [p, q, r, s] of [[u - w / 2, u - w / 2 + .06, z0, z1], [u + w / 2 - .06, u + w / 2, z0, z1], [u - w / 2, u + w / 2, z0, z0 + .07], [u - w / 2, u + w / 2, z1 - .06, z1]]) box(K.trim2, g, p, q, r, s, .04, .1, trim);
    if (R() < .4) { const l = .7 + R() * .5; K.lit.pane(g, u - w / 2, u + w / 2, z0, z1, .062, [l, .74 * l, .4 * l]); }
    const n = w > 1.25 ? Math.round(w / .85) : 1; for (let i = 1; i < n; i++) box(K.trim2, g, u - w / 2 + w * i / n - .035, u - w / 2 + w * i / n + .035, z0, z1, .05, .1, trim); if (t > 1.15) box(K.trim2, g, u - w / 2, u + w / 2, z0 + t * .5 - .03, z0 + t * .5 + .03, .05, .1, trim);
    box(K.trim2, f, u - w / 2 - .14, u + w / 2 + .14, z0 - .16, z0 - .06, 0, .15, trim); box(K.trim2, f, u - w / 2 - .14, u + w / 2 + .14, z1 + .08, z1 + .2, 0, .14, trim); for (const s of [-1, 1]) box(K.trim2, f, u + s * (w / 2 + .05) - .05, u + s * (w / 2 + .05) + .05, z0 - .06, z1 + .08, 0, .09, trim);
  });
  const clear = (p, ...not) => !parts.some(q => !not.includes(q) && q.k !== 'steps' && q.u[0] < p.u[1] && q.u[1] > p.u[0] && q.z[0] < p.z[1] && q.z[1] > p.z[0]), bays = baysOf(parts, (a, c) => on(a).s !== on(c).s), inBay = new Set();
  for (const b of bays) {
    const w = on({ u: b.u }), f = w.f, k = v => v - w.s.a, floor = Math.min(groundAt(...f.at(k(b.u[0]), 0, .6)), groundAt(...f.at(k(b.u[1]), 0, .6))), under = { u: b.u, z: [floor, b.z[0]] }; if (b.u[0] < w.s.a - .3 || b.u[1] > w.s.b + .3) continue; // runs past the end of this wall
    let z0 = b.z[0] - floor < 2 && clear(under, ...b.w) ? floor - .5 : b.z[0]; const z1 = Math.min(eave - .1, b.z[1]); if (z1 - z0 < 1.4) continue;
    const pts = [[k(b.u[0]), 0], [k(b.inner[0]), b.deep], [k(b.inner[1]), b.deep], [k(b.u[1]), 0]], abs = pts.map(([u, d]) => f.at(u, 0, d).slice(0, 2)), side = [0, 1, 2].map(i => frame(abs[i], abs[i + 1], 0)); standSolid(h, abs, z1, z0);
    as(PREDICTED, wallFrom, () => side.forEach((g, i) => { const cut = []; for (const set of b.sets) { const p = set[i], w = i === 1 ? Math.min(wide(p), g.L - .16) : g.L * .68, o = { u0: g.L / 2 - w / 2, u1: g.L / 2 + w / 2, v0: p.z[0], v1: Math.min(p.z[1], z1 - .25) }; p.deep = 0; if (o.v0 > z0 + .05 && o.v1 - o.v0 > .3 && !cut.some(q => q.v0 < o.v1 && q.v1 > o.v0)) { cut.push(o); p.deep = .08; } } cutWall(K.wall, g, z0, [[0, z1], [g.L, z1]], cut, [[-1e9, wallC]]); for (const o of cut) K.wall.niche(g, o.u0, o.u1, o.v0, o.v1, -.08, 0, WALL); })); as(PREDICTED, tint, () => { for (const z of [z0, z1]) K.plain.quad(...pts.map(([u, d]) => f.at(u, z, d)), z === z1 ? trim.map(v => v * .6) : trim); for (const g of side) { box(K.trim2, g, -.06, g.L + .06, z1 - .2, z1 + .03, 0, .16, trim); box(K.trim2, g, -.04, g.L + .04, Math.max(z0, b.z[0]) - .02, Math.max(z0, b.z[0]) + .14, 0, .1, trim); } });
    for (const set of b.sets) set.forEach((p, i) => { inBay.add(p); const g = side[i]; opening(g, g.L / 2, i === 1 ? Math.min(wide(p), g.L - .16) : g.L * .68, p.z[0], Math.min(p.z[1], z1 - .25), from(p), p.deep); });
  }
  for (const p of parts) if (p.k === 'window' && !inBay.has(p)) { const w = on(p), top = roofAt(h, w.f.at(w.u, 0, 0)) - .15, g = groundAt(...w.f.at(w.u, 0, .5)), z0 = Math.max(p.z[0], g + .05), z1 = Math.min(p.z[1], top); if (z1 - z0 > .35 && w.w > .25) opening(w.f, w.u, w.w, z0, z1, from(p), free(w.s, w.u - w.w / 2, w.u + w.w / 2, z0, z1, .1, p.n)); else if (h.band && p.z[0] > top - .3) dormer(w, p); }
  const dormer = (w, p) => { const g = dormerAt({ K, h, f: w.f, u: w.u, w: w.w, z0: p.z[0], z1: p.z[1], zero: 0, trim, as, src: from(p), tint }); if (g) opening(g, w.u, w.w, p.z[0], p.z[1], from(p)); };
  const doorC = linear(photo.door) || LEAF, doorFrom = photo.door ? ESTIMATED : INVENTED, gateC = linear(photo.gate) || wallC.map(v => v * .85), stairs = parts.filter(p => p.k === 'steps'), used = new Set();
  // a flight of steps from a landing down to the ground in front, no longer than the space up to the road
  const flight = (w, half, z, src) => {
    const f = w.f, low = d => groundAt(...f.at(w.u, 0, d).slice(0, 2)), room = Math.max(.6, roomAt(f, f.L, roadAt, 6)), land = Math.min(1.1, room * .3), rise = z - low(land + 1.5); if (rise < .12) return; const n = Math.max(1, Math.round(rise / .175)), tr = Math.max(.17, Math.min(.3, (room - land) / n));
    as(src, INVENTED, () => { box(K.trim, f, w.u - half, w.u + half, low(.3) - .5, z, 0, land, STONE); standBox(h, f, 0, w.u - half, w.u + half, 0, land, z); for (let i = 0; i < n + 12; i++) { const v = z - (i + 1) * rise / n, d = land + i * tr, g = low(d); if (v < g + .03 || d > room) break; box(K.trim, f, w.u - half, w.u + half, g - .4, v, d, d + tr + .01, STONE); standBox(h, f, 0, w.u - half, w.u + half, d, d + tr + .02, v); if (rise > .7) for (const s of [-1, 1]) box(K.trim2, f, w.u + s * (half + .08) - .08, w.u + s * (half + .08) + .08, g - .4, v + .5, d, d + tr + .01, STONE.map(c => c * 1.15)); } });
  };
  for (const p of parts) if (p.k === 'door' || p.k === 'garage') {
    const w = on(p), f = w.f, g = groundAt(...f.at(w.u, 0, .6).slice(0, 2)), src = from(p); let z0 = p.z[0]; const stair = stairs.find(s => cx(p) > s.u[0] - .8 && cx(p) < s.u[1] + .8 && Math.abs(s.z[1] - z0) < 1); if (Math.abs(z0 - g) < .45 && !stair || z0 < g) z0 = g; const z1 = Math.max(p.z[1], z0 + 1.9), W = w.w;
    if (p.k === 'garage') as(src, photo.gate ? ESTIMATED : INVENTED, () => { const d = free(w.s, w.u - W / 2, w.u + W / 2, z0 - .1, z1, .16, p.n), f0 = f; { const f = sunk(f0, d); for (const s of [w.u - W / 2 - .1, w.u + W / 2]) box(K.trim, f0, s, s + .1, z0 - .4, z1 + .1, 0, .06, trim); box(K.trim, f0, w.u - W / 2, w.u + W / 2, z1, z1 + .1, 0, .06, trim); box(K.trim, f, w.u - W / 2, w.u + W / 2, z0 - .4, z1, .04, .09, gateC); const n = Math.max(2, Math.round((z1 - z0) / .55)); for (let i = 1; i < n; i++) box(K.trim2, f, w.u - W / 2, w.u + W / 2, z0 + (z1 - z0) * i / n - .015, z0 + (z1 - z0) * i / n + .015, .09, .105, gateC.map(v => v * .5)); } });
    else { const tall = z1 - z0 > 2.45, top = tall ? z0 + 2.1 : z1, leaf = Math.min(W, 2.2); const d = free(w.s, w.u - leaf / 2, w.u + leaf / 2, z0, z1, .22, p.n), back = sunk(f, d); as(src, doorFrom, () => { for (const s of [w.u - leaf / 2 - .12, w.u + leaf / 2]) box(K.trim, f, s, s + .12, z0 - .05, z1 + .12, 0, .07, trim); box(K.trim, f, w.u - leaf / 2, w.u + leaf / 2, z1, z1 + .12, 0, .07, trim); doorLeaf(K, back, w.u, leaf / 2, z0, top, .1, doorC, own, true); if (tall) { box(K.trim2, back, w.u - leaf / 2, w.u + leaf / 2, top, top + .08, .04, .12, trim); K.glass.pane(back, w.u - leaf / 2, w.u + leaf / 2, top + .08, z1 - .02, .1, PANE, 2); } });
      if (stair) { used.add(stair); const s = on(stair); flight({ ...w, u: s.f === f ? (Math.max(s.u, w.u - .6) + Math.min(s.u, w.u + .6)) / 2 : w.u }, Math.max(.7, Math.min(1.6, wide(stair) / 2)), z0, from(stair)); } else if (z0 - g > .2) flight(w, Math.max(.65, leaf / 2 + .2), z0, PREDICTED); } // nobody flies to their front door
  }
  for (const s of stairs) if (!used.has(s) && high(s) > .5) { const w = on(s), z = s.z[1], near = parts.some(p => p.k === 'door' && Math.abs(cx(p) - cx(s)) < 2.5); if (!near && z - groundAt(...w.f.at(w.u, 0, .6).slice(0, 2)) > .3) flight(w, Math.max(.6, Math.min(1.6, wide(s) / 2)), z, from(s)); }
  return { rows: rowsOf(parts).length, seen: parts.filter(p => p.n).length, guessed: parts.filter(p => !p.n).length, bays: bays.length, holes };
}
const standSolid = (h, p, top, base) => { (h.solids ||= []).push({ p, top, base }); };

// ---------- fronts of any wall of any building (fronts.json with one entry for each stretch of wall)
// Everything the photos show on the wall f (a frame whose zero height is z0), in metres along it. Answers null where no photo shows this wall, else { parts, part: share of the wall that is covered }
export function onWall(seen, p, q, f, z0) {
  const L = f.L, ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L, out = []; let cover = 0; if (L < .6) return null;
  for (const s of seen) {
    if (s.vague || s.air && out.length) continue; // a picture that showed the colour but no clear windows, or a wall that a street photo already shows
    const sx = (s.q[0] - s.p[0]) / s.L, sy = (s.q[1] - s.p[1]) / s.L, turn = ux * sx + uy * sy; if (turn < .93) continue; const a = (p[0] - s.p[0]) * sx + (p[1] - s.p[1]) * sy, b = a + L * turn, off = [p, q].map(v => Math.abs((v[0] - s.p[0]) * sy - (v[1] - s.p[1]) * sx)); if (Math.max(...off) > 2.6) continue; const from = Math.max(a, 0), to = Math.min(b, s.L); if (to - from < .5) continue;
    cover += (to - from) / turn; s.all ||= complete(s); for (const o of s.all) { const m = (o.u[0] + o.u[1]) / 2; if (m < from - .05 || m > to + .05) continue; out.push({ k: o.k, n: o.n, u0: (o.u[0] - a) / turn, u1: (o.u[1] - a) / turn, v0: o.z[0] - z0, v1: o.z[1] - z0 }); }
  }
  return cover < Math.min(1.5, L * .3) ? null : { parts: out, part: Math.min(1, cover / L) };
}
// What the photographed walls of a building have in common, for its walls that no photo shows: the rows of windows with their height and size, and how far apart the windows stand
export function rhythm(seen) {
  const rows = [], gaps = [], wides = []; for (const s of seen) for (const r of rowsOf(s.parts)) { if (r.length < 2) continue; const l = [...r].sort((a, b) => cx(a) - cx(b)); for (let i = 1; i < l.length; i++) gaps.push(cx(l[i]) - cx(l[i - 1])); wides.push(...l.map(wide)); rows.push({ z0: mid(r.map(p => p.z[0])), z1: mid(r.map(p => p.z[1])), n: r.length }); }
  const out = []; for (const r of rows.sort((a, b) => b.n - a.n)) if (!out.some(o => r.z0 < o.z1 + .3 && r.z1 > o.z0 - .3)) out.push(r); const gap = mid(gaps.filter(g => g > 1)); return out.length && gap ? { rows: out, gap: Math.max(1.4, Math.min(7, gap)), w: mid(wides) } : null;
}

// A window that stands in a mansard band (h.band) is a dormer: its front is set back to where the band reaches its sill, and its sides and roof run back into the band.
// f is the wall's frame, with heights counted from zero; answers the frame of the dormer's front to put the window on, or null where the band never reaches the sill
export function dormerAt({ K, h, f, u, w, z0, z1, zero, trim, as, src, tint }) {
  const s = inside(h.p, f.at(u, 0, -.5)) ? 1 : inside(h.p, f.at(u, 0, .5)) ? -1 : 0 /* which way is into the house */; if (!s || bandAt(h, f.at(u, 0, -s * .3)) === Infinity) return null; /* only in a band */ const inAt = d => roofAt(h, f.at(u, 0, -s * d)) - zero, back = z => { let d = 0; while (d < 4 && inAt(d) < z) d += .05; return d; }, b0 = z0 - .3, zt = z1 + .35, d0 = back(b0), d1 = Math.max(d0 + .6, back(zt + .25)); if (d0 > 1.6 || w < .3) return null; /* a dormer stands on the steep part, near the wall: further in it would hang over a gentle roof */
  if (d1 > 3.5) return null; const half = w / 2 + .22, [e0, e1] = s > 0 ? [-d1, -d0] : [d0, d1], [c0, c1] = s > 0 ? [-d1, -d0 + .12] : [d0 - .12, d1];
  as(src, tint, () => { box(K.trim, f, u - half, u + half, b0, zt, e0, e1, trim); box(K.trim2, f, u - half - .1, u + half + .1, zt, zt + .18, c0, c1, trim.map(v => v * .55)); });
  return frame(f.at(0, 0, -s * d0).slice(0, 2), f.at(f.L, 0, -s * d0).slice(0, 2), f.at(0, 0, 0)[2]);
}
const inside = (P, p) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > p[1]) !== (P[j][1] > p[1]) && p[0] < (P[j][0] - P[i][0]) * (p[1] - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
