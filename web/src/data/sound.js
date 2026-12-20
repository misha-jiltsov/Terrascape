// Checks every building before anything is drawn, and puts right what cannot be true: parts that hang in the air, and roofs far too high for their width.
// Runs on every place when it opens, so places built by an older version are put right as well. Answers counts for the report in the Console.
import { neighbours } from '../scene/facade.js';
const inside = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const area = p => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return Math.abs(s / 2); }, round = v => +v.toFixed(2);
const toLine = (x, y, [a, b], [c, d]) => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1))); return Math.hypot(x - a - t * u, y - b - t * v); };
const boxOf = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of p) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); } return [a, b, c, d]; };
export const topOf = h => h.roof.k === 'flat' ? h.roof.z : h.roof.r, floorOf = h => h.g + (h.low || 0);
// Width of a building across its ridge, and the length along it
function across(h) { const r = h.roof, vs = h.p.map(q => q[0] * r.nx + q[1] * r.ny), us = h.p.map(q => -q[0] * r.ny + q[1] * r.nx), v = Math.max(...vs) - Math.min(...vs), u = Math.max(...us) - Math.min(...us); return [v, u]; }
const PROUD = /church|cathedral|chapel|mosque|temple|shrine|tower|monument|castle|religious/; // may have a spire

// Spots inside an outline, a few metres apart, to see what lies below it
function spots(p, b) { const out = [], n = 4; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = b[0] + (i + .5) * (b[2] - b[0]) / n, y = b[1] + (j + .5) * (b[3] - b[1]) / n; if (inside(x, y, p)) out.push([x, y]); } for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; out.push([(p[i][0] + q[0]) / 2, (p[i][1] + q[1]) / 2]); } return out; }

// ---------- buildings on water, twice in the same spot, or sticking out of their own building
const FLOATS = /boat|ship|vessel|barge|ferry/i, HULL = /^(HMS|HMY|MV|MS|SS|PS|TS|RMS|USS|USCGC|HNLMS|HDMS|HMCS|FS|RRS)\s/, SURE = /^(map|laser|floors|model)$/;
// How much of an outline a question is true for, 0 to 1, asked at up to some hundred spots
function share(p, yes, box = boxOf(p)) { const s = Math.max(.7, Math.sqrt((box[2] - box[0]) * (box[3] - box[1]) / 150)); let n = 0, k = 0; for (let y = box[1] + s / 2; y < box[3]; y += s) for (let x = box[0] + s / 2; x < box[2]; x += s) if (inside(x, y, p)) { n++; if (yes(x, y)) k++; } return n ? k / n : yes((box[0] + box[2]) / 2, (box[1] + box[3]) / 2) ? 1 : 0; }
const flatten = (h, top) => { h.roof = { k: 'flat', z: round(top), ...(h.roof.e !== undefined ? { e: h.roof.e } : {}) }; h.h = +(top - h.g).toFixed(1); delete h.floors; };
const spot = h => { const b = boxOf(h.p); return { x: round((b[0] + b[2]) / 2), y: round((b[1] + b[3]) / 2), id: h.osm || h.id, name: h.name, use: h.use, how: h.how }; };

// Ships are as high as ships, what people mapped on piles stays, and an outline that nobody named, described or measured is a mistake of the map: nothing is built there.
// Long and narrow, low, and with water on all sides: that lies at anchor, whatever the map calls it. Moored ships are mapped as buildings, often without saying that they are ships.
function afloat(h, wet) {
  if (h.part || h.step || h.low || /pier|jetty|terminal/i.test(h.name || '') || topOf(h) - h.g > 14) return false; const b = boxOf(h.p); if (share(h.p, wet, b) < .95) return false;
  let m = [0, 0]; for (const q of h.p) m = [m[0] + q[0] / h.p.length, m[1] + q[1] / h.p.length]; let l = 0, w = 1e9; for (let a = 0; a < Math.PI; a += Math.PI / 24) { const v = h.p.map(q => (q[0] - m[0]) * Math.cos(a) + (q[1] - m[1]) * Math.sin(a)), d = Math.max(...v) - Math.min(...v); l = Math.max(l, d); w = Math.min(w, d); } return w < 25 && l > 9 && l > 2 * w;
}
function offWater(houses, wet, count) {
  return houses.filter(h => {
    if (afloat(h, wet)) { h.boat = 1; count.afloat++; }
    if (h.part || h.step || h.low || SURE.test(h.how || 'laser') && !FLOATS.test(h.use || '') || share(h.p, wet) < .6) return true; const b = boxOf(h.p), top = topOf(h), say = what => count.list.push({ what, ...spot(h) });
    if (FLOATS.test(h.use || '') || HULL.test(h.name || '')) { const l = Math.hypot(b[2] - b[0], b[3] - b[1]), z = h.g + Math.max(2.4, Math.min(9, l * .1)); if (!SURE.test(h.how) && top > z) { flatten(h, z); count.boats++; say('a ship as high as a house, lowered'); } h.boat = 1; return true; }
    if (h.name || h.use || h.floors) { if (top > h.g + 4.5) { flatten(h, h.g + 4); count.piers++; say('something mapped on the water whose height nobody gave: one storey now'); } h.pier = 1; return true; }
    count.water++; say('an outline in the water that nobody named or measured, left out'); return false;
  });
}

