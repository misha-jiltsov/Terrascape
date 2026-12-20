// Makes one plan per house front out of what the AI saw in several photos of it (read-fronts.mjs): where the windows, doors, garage doors, steps and bays are.
// The photos are laid over each other first, because each can be half a metre off. A thing counts when two photos agree, or when one sees it clearly and the others could not see that spot.
//   node photos/merge-fronts.mjs            writes fronts.json next to the place
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { RawImage } from '@huggingface/transformers';
import { WEB, WORK } from './photo-paths.mjs';
import { readLabels } from './photo-labels.mjs';
import { D, ground } from './photo-pose.mjs';
import { fromLab, frontOf, toLab, wallColour } from './facade-measure.mjs';

const LEAST = { window: .24, door: .22, garage: .22, steps: .24, shop: .3, balcony: .3, column: .3 };
const LAYER = k => ({ steps: 1, balcony: 2, column: 3 })[k] || 0; // what may stand in front of something else
const area = b => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]), meet = (a, b) => area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]), same = (a, b) => meet(a, b) / (area(a) + area(b) - meet(a, b) || 1);
const mid = l => { const s = [...l].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0; }, shift = (b, [x, y, k = 1]) => [b[0] * k + x, b[1] * k + y, b[2] * k + x, b[3] * k + y], undo = ([x, y, k = 1]) => [-x / k, -y / k, 1 / k];
const after = ([x, y, k], [X, Y, K]) => [x * K + X, y * K + Y, k * K]; // first one move, then the other

// Keeps the boxes that make sense on a front of this size, without doubles
function tidy(view, L, deep) {
  const out = []; for (const q of [...view.boxes].sort((a, b) => b.s - a.s)) {
    const w = q.b[2] - q.b[0], h = q.b[3] - q.b[1], cx = (q.b[0] + q.b[2]) / 2; if (q.s < LEAST[q.k] || cx < -.3 || cx > L + .3) continue;
    if (q.k === 'window' && (w < .35 || w > 4.2 || h < .45 || h > 4 || h / w < .28)) continue; if ((q.k === 'door' || q.k === 'garage') && (w < .6 || w > 6.5 || h < 1.4 || h > 4.4)) continue; if (q.k === 'steps' && (w < .7 || w > 6 || h < .4 || h > 5)) continue;
    if (q.k === 'shop' && (w < 1.2 || w > 12 || h < 1.4 || h > 5 || w * h > .5 * L * deep)) continue; if (q.k === 'balcony' && (w < .8 || w > 12 || h < .4 || h > 2.2)) continue; if (q.k === 'column' && (w < .2 || w > 1.6 || h < 2 || h / w < 2.5)) continue;
    const k = q.k === 'garage' ? 'door' : q.k; if (out.some(o => o.k === k && (same(o.b, q.b) > .4 || meet(o.b, q.b) > .75 * Math.min(area(o.b), area(q.b))))) continue;
    out.push({ k, b: q.b, s: q.s, g: q.k === 'garage' });
  } return out;
}
// Could this photo see the spot, or does a tree, a car or the sky lie over it? 0 to 1
function open(L, b, W, H) { let n = 0, free = 0; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const x = (b[0] + (b[2] - b[0]) * (i + .5) / 8 + 1) / W, y = (b[1] + (b[3] - b[1]) * (j + .5) / 8) / H; if (x < 0 || y < 0 || x >= 1 || y >= 1) continue; n++; const k = L.k[(y * L.h | 0) * L.w + (x * L.w | 0)]; if (k !== 1 && k !== 3 && k !== 7) free++; } return n ? free / n : 0; }

