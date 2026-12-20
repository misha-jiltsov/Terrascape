import { areaLook } from '../scene/design.js';
// Walls in a picture from the air are often in shade, which makes them darker and stronger in colour than they are: very dark ones are lifted and strong ones toned down
const calm = c => { if (!c) return c; const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), g = v[0] * .3 + v[1] * .59 + v[2] * .11, to = g < 130 ? 72 + g * .446 : g; return '#' + v.map(x => Math.max(0, Math.min(255, Math.round(to + (x - g) * .62))).toString(16).padStart(2, '0')).join(''); };
// House fronts measured in street photos, where somebody made them for this place: fronts.json next to place.json (see photos/merge-fronts.mjs). Most places have none.
// Each house gets what the photos show as h.photo. Answers { count, licence, source, people } for the credits.
const HOME = new URL('../../', import.meta.url); // also right in a background worker, whose own address lies deeper
export async function giveFronts(path, houses, laser) {
  const none = { count: 0, people: [] }, load = async f => { try { const r = await fetch(new URL(path + f, HOME), { cache: 'no-cache' }); return r.ok ? await r.json() : null; } catch { return null; } }, [d, air] = await Promise.all([load('fronts.json'), load('air-fronts.json')]);
  // what pictures from the air show (see pipeline/wall-pictures.mjs). Street photos are sharper and come first, wall by wall
  const told = r => { areaLook(houses); return r; }; if (air) { const by = new Map(); for (const f of Object.values(air.fronts)) { f.views = []; f.wall = calm(f.wall); (by.get(f.of) || by.set(f.of, []).get(f.of)).push(f); } for (const h of houses) { const l = by.get(h.of ?? h.id); if (l) h.seen = l; } } if (!d) return told(none);
  const people = new Set(), by = new Map(); let count = 0; for (const f of Object.values(d.fronts)) if (f.of !== undefined && f.seen >= .25) { (by.get(String(f.of)) || by.set(String(f.of), []).get(String(f.of))).push(f); for (const v of f.views) people.add(v.author); }
  for (const h of houses) { const l = by.get(String(h.of ?? h.id)); if (l) { h.seen = h.seen ? [...l, ...h.seen.map(f => ({ ...f, wall: undefined }))] : l; if (h.id === (h.of ?? h.id) || !h.wing) count++; } }
  mansardBands(houses, Object.values(d.fronts), laser);
  for (const h of houses) { const f = d.fronts[h.id] || d.fronts[h.osm]; if (!f) continue; h.photo = f; count++; for (const v of f.views) people.add(v.author); } return told({ count, licence: d.licence, source: d.source, people: [...people].filter(Boolean).sort() });
}