// Two outlines for one building, from two maps. The one that more is known about stays; a tower that rises from a lower building is no double.
function single(houses, count) {
  const S = 40, cells = new Map(), list = houses.filter(h => !h.part && !h.step && !(h.low > 0)), box = new Map(list.map(h => [h, boxOf(h.p)])), size = new Map(list.map(h => [h, area(h.p)])), gone = new Set(), rank = h => (h.roof.e !== undefined || h.how === 'laser' ? 8 : { map: 7, floors: 5, picture: 4, near: 2 }[h.how] || 1) * 10 + (h.name ? 3 : 0) + (h.use ? 2 : 0) + (h.found ? -20 : 0);
  for (const h of list) { const b = box.get(h); for (let j = Math.floor(b[1] / S); j <= Math.floor(b[3] / S); j++) for (let i = Math.floor(b[0] / S); i <= Math.floor(b[2] / S); i++) { const k = i * 100003 + j; (cells.get(k) || cells.set(k, []).get(k)).push(h); } }
  const asked = new Set(); for (const l of cells.values()) for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) { const [a, b] = size.get(l[i]) < size.get(l[j]) ? [l[i], l[j]] : [l[j], l[i]], p = box.get(a), q = box.get(b); if (p[0] > q[2] || p[2] < q[0] || p[1] > q[3] || p[3] < q[1] || gone.has(a) || gone.has(b)) continue;
    const w = Math.min(p[2], q[2]) - Math.max(p[0], q[0]), d = Math.min(p[3], q[3]) - Math.max(p[1], q[1]); if (w * d < size.get(a) * .5) continue; const k = `${a.id},${b.id}`; if (asked.has(k)) continue; asked.add(k);
    const over = share(a.p, (x, y) => inside(x, y, b.p), p); if (over < .5) continue; const alike = size.get(a) > size.get(b) * .6, guess = !SURE.test(a.how || 'laser'); if (!alike && !guess && topOf(a) > topOf(b) + 2.5) continue;
    const out = alike && rank(a) > rank(b) ? b : a, keep = out === a ? b : a; gone.add(out); count.twice++; keep.name ||= out.name; keep.use ||= out.use; count.list.push({ what: 'a second outline of the same building, left out', ...spot(out) }); }
  return gone.size ? houses.filter(h => !gone.has(h) && !(h.step && [...gone].some(g => g.id === h.of))) : houses;
}

// Moves an outline inwards by a distance, or null where it would fold over itself
function inset(p, d) {
  const n = p.length, s = p.reduce((t, q, i) => { const r = p[(i + 1) % n]; return t + q[0] * r[1] - r[0] * q[1]; }, 0) > 0 ? 1 : -1, u = p.map((q, i) => { const r = p[(i + 1) % n], l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1; return [(r[0] - q[0]) / l, (r[1] - q[1]) / l]; });
  const out = p.map((q, i) => { const a = u[(i + n - 1) % n], b = u[i], m = [-(a[1] + b[1]) * s, (a[0] + b[0]) * s], c = m[0] * m[0] + m[1] * m[1]; if (c < .4) return null; return [q[0] + m[0] * 2 * d / c, q[1] + m[1] * 2 * d / c]; }); if (out.some(q => !q)) return null;
  return out.every((q, i) => { const r = out[(i + 1) % n]; return (r[0] - q[0]) * u[i][0] + (r[1] - q[1]) * u[i][1] > .05; }) ? out : null;
}
// The part of an outline that lies inside a rectangle given by its corners in order
function within(p, rect) { const s = rect.reduce((t, q, i) => { const r = rect[(i + 1) % 4]; return t + q[0] * r[1] - r[0] * q[1]; }, 0) > 0 ? 1 : -1; let out = p; for (let i = 0; i < rect.length && out.length > 2; i++) { const a = rect[i], b = rect[(i + 1) % rect.length], f = q => s * ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])), next = []; out.forEach((q, k) => { const r = out[(k + 1) % out.length], v = f(q), w = f(r); if (v >= 0) next.push(q); if (v * w < 0) { const t = v / (v - w); next.push([q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]); } }); out = next; } return out.filter((q, i) => { const r = out[(i + 1) % out.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > .05; }); }