// base(u): height of the ground before the front, u metres from its left end
export function mergeFront(id, f, dir, base = () => f.z0 + .8) {
  const deep = f.top - f.z0, W = f.L + 2, V = f.views.map((v, i) => ({ ...v, q: tidy(v, f.L, deep), lab: readLabels(`${dir}${id}-${i}.lab`), d: [0, 0] })); if (!V.length) return null;
  // lay each photo over the one with the most in it: the small move that brings the most boxes together
  // A photo placed a little too near or too far also shows the front too large or too small, so a wide front may be stretched as well.
  const middle = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], score = (v, d, main) => { let s = -.12 * Math.hypot(d[0] + (d[2] - 1) * f.L / 2, d[1]) - 4 * Math.abs(d[2] - 1); for (const p of v.q) { const b = shift(p.b, d), [x, y] = middle(b); let m = 0; for (const q of main.q) if (p.k === q.k && Math.abs(x - q.m[0]) < 1.5 && Math.abs(y - q.m[1]) < 1.5) m = Math.max(m, same(b, q.b)); if (m > .35) s += m; } return s; };
  for (const v of V) { v.d = [0, 0, 1]; for (const q of v.q) q.m = middle(q.b); } const main = [...V].sort((a, b) => b.q.length * b.rival ** .25 - a.q.length * a.rival ** .25)[0];
  for (const v of V) { if (v === main) continue; let best = [0, 0, 1], most = .3; const stretch = f.L > 9 ? [.92, .935, .95, .96, .97, .98, .99, 1, 1.01, 1.02, 1.03, 1.04, 1.05, 1.065, 1.08] : [1], tried = new Set(); for (const k of stretch) for (const a of v.q) for (const b of main.q) if (a.k === b.k) { const d = [b.m[0] - a.m[0] * k, b.m[1] - a.m[1] * k, k]; if (Math.abs(d[0] + (k - 1) * f.L / 2) > 1.6 || Math.abs(d[1] + (k - 1) * deep / 2) > 1.6) continue; const key = `${Math.round(d[0] * 8)},${Math.round(d[1] * 8)},${k}`; if (tried.has(key)) continue; tried.add(key); const s = score(v, d, main); if (s > most) { most = s; best = d; } } v.d = best; v.agree = most; }
  // and then back so that on the whole nothing moves
  const back = undo([mid(V.map(v => v.d[0])), mid(V.map(v => v.d[1])), mid(V.map(v => v.d[2]))]); for (const v of V) v.d = after(v.d, back);
  const sets = []; for (const [i, v] of V.entries()) for (const q of v.q) { const b = shift(q.b, v.d); let best = null, m = .3; for (const s of sets) { if (s.k !== q.k || s.from.includes(i)) continue; const o = same(b, s.b); if (o > m) { m = o; best = s; } } if (best) { best.all.push(b); best.from.push(i); best.s.push(q.s); best.g += q.g ? 1 : 0; best.b = [0, 1, 2, 3].map(c => mid(best.all.map(a => a[c]))); } else sets.push({ k: q.k, b, all: [b], from: [i], s: [q.s], g: q.g ? 1 : 0 }); }
  const parts = []; for (const s of sets) { const could = V.filter(v => open(v.lab, shift(s.b, undo(v.d)), W, deep) > .6).length, n = s.from.length, top = Math.max(...s.s); if (n >= 2 ? could && n / Math.max(could, n) < .4 && top < .4 : top < .34 || could > 2) continue; parts.push({ k: s.k, g: s.g / n, u: [+s.b[0].toFixed(2), +s.b[2].toFixed(2)], z: [+(f.top - s.b[3]).toFixed(2), +(f.top - s.b[1]).toFixed(2)], n, could: Math.max(could, n), s: +top.toFixed(2) }); }
  // The model often calls a glazed door a window and a wide door a garage. Where a thing stands tells more: a garage is wide and level with the street, a door stands on the ground or at the head of steps.
  const steps = parts.filter(p => p.k === 'steps'), box = p => [p.u[0], p.z[0], p.u[1], p.z[1]], wide = p => p.u[1] - p.u[0], high = p => p.z[1] - p.z[0], cx = p => (p.u[0] + p.u[1]) / 2; for (const p of parts) {
    if (!/^(door|garage|window|shop)$/.test(p.k)) continue; const g = base(cx(p)), foot = p.z[0] - g, stair = steps.find(q => cx(p) > q.u[0] - .8 && cx(p) < q.u[1] + .8 && Math.abs(q.z[1] - p.z[0]) < .9), stands = Math.abs(foot) < .5 || !!stair;
    if (p.k === 'door') { if (Math.abs(foot) < .9 && !stair && (wide(p) >= 2.1 || (p.g > .5 && wide(p) > 1.8))) p.k = 'garage'; else if (!stands && foot > .5) p.k = 'window'; /* nobody walks in half a metre or more above the street without steps: a shuttered window */ else if (wide(p) > 3.2) p.k = ''; }
    if (p.k === 'shop' && foot > 2.2) p.k = ''; // glass higher up is windows
    p.low = foot; p.stands = stands;
  }
  const keep = [], clash = (o, p) => { const a = box(o), b = box(p); return same(a, b) > .22 || meet(a, b) > .6 * Math.min(area(a), area(b)); }, rank = p => (p.k === 'door' || p.k === 'garage' ? p.stands ? 2.2 : .6 : 1) * (p.n + p.s);
  for (const p of parts.filter(p => p.k && p.z[1] > base(cx(p)) + (p.k === 'steps' ? .2 : 1)).sort((a, b) => rank(b) - rank(a))) if (!keep.some(o => LAYER(p.k) === LAYER(o.k) && clash(o, p))) keep.push(p);
  for (const p of keep) { delete p.g; delete p.low; delete p.stands; }
  // a column stands between windows, not across them, and was seen twice or has others of its size beside it
  const cols = keep.filter(p => p.k === 'column'), wins = keep.filter(p => p.k === 'window'); for (const p of cols) { const like = cols.some(q => q !== p && Math.abs(q.z[0] - p.z[0]) < .7 && Math.abs(q.z[1] - p.z[1]) < .7), across = wins.filter(w => { const a = box(p), b = box(w); return meet(a, b) > .2 * Math.min(area(a), area(b)); }).length; if (across || (p.n < 2 && !like)) keep.splice(keep.indexOf(p), 1); }
  SHUT.n += shutters(keep).length; columns(keep);
  neat(keep);
  const NU = Math.max(4, Math.round(f.L / .8)), NZ = Math.max(6, Math.round(deep / .8)), blind = Array.from({ length: NU * NZ }, (_, i) => { const a = (i % NU) / NU * f.L, b = (i / NU | 0) / NZ * deep; return V.some(v => open(v.lab, shift([a, b, a + f.L / NU, b + deep / NZ], undo(v.d)), W, deep) > .5) ? 0 : 1; }).join(''); // where no photo could look
  return { L: f.L, top: f.top, z0: f.z0, blind: [NU, NZ, blind], parts: keep, views: V.map(v => ({ photo: v.photo, source: v.source || 'Mapillary', licence: v.licence || 'CC BY-SA 4.0', author: v.author, year: v.year, page: v.page, d: v.d.map(n => +n.toFixed(3)) })), seen: +(Array.from({ length: 60 }, (_, i) => { const b = [(i % 10) / 10 * f.L, 1.5 + (i / 10 | 0) / 6 * (deep - 2.3)]; return V.some(v => open(v.lab, shift([b[0], b[1], b[0] + f.L / 10, b[1] + (deep - 2.3) / 6], undo(v.d)), W, deep) > .6); }).filter(Boolean).length / 60).toFixed(2) };
}
// Each photo is off by a hand's breadth in its own way, so windows of one storey come out a little up and down. Builders put them level: sills and heads that nearly line up are lined up
function neat(parts) {
  const win = parts.filter(p => p.k === 'window'), level = (get, set, gap, by) => { const l = [...win].sort((a, b) => by(a) - by(b)), rows = []; for (const p of l) { const r = rows.at(-1); if (r && by(p) - by(r[0]) < gap) r.push(p); else rows.push([p]); } for (const r of rows) if (r.length > 1) { const m = mid(r.map(get)); for (const p of r) if (Math.abs(get(p) - m) < gap) set(p, m); } };
  for (const e of [0, 1]) level(p => p.z[e], (p, v) => { p.z[e] = +v.toFixed(2); }, .3, p => p.z[e]);
  for (const e of [0, 1]) level(p => p.u[e], (p, v) => { p.u[e] = +v.toFixed(2); }, .22, p => p.u[e]);
}
// Colours of the wall, the trim round the windows, the door and the garage door, from the photos themselves. Taken from the photos with ordinary light where there are any
// Shutters open beside a window look like narrow windows to the AI model. One is taken for a shutter where it is at most 0.6 as wide as a window it touches (or overlaps),
// at the same height (35 cm), and the model was no surer of it than of that window. Answers the shutters (and stray narrow windows, below) taken out of parts
export const SHUT = { n: 0 }, WB = { white: 0, road: 0, sun: 0 };
export function shutters(parts) {
  const wins = parts.filter(p => p.k === 'window'), wide = p => p.u[1] - p.u[0], out = wins.filter(p => wins.some(q => q !== p && wide(p) <= .6 * wide(q) && Math.abs(q.z[0] - p.z[0]) < .35 && Math.abs(q.z[1] - p.z[1]) < .35 && Math.max(q.u[0] - p.u[1], p.u[0] - q.u[1]) < .3 && p.s <= q.s + .05));
  /* windows of a front stand in columns, one above the other: on a front with three rows or more, a window narrower than most that lines up with no window on another row,
     and that the model was not sure of, is most likely a shutter or a reflection */
  const left = wins.filter(p => !out.includes(p)), cz = p => (p.z[0] + p.z[1]) / 2, cx = p => (p.u[0] + p.u[1]) / 2, rows = new Set(left.map(p => Math.round(cz(p) / 1.5))), usual = left.map(wide).sort((a, b) => a - b)[left.length >> 1];
  if (rows.size >= 3) for (const p of left) if (wide(p) < .8 * usual && p.n <= 2 && !left.some(q => q !== p && Math.abs(cz(q) - cz(p)) > 1.2 && Math.abs(cx(q) - cx(p)) < .35)) out.push(p);
  for (const p of out) if (parts.includes(p)) parts.splice(parts.indexOf(p), 1); return out;
}
// Windows of a front stand in columns and floors. Window middles within 0.5 m of each other make a column; a column with windows on two floors or more is a measured column.
// Each window in a measured column is moved onto the column's middle and given its usual width (where it is within a third of it). On a front with three floors
// or more, a window that is in no measured column, that overlaps one of them and that the model was not sure of (seen in two photos at most) is a shutter as wide
// as a window, and is left out. Answers [moved, dropped]
export const COLS = { moved: 0, dropped: 0, fronts: 0 };
export function columns(parts) {
  const wins = parts.filter(p => p.k === 'window'), cx = p => (p.u[0] + p.u[1]) / 2, cz = p => (p.z[0] + p.z[1]) / 2, wide = p => p.u[1] - p.u[0], floor = p => Math.round(cz(p) / 1.5), floors = new Set(wins.map(floor)); if (floors.size < 2) return [0, 0];
  const cols = []; for (const p of [...wins].sort((a, b) => cx(a) - cx(b))) { const c = cols.at(-1); if (c && cx(p) - mid(c.map(cx)) < .5) c.push(p); else cols.push([p]); }
  const real = cols.filter(c => new Set(c.map(floor)).size >= 2); let moved = 0, dropped = 0;
  for (const c of real) { const m = mid(c.map(cx)), w = mid(c.map(wide)); for (const p of c) { const ww = Math.abs(wide(p) - w) < w / 3 ? w : wide(p); if (Math.abs(cx(p) - m) > .02 || ww !== wide(p)) moved++; p.u = [+(m - ww / 2).toFixed(2), +(m + ww / 2).toFixed(2)]; } }
  // a measured column of narrow windows right beside a column of wider ones is a column of open shutters, one on every floor
  const usual = mid(wins.map(wide)); for (const c of real.slice()) { const m = mid(c.map(cx)), w = mid(c.map(wide)); if (w < .7 * usual && real.some(r => r !== c && mid(r.map(wide)) > 1.4 * w && Math.abs(mid(r.map(cx)) - m) - (mid(r.map(wide)) + w) / 2 < .35)) { for (const p of c) { parts.splice(parts.indexOf(p), 1); dropped++; } real.splice(real.indexOf(c), 1); } }
  // two measured columns that touch, much closer than the columns of the front stand apart, are one window and its open shutter, seen as two: they become one
  // window in the middle of the pair, as wide as the usual window of the front
  real.sort((a, b) => mid(a.map(cx)) - mid(b.map(cx))); const step = real.length >= 3 ? mid(real.slice(1).map((c, i) => mid(c.map(cx)) - mid(real[i].map(cx)))) : 0;
  for (let i = 0; step && i + 1 < real.length; i++) { const a = real[i], b = real[i + 1], ma = mid(a.map(cx)), mb = mid(b.map(cx)), wa = mid(a.map(wide)), wb = mid(b.map(wide)); if (mb - ma > .55 * step || mb - ma - (wa + wb) / 2 > .15) continue;
    const [keep, go] = a.reduce((s, p) => s + p.n, 0) >= b.reduce((s, p) => s + p.n, 0) ? [a, b] : [b, a], m = (ma + mb) / 2, w = Math.min(usual, wa + wb); for (const p of keep) p.u = [+(m - w / 2).toFixed(2), +(m + w / 2).toFixed(2)]; for (const p of go) { parts.splice(parts.indexOf(p), 1); dropped++; } real.splice(real.indexOf(go), 1); i--; }
  if (floors.size >= 3 && real.length >= 2) for (const c of cols) if (!real.includes(c)) for (const p of c) if (p.n <= 2 && real.some(r => { const m = mid(r.map(cx)), w = mid(r.map(wide)); return Math.abs(cx(p) - m) < (w + wide(p)) / 2 && Math.abs(cx(p) - m) > .25; })) { parts.splice(parts.indexOf(p), 1); dropped++; }
  // and in floors: windows whose sills are within 0.7 m of the next one's make one floor, and all take its middle sill and head
  const rows = []; for (const p of parts.filter(p => p.k === 'window').sort((a, b) => a.z[0] - b.z[0])) { const r = rows.at(-1); if (r && p.z[0] - r.at(-1).z[0] < .7) r.push(p); else rows.push([p]); }
  for (const r of rows) if (r.length >= 2) { const z0 = mid(r.map(p => p.z[0])), z1 = mid(r.map(p => p.z[1])); for (const p of r) if (Math.abs(p.z[0] - z0) > .02 || Math.abs(p.z[1] - z1) > .02) { p.z = [+z0.toFixed(2), +z1.toFixed(2)]; moved++; } }
  if (moved || dropped) COLS.fronts++; COLS.moved += moved; COLS.dropped += dropped; return [moved, dropped];
}
const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, byte = v => Math.round(255 * Math.min(1, Math.max(0, v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)));
const corrected = (lab, gain) => { const h = fromLab(lab); return toLab(...[1, 3, 5].map((i, k) => byte(lin(parseInt(h.slice(i, i + 2), 16)) * gain[k]))); };
// A wall colour counts only where two photos agree on it (within 14 in Lab): the colours of that pair and of all that agree with it
export function agreed(l) { let best = []; for (const a of l) { const near = l.filter(b => Math.hypot(...a.lab.map((v, i) => v - b.lab[i])) < 14); if (new Set(near.map(b => b.from)).size >= 2 && near.length > best.length) best = near; } return best.map(b => b.lab); }
async function colours(id, f, dir, r) {
  const got = { wall: [], trim: [], door: [], gate: [] }, W = f.L + 2, deep = f.top - f.z0; for (const [i, v] of f.views.entries()) {
    if (v.mid < 45) continue; /* too dark to tell anything */ const im = (await RawImage.read(`${dir}${id}-${i}.jpg`)).rgb(), L = readLabels(`${dir}${id}-${i}.lab`), w = im.width, h = im.height, d = undo(r.views[i].d), px = w / W, raw = new Uint8ClampedArray(im.data.length), g = 1 / (v.gamma || 1); for (let t = 0; t < raw.length; t++) raw[t] = 255 * (im.data[t] / 255) ** g;
    const roof = f.eave ? Math.max(0, f.top - f.eave) + .3 : 0, /* the cut-out reaches up to the ridge: above the eaves it is roof, not wall */ ok = new Uint8Array(w * h), kind = new Uint8Array(w * h), boxes = r.parts.map(p => ({ k: p.k, b: shift([p.u[0], f.top - p.z[1], p.u[1], f.top - p.z[0]], d) })); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = L.k[(y / h * L.h | 0) * L.w + (x / w * L.w | 0)], u = x / px - 1; kind[y * w + x] = c; if (u > .1 && u < f.L - .1 && y / px > roof && (c === 2 || c === 4)) ok[y * w + x] = 1; }
    const each = (b, out, hole, use) => { for (let y = Math.max(0, (b[1] - out) * px | 0); y < Math.min(h, (b[3] + out) * px); y++) for (let x = Math.max(0, (b[0] - out + 1) * px | 0); x < Math.min(w, (b[2] + out + 1) * px); x++) { const u = x / px - 1, z = y / px; if (hole !== null && u > b[0] - hole && u < b[2] + hole && z > b[1] - hole && z < b[3] + hole) continue; use(y * w + x); } }, middle = l => [0, 1, 2].map(c => mid(l.map(q => q[c]))), lab = t => toLab(raw[t * 3], raw[t * 3 + 1], raw[t * 3 + 2]);
    const ring = [], leaf = { door: [], garage: [] }; for (const { k, b } of boxes) { if (k === 'window') each(b, .16, .03, t => { if (ok[t]) ring.push(lab(t)); }); else if (leaf[k]) { const s = [b[0] + (b[2] - b[0]) * .25, b[1] + (b[3] - b[1]) * .4, b[2] - (b[2] - b[0]) * .25, b[3] - (b[3] - b[1]) * .15]; each(s, 0, null, t => { if (![1, 3, 7].includes(kind[t])) leaf[k].push(lab(t)); }); } if (!/steps|balcony/.test(k)) each(b, .18, null, t => { ok[t] = 0; }); }
    // awnings, signs and shop windows are not the wall: where there are floors above a shop, only those count
    const upper = ok.slice(); if (deep > 9) for (let t = Math.max(0, (deep - 5.5) * px | 0) * w; t < w * h; t++) upper[t] = 0; const c = (deep > 9 && wallColour({ W: w, H: h, ok: upper, cls: kind, data: raw })) || wallColour({ W: w, H: h, ok, cls: kind, data: raw });
    /* sun and shade on the same wall: where the brightest part of the wall is half as bright again as the darker part, the wall is in part in the sun, and its
       colour is read from the sunlit part only (the shade only darkens it) */
    let sunny = c; { const Y = [], at = []; for (let t = 0; t < w * h; t++) if (ok[t]) { Y.push(raw[t * 3] + raw[t * 3 + 1] + raw[t * 3 + 2]); at.push(t); } if (Y.length > 400) { const S = [...Y].sort((a, b) => a - b), lo = S[S.length * .3 | 0], hi = S[S.length * .85 | 0]; if (hi > 1.5 * lo) { const lit = new Uint8Array(w * h), cut = S[S.length * .7 | 0]; at.forEach((t, i) => { if (Y[i] >= cut) lit[t] = 1; }); sunny = wallColour({ W: w, H: h, ok: lit, cls: kind, data: raw }) || c; if (sunny !== c) WB.sun++; } } }
    /* the street at the foot of the wall (asphalt, paving) is close to grey: the tint it has in this photo is the tint of the light, and is taken out of the wall. An all-round camera that keeps the sky bright makes the whole street darker than a well lit photo (middle about 140): such a photo is brightened by as much, up to 3 times */
    const road = []; for (let y = h >> 1; y < h; y++) for (let x = 0; x < w; x += 2) { const t = y * w + x; if (kind[t] === 6) road.push([0, 1, 2].map(k => lin(raw[t * 3 + k]))); }
    /* better than the street: things that are white, the frames round windows and the white paint on the road. The brightest few of these, if close to grey
       in this photo, show the colour of the light; they are turned white, and the wall with them */
    const white = [], bright = q => (q[0] + q[1] + q[2]) / 3, near = q => Math.max(...q) / Math.max(.002, Math.min(...q)) < 1.2 && Math.max(...q) < lin(248) /* not burnt out */; for (const q of road) if (bright(q) > lin(175) && near(q)) white.push(q);
    for (const { k, b } of boxes) if (k === 'window') { const e = .1; each(b, 0, null, t => { const x = t % w, y = t / w | 0, u = x / px - 1, z = y / px; if (u - b[0] > e && b[2] - u > e && z - b[1] > e && b[3] - z > e) return; if (kind[t] !== 2 && kind[t] !== 4) return; /* the frame, not the glass and the sky in it */ const q = [0, 1, 2].map(c => lin(raw[t * 3 + c])); if (bright(q) > lin(175) && near(q)) white.push(q); }); }
    white.sort((a, b) => bright(b) - bright(a)); const top = white.slice(0, Math.max(1, white.length >> 2));
    if (sunny && top.length >= 40) { const c = sunny; const seen = [0, 1, 2].map(k => mid(top.map(q => q[k]))), grey = bright(seen), light = Math.min(2.5, Math.max(1, lin(225) / grey)), gain = seen.map(v => light * Math.min(1.1, Math.max(.9, grey / Math.max(.002, v)))); /* white paint is seldom quite white: its tint is taken out by a tenth at most */ got.wall.push({ lab: corrected(c.lab, gain), from: v.photo, by: 'white' }); WB.white++; }
    else if (sunny && road.length > 60) { const c = sunny; WB.road++; const seen = [0, 1, 2].map(k => mid(road.map(q => q[k]))), grey = (seen[0] + seen[1] + seen[2]) / 3, light = Math.min(3, Math.max(1, lin(155) / lin(v.mid))), gain = seen.map(v => light * Math.min(1.15, Math.max(.87, grey / Math.max(.002, v)))); got.wall.push({ lab: corrected(c.lab, gain), from: v.photo }); }
  } got.wall = agreed(got.wall); for (const [k, l] of Object.entries(got)) if (l.length) { const c = [0, 1, 2].map(i => mid(l.map(q => q[i]))); c[0] = Math.min(93, Math.max(k === 'wall' || k === 'trim' ? 32 : 12, c[0])); r[k] = fromLab(c); }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = WORK + 'round/', found = JSON.parse(fs.readFileSync(dir + 'found.json', 'utf8')), fronts = {}; for (const [id, f] of Object.entries(found)) { if (!f.views.length) continue; const h = f.p ? null : D.houses.find(h => String(h.id) === id), w = f.p ? { p: f.p, q: f.q, L: f.L } : h && frontOf(h); if (!w) continue; const r = mergeFront(id, f, dir, u => ground(w.p[0] + (w.q[0] - w.p[0]) * u / w.L, w.p[1] + (w.q[1] - w.p[1]) * u / w.L)); if (r && r.parts.length) { r.p = w.p; r.q = w.q; r.read = [...new Set(f.views.filter(v => v.boxes).map(v => v.by || 'grounding-dino'))]; /* which reader saw it */ if (f.of !== undefined) { r.of = f.of; r.eave = f.eave; } await colours(id, f, dir, r); fronts[id] = r; } }
  const all = Object.values(fronts), n = k => all.filter(f => f.parts.some(p => p.k === k)).length; fs.writeFileSync(WEB + 'fronts.json', JSON.stringify({ ...(l => ({ source: [...new Set(l.map(v => v.source))].join(', '), licence: [...new Set(l.map(v => v.licence))].join(', ') }))(all.flatMap(f => f.views)), fronts }));
  console.log(`${Object.keys(found).length} fronts read, ${Object.values(found).filter(f => f.views.length).length} with a photo, ${n('window')} with windows, ${n('door')} with a door, ${n('garage')} with a garage, ${n('steps')} with steps; ${all.reduce((s, f) => s + f.parts.length, 0)} things, ${all.reduce((s, f) => s + f.parts.filter(p => p.n > 1).length, 0)} of them in two or more photos${SHUT.n ? `; ${SHUT.n} narrow windows beside wider ones were taken for open shutters` : ''}; window columns: ${COLS.moved} windows set in line on ${COLS.fronts} fronts, ${COLS.dropped} left out; wall light from white things in ${WB.white} photos, from the street in ${WB.road}; walls read from their sunlit part in ${WB.sun}`);
}