// Mansards along whole fronts. A front read from street photos shows a mansard where its top row of windows is lower than the rows below and stands apart from them
// (1.3 m or more) or above the eaves the laser found: dormers. The wall ends a little above the row under them (zb, from the photo). The laser, seen from above, gives
// the rest: how high the steep band goes before the roof turns gentle (the first height in from the wall where it stops rising fast) and the top it reaches further in.
// A band that steep is too narrow for the laser to measure its slope, so it is drawn at 70 degrees. Where the laser sees nothing standing above zb, it wins and no
// band is drawn. The band goes on every piece of the building that the front runs along (h.band, drawn by roofAt in web/src/scene/styles.js), whatever roof pieces
// the laser split the building into. Answers { bands, pieces, refused }
export function mansardBands(houses, fronts, laser) {
  const count = { bands: 0, pieces: 0, refused: 0, why: {} }, no = w => { count.why[w] = (count.why[w] || 0) + 1; }, mid = l => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1]; }, tall = p => p.z[1] - p.z[0], by = new Map();
  if (!laser) return count; for (const h of houses) { const k = String(h.of ?? h.id); (by.get(k) || by.set(k, []).get(k)).push(h); }
  for (const f of fronts) {
    if (!f.parts || !f.p || f.of === undefined) continue; const pieces = (by.get(String(f.of)) || []).filter(h => /^(flat|plane)$/.test(h.roof?.k) && !h.fitted); if (!pieces.length) { no('roof not flat or one plane'); continue; }
    const rows = []; for (const p of f.parts.filter(p => p.k === 'window').sort((a, b) => a.z[0] - b.z[0])) { const r = rows.at(-1); if (r && p.z[0] - mid(r.map(q => q.z[0])) < 1) r.push(p); else rows.push([p]); } if (rows.length < 2) { no('fewer than two rows'); continue; }
    const [lo, hi] = rows.slice(-2), loTop = mid(lo.map(p => p.z[1])), hiBot = mid(hi.map(p => p.z[0])), hiTop = mid(hi.map(p => p.z[1]));
    if (!(hi.length >= 2 && hi.some(p => p.n >= 2) && mid(hi.map(tall)) < .85 * mid(lo.map(tall)) && (hiBot - loTop > 1.3 || f.eave && hiBot > f.eave - .3))) { no('no dormers'); continue; } /* no dormers: they stand apart from the floor below or above the eaves the laser found */
    const L = f.L || Math.hypot(f.q[0] - f.p[0], f.q[1] - f.p[1]); let ux = (f.q[0] - f.p[0]) / L, uy = (f.q[1] - f.p[1]) / L, o = f.p;
    { const c = pieces.flatMap(h => h.p), cx = c.reduce((s, q) => s + q[0], 0) / c.length, cy = c.reduce((s, q) => s + q[1], 0) / c.length; if ((cx - f.p[0]) * uy - (cy - f.p[1]) * ux < 0) { o = f.q; ux = -ux; uy = -uy; } } /* so that d = (p - o) x u grows into the house */
    const zAt = d => mid([.2, .35, .5, .65, .8].map(t => laser(o[0] + ux * L * t + uy * d, o[1] + uy * L * t - ux * d)).filter(Number.isFinite)), prof = []; for (let d = .25; d <= 9; d += .5) prof.push([d, zAt(d)]);
    const zb = loTop + Math.min(.9, Math.max(.3, (hiBot - loTop) * .6)), start = prof.findIndex(q => q[1] > zb + .8); if (start < 0 || start > 3) { count.refused++; no('laser: nothing above the wall top'); continue; } /* nothing above the wall top near the wall */
    let i = start; while (i + 1 < prof.length && prof[i + 1][1] - prof[i][1] > .6) i++; const zk = prof[i][1], plateau = mid(prof.slice(-5).map(q => q[1])), top = Math.max(zk, plateau), j = prof.findIndex(q => q[1] > top - .2);
    if (zk - zb < 1.2 || zk - zb > 7 || top - hiTop < .2) { no('laser: no steep band'); continue; } const ds = Math.max(.4, (zk - zb) / 2.75), dt = Math.max(ds + .3, j >= 0 ? prof[j][0] : ds + .3);
    const segs = []; for (const h of pieces) h.p.forEach((a, k) => { const c = h.p[(k + 1) % h.p.length], ok = q => { const u = (q[0] - o[0]) * ux + (q[1] - o[1]) * uy, d = (q[0] - o[0]) * uy - (q[1] - o[1]) * ux; return u > -1 && u < L + 1 && Math.abs(d) < 1.5; }; if (ok(a) && ok(c) && Math.hypot(c[0] - a[0], c[1] - a[1]) > .3) segs.push([a[0], a[1], c[0], c[1]]); }); /* the walls of the front, as the map draws them */
    const b = { p: [o[0], o[1]], ux, uy, segs: segs.length ? segs : [[f.p[0], f.p[1], f.q[0], f.q[1]]], prof: [[0, +zb.toFixed(2)], [+ds.toFixed(2), +zk.toFixed(2)], [+dt.toFixed(2), +top.toFixed(2)]], of: f.of };
    let used = 0; for (const h of pieces) { if (!h.p.some(q => { const u = (q[0] - o[0]) * ux + (q[1] - o[1]) * uy, d = (q[0] - o[0]) * uy - (q[1] - o[1]) * ux; return u > -1 && u < L + 1 && d > -1 && d < dt + .3; })) continue; (h.band ||= []).push(b); h.photoRoof = 1; used++; }
    if (used) { count.bands++; count.pieces += used; }
  }
  return count;
}