// The upper floors that the laser found were built as plain rectangles. On a curved or crooked building such a box sticks out over the street.
// Each is fitted again: the building's own outline, moved inwards; the part of it inside the box; or the box itself where it stays inside. What covers the measured roof best is taken, and what covers none of it well is left out.
// above(x, y): the measured height of the surface
function fitSteps(houses, above, count) {
  const base = new Map(); for (const h of houses) if (!h.step && !h.part) base.set(h.id, h); const bad = new Set();
  const whole = (h, o) => { const round = o.p.reduce((s, a, i) => { const b = o.p[(i + 1) % o.p.length]; return s + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0); if (o.roof.k !== 'flat' || (area(o.p) - area(h.p)) / round > .65) return false; o.roof = h.roof; if (o.floors && (topOf(o) - o.g) / o.floors > 5) o.floors = undefined; bad.add(h); count.whole++; return true; };
  for (const h of houses) { if (!h.step) continue; const o = base.get(h.of); if (!o) continue; const out = 1 - share(h.p, (x, y) => inside(x, y, o.p));
    // upper floors that cover the whole building are no second box on top of it: the building simply is that high
    if (out < .07 && whole(h, o)) continue;
    if (out < .02 && h.p.length > 4) continue; const tries = [], part = within(o.p, h.p); if (part.length > 2 && area(part) > 25) tries.push(part); if (out < .02) tries.push(h.p);
    if (above) { const cut = h.g + h.low + (topOf(h) - h.g - h.low) / 2, b = boxOf(o.p), s = Math.max(.6, Math.sqrt((b[2] - b[0]) * (b[3] - b[1]) / 2500)), pts = []; for (let y = b[1] + s / 2; y < b[3]; y += s) for (let x = b[0] + s / 2; x < b[2]; x += s) if (inside(x, y, o.p)) pts.push([x, y, above(x, y) > cut]);
      for (const d of [.4, 1, 1.8, 2.8, 4, 5.5, 7.5, 10]) { const q = inset(o.p, d); if (!q) break; tries.push(q); }
      // the roofs of one building that reach as high elsewhere belong to another box, so only what is near this one counts
      const c = boxOf(h.p), mine = pts.filter(q => q[0] > c[0] - 3 && q[1] > c[1] - 3 && q[0] < c[2] + 3 && q[1] < c[3] + 3 || !q[2]), fit = p => { let both = 0, any = 0; for (const [x, y, up] of mine) { const i = inside(x, y, p); if (i && up) both++; if (i || up) any++; } return any ? both / any : 0; };
      let best = null; for (const p of tries) { const f = fit(p); if (!best || f > best.f + .02) best = { f, p }; } if (best && best.f > .5) { if (out > .02 || best.p !== h.p) { count.steps += out > .02; h.p = best.p.map(q => q.map(round)); h.walls = h.p.map(() => 1); } whole(h, o); continue; }
    } else if (tries.length) { h.p = tries[0].map(q => q.map(round)); h.walls = h.p.map(() => 1); count.steps++; continue; }
    bad.add(h); count.boxes++; count.list.push({ what: 'a box on a roof that the measured roof does not show, left out', ...spot(h) });
  }
  return bad.size ? houses.filter(h => !bad.has(h)) : houses;
}

// around: what is known about the land. wet(x, y): is there water? above(x, y): measured height of the surface, only where a laser scanned
export function mendHouses(houses, around = {}) {
  const count = { afloat: 0, hanging: 0, lowered: 0, gone: 0, roofs: 0, water: 0, boats: 0, piers: 0, twice: 0, steps: 0, whole: 0, boxes: 0, list: [] }; let keep = houses; if (around.wet) keep = offWater(keep, around.wet, count); keep = single(keep, count); keep = fitSteps(keep, around.above, count); if (keep !== houses) { houses.length = 0; for (const h of keep) houses.push(h); }
  const S = 40, cells = new Map(), box = houses.map(h => boxOf(h.p)), key = (i, j) => i * 100003 + j, each = (b, f) => { for (let j = Math.floor(b[1] / S); j <= Math.floor(b[3] / S); j++) for (let i = Math.floor(b[0] / S); i <= Math.floor(b[2] / S); i++) f(key(i, j)); };
  const high = houses.map((h, i) => i).filter(i => houses[i].low > 2); if (high.length) houses.forEach((h, i) => each(box[i], k => (cells.get(k) || cells.set(k, []).get(k)).push(i)));
  // A part is held when a part that is held itself reaches up to its lower edge, below it or right beside it. From the lowest up.
  const held = new Set(houses.map((h, i) => i).filter(i => !(houses[i].low > 2))), left = new Set(high);
  for (let again = true; again;) { again = false; for (const i of [...left]) {
    const h = houses[i], b = box[i], z = floorOf(h), near = new Set(); each([b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1], k => { for (const o of cells.get(k) || []) if (o !== i && held.has(o)) near.add(o); });
    const pts = spots(h.p, b); for (const o of near) { const q = houses[o], c = box[o]; if (c[0] > b[2] + .8 || c[2] < b[0] - .8 || c[1] > b[3] + .8 || c[3] < b[1] - .8 || topOf(q) < z - 1.2 || floorOf(q) > z + .5) continue; if (pts.some(p => inside(...p, q.p)) || q.p.some(p => inside(...p, h.p)) || pts.some(p => q.p.some((a, j) => toLine(...p, a, q.p[(j + 1) % q.p.length]) < .7))) { held.add(i); left.delete(i); again = true; break; } }
  } }
  // What nothing holds. Thin things are canopies, which stand on posts nobody mapped. The rest goes down to the roof below it, or to the ground.
  const drop = new Set(); for (const i of [...left].sort((a, b) => floorOf(houses[a]) - floorOf(houses[b]))) {
    const h = houses[i], b = box[i], z = floorOf(h), pts = spots(h.p, b); let under = h.g; for (const o of new Set((() => { const l = []; each(b, k => l.push(...cells.get(k) || [])); return l; })())) { if (o === i || drop.has(o)) continue; const q = houses[o], t = topOf(q); if (t < z && t > under && (held.has(o) || !left.has(o)) && pts.filter(p => inside(...p, q.p)).length > pts.length * .3) under = t; }
    count.hanging++; count.list.push({ what: 'a part of a building without anything below it', x: round((b[0] + b[2]) / 2), y: round((b[1] + b[3]) / 2) }); if (topOf(h) - z < 1.6 && z - h.g < 14 && area(h.p) > 8) { h.posts = true; continue; } h.low = under > h.g + .5 ? round(Math.min(h.low, under - h.g - .3)) : undefined; count.lowered++;
  }
  count.near = neighbours(houses);
  for (const h of houses) if (trimRoof(h)) { count.roofs++; const b = boxOf(h.p); count.list.push({ what: 'a roof far too high for its width', x: round((b[0] + b[2]) / 2), y: round((b[1] + b[3]) / 2) }); }
  return count;
}

// A roof rises at most as steep as slates are laid, about 55 degrees, and is never higher than the walls below it unless the walls are low and the house is narrow.
function trimRoof(h) {
  const r = h.roof, proud = PROUD.test(`${h.use || ''} ${h.name || ''} ${h.shaped || ''}`.toLowerCase()); if (proud) return false;
  // a mapped pyramid whose height nobody gave: an older version made it as high as four fifths of its width
  if (r.k === 'rings' && r.rings.length === 2 && /pyramidal|cone/.test(h.shaped || '')) { const b = boxOf(h.p), w = Math.min(b[2] - b[0], b[3] - b[1]), rise = r.r - r.rings[0][0]; if (w < 9 || rise < w * .35) return false; h.roof = { ...r, rings: [[round(r.r - w * .24), 1], [r.r, 0]] }; return true; }
  if (h.part) return false;
  if (!/^(gable|hip|pyramid)$/.test(r.k) || !(r.s > 0)) return false; const [w, l] = across(h), rise = r.s * w / 2, top = r.r - floorOf(h), floors = h.floors || 0, small = /^(kiosk|retail|commercial|office|pavilion|supermarket|service|train_station|roof|greenhouse|transportation)$/.test(h.use || ''), glass = /glass/.test(`${h.material || ''} ${h.roofMaterial || ''}`);
  if ((small || glass) && top < 7.5 && !h.shaped && !(r.e < .35)) { const z = r.r - rise * .75; h.roof = { k: 'flat', z: round(Math.max(floorOf(h) + 2.6, z)), e: r.e }; return rise > 1.2; }
  const seen = r.e < 1, most = seen ? w / 2 * 1.4 : Math.min(w / 2 * 1.4, Math.max(2.2, top * .55), w > 14 ? w * .3 : 99); // seen: the laser fitted this very roof if (rise <= most + .25) return false; const k = most / rise; h.roof = { ...r, r: round(r.r - (rise - most) * .5), s: +(r.s * k).toFixed(4), ...(r.su ? { su: +(r.su * k).toFixed(4) } : {}) }; return true;
}
