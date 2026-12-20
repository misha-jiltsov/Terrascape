// Where the trees of a forest stand. Satellites saw where trees cover the land (squares of 10 m); the spot, height and kind of each tree are made up by a rule.
// The same spot always gets the same trees.
import { clamp } from '../core/util.js';
import { trunkSpot } from '../rules/trees.js';
import { edgeOf } from '../data/streets.js';

export const CELL = 256, random = (a, b, c) => { let t = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647) | 0; t = Math.imul(t ^ t >>> 13, 1274126177); t = Math.imul(t ^ t >>> 16, 2246822519); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// How many of the trees are conifers, from latitude and height above the sea alone
const conifers = (lat, z) => { const a = Math.abs(lat); if (lat < -20) return .1; if (a < 23) return z > 2600 ? .6 : .02; if (a > 58) return .85; if (a > 45) return clamp(.25 + (z - 500) / 900, .2, .95); return clamp((z - 900) / 1200, .12, .9); };

// One square of forest. near: 10 numbers for each tree, for the models close by: x, height of the ground, z, tall, kind, chance, r, g, b, rank
// spot and look: what the small pictures far away need. rank: trees with a high rank are left out first with distance
// Courts, playgrounds and other hard ground of a place: nothing that is only guessed grows there. Answers whether a spot lies on one
export function hardSpots(list) {
  const B = 24, by = new Map(); for (const p of list) { const x = p.map(q => q[0]), y = p.map(q => q[1]); for (let i = Math.floor(Math.min(...x) / B); i <= Math.floor(Math.max(...x) / B); i++) for (let j = Math.floor(Math.min(...y) / B); j <= Math.floor(Math.max(...y) / B); j++) { const k = i * 100003 + j; (by.get(k) || by.set(k, []).get(k)).push(p); } }
  return (x, y) => (by.get(Math.floor(x / B) * 100003 + Math.floor(y / B)) || []).some(p => edgeOf(x, y, p) < .5);
}
export function plantCell({ land, HALF, about, ground, houseAt, onRoad, paved, hard, trees }, cx, cy) {
  const kerb = (x, y, sure) => paved ? trunkSpot(paved, houseAt, x, y, sure) : [x, y, false]; // beside the street, see rules/trees.js
  const { coverAt, tint, hole } = land, S = CELL, x0 = cx * S, y0 = cy * S, list = [], n = Math.floor(S / 10.5); let any = false;
  for (let j = 0; j < 8 && !any; j++) for (let i = 0; i < 8; i++) { const k = coverAt(x0 + (i + .5) * 32, y0 + (j + .5) * 32); if (k === 10 || k === 95 || k === 20) { any = true; break; } } if (!any && !trees) return null;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let a = cx * 64 + i, b = cy * 64 + j, x = x0 + (i + .1 + .8 * random(a, b, 1)) * S / n, y = y0 + (j + .1 + .8 * random(a, b, 2)) * S / n; if (Math.abs(x) > HALF - 3 || Math.abs(y) > HALF - 3 || (hole && Math.abs(x) < hole + 6 && Math.abs(y) < hole + 6)) continue;
    const k = coverAt(x, y), shrub = k === 20, from = trees ? trees.may(x, y, k, random(a, b, 3)) : 1; if (from < 0 || (!trees && k !== 10 && k !== 95 && !shrub)) continue; if ((shrub && random(a, b, 3) < .6) || land.wetOrBrook(x, y) || onRoad(x, y, shrub ? 2 : .4) || houseAt(x, y, 2) >= 0 || hard?.(x, y) || paved?.at(x, y).A < 0) continue; let street = false; if (!shrub) { const s = kerb(x, y); if (!s) continue; [x, y, street] = s; } const steep = Math.hypot(ground(x + 8, y) - ground(x - 8, y), ground(x, y + 8) - ground(x, y - 8)) / 16; if (steep > 1.1 && random(a, b, 8) < (steep - 1.1) * 2) continue; const c = tint(x, y), lum = (c[0] * .3 + c[1] * .55 + c[2] * .15) / 255; if (!shrub && lum > .5 && random(a, b, 4) < (lum - .5) * 4) continue;
    grow(x, y, c, lum, shrub, k, a, b, from, {}, street);
  }
  function grow(x, y, c, lum, shrub, k, a, b, from, known = {}, street = false) {
    const z = ground(x, y), high = z + about.sea, kind = known.kind >= 0 && known.kind !== undefined ? known.kind : !shrub && random(a, b, 5) < conifers(about.lat, high) * (street || k === 50 || onRoad(x, y, 8) ? .1 : 1) ? 1 : 0, v = random(a, b, 6), h = known.h > 1.5 ? known.h : shrub ? 1.2 + v * 1.8 : k === 95 ? 4 + v * 4 : (known.from !== undefined ? 7 + 8 * v : kind ? 11 + 13 * v : 9 + 11 * v) * (high > 1500 && Math.abs(about.lat) > 35 ? clamp(1 - (high - 1500) / 1400, .4) : 1), warm = (c[0] - c[2]) / 255, l = clamp(lum, .16, .45), t = random(a, b, 7);
    list.push([x, z, -y, h, kind, t, ...(kind ? [.045 + .06 * l + .02 * t, .08 + .11 * l + .02 * t, .035 + .035 * l] : [.06 + .15 * l * (1 + warm) + .035 * t, .105 + .22 * l + .03 * t, .025 + .07 * l]), random(a, b, 9), from]);
  }
  if (trees) for (const t of trees.list) if (Math.floor(t.x / S) === cx && Math.floor(t.y / S) === cy) { if (t.from && hard?.(t.x, t.y)) continue; const s = kerb(t.x, t.y, t.from === 0); if (!s) continue; const c = tint(t.x, t.y); grow(s[0], s[1], c, (c[0] * .3 + c[1] * .55 + c[2] * .15) / 255, false, 10, t.x * 10 | 0, t.y * 10 | 0, t.from, t, s[2]); }
  if (!list.length) return null; list.sort((p, q) => p[9] - q[9]); const spot = new Float32Array(list.length * 4), look = new Uint8Array(list.length * 4), near = new Float32Array(list.length * 10), from = new Uint8Array(list.length), box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  list.forEach((t, i) => { t[9] = i / list.length; near.set(t.slice(0, 10), i * 10); from[i] = t[10]; spot.set([t[0], t[1] - .2, t[2], t[3]], i * 4); look.set([clamp(t[6] * 1.5) * 255, clamp(t[7] * 1.5) * 255, clamp(t[8] * 1.5) * 255, t[4] * 128 + Math.floor(t[9] * 127)], i * 4); for (let e = 0; e < 3; e++) { box[e] = Math.min(box[e], t[e]); box[e + 3] = Math.max(box[e + 3], t[e] + (e === 1 ? t[3] : 0)); } });
  return { n: list.length, spot, look, near, from, box };
}
// The trees of a place as they are planted, for the squares of earth round their trunks (rules/finish.js), and how many had to move or found no room
export function trunksOf(place) {
  const { HALF, paved, hard, houseAt, trees } = place, spots = []; let moved = 0, lost = 0; if (!paved) return { spots, moved, lost }; const n = Math.ceil(HALF / CELL);
  for (let cy = -n; cy < n; cy++) for (let cx = -n; cx < n; cx++) { const r = plantCell(place, cx, cy); if (r) for (let i = 0; i < r.n; i++) spots.push([r.near[i * 10], -r.near[i * 10 + 2], r.near[i * 10 + 3]]); }
  for (const t of trees?.list || []) if (t.from === 0) { const s = trunkSpot(paved, houseAt, t.x, t.y, true); if (!s) lost++; else if (Math.hypot(s[0] - t.x, s[1] - t.y) > .05) moved++; } return { spots, moved, lost };
}
