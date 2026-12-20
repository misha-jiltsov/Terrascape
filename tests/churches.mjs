// Tries the rules for churches on made-up buildings: the tower finder on a steep roof with a steeple at its corner, and the body, aisles and tower of churches that nobody measured (0.9.38)
//   node tests/churches.mjs      Exits with 1 when something is not as it should be
import { settleChurches } from '../web/src/data/churches.js'; import { raiseTowers } from '../pipeline/towers.mjs';
let bad = 0; const check = (what, yes, more = '') => { console.log(yes ? 'ok  ' : 'FAIL', what, more); if (!yes) bad++; }, box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], house = (p, o = {}) => ({ id: 7, p, g: 0, h: 15, how: 'rule', use: 'church', roof: { k: 'flat', z: 15 }, walls: p.map(() => 2), ...o });
// ---------- a steep gable, 20 m high, along x, with a steeple of 8 by 8 m and 50 m high at one corner
{ const p = box(-18, -7, 18, 7), steeple = (x, y) => { const r = Math.max(Math.abs(x - 14), Math.abs(y - 5)); return r > 4 ? -1 : r < 4 * (50 - 26) / 50 || true ? Math.max(26 * (r <= 4), 50 - r * 11) : -1; }, at = (x, y) => [Math.max(0, Math.abs(x) < 18 && Math.abs(y) < 7 ? 20 - Math.abs(y) * 1.6 : 0, steeple(x, y)), 0];
  const h = { id: 7, p, g: 0, walls: p.map(() => 1), h: 20, roof: { k: 'gable', r: 20, s: 1.6, nx: 0, ny: 1, v0: 0, e: .9 } }, t = raiseTowers([h], { at, C: .5, trees: [] }).houses.filter(q => q.tower); check('a steeple that grows out of a steep roof is found', t.length === 1 && t[0].h > 42, JSON.stringify(t.map(q => [q.tower, q.h]))); check('and belongs to its church', t[0]?.of === 7);
  const none = raiseTowers([{ ...h, roof: { ...h.roof } }], { at: (x, y) => [Math.abs(x) < 18 && Math.abs(y) < 7 ? 20 - Math.abs(y) * 1.6 : 0, 0], C: .5, trees: [] }).houses.filter(q => q.tower); check('a steep roof alone is no steeple', !none.length); }
// ---------- bodies
const run = (h, d) => { const l = [h]; return { l, n: settleChurches(l, d) }; }, area = p => Math.abs(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2;
{ const { l } = run(house(box(0, 0, 40, 18))); check('a wide church has a nave and two aisles', l.length === 3 && l[0].roof.k === 'gable' && l.filter(h => h.aisle).length === 2); check('which cover the same ground', Math.abs(l.reduce((s, h) => s + area(h.p), 0) - 720) < 1); check('the aisles are lower', l.filter(h => h.aisle).every(h => h.roof.r < l[0].roof.r - 3)); check('no tower is made up', !l.some(h => h.tower)); check('every wall is known', l.every(h => h.walls.length === h.p.length)); }
{ const { l } = run(house(box(0, 0, 24, 9))); check('a narrow chapel is one nave', l.length === 1 && l[0].roof.k === 'gable'); }
{ const { l } = run(house([[0, 0], [30, 0], [30, 3], [36, 3], [36, 9], [30, 9], [30, 12], [0, 12]])); check('a small square end is the foot of a tower, marked as a guess', l.filter(h => h.tower && h.guess).length === 1); }
{ const { l } = run(house(box(0, 0, 40, 12)), { towers: [{ p: [35, 6], k: 'spire', h: 45 }] }); const t = l.find(h => h.tower); check('a spire on the map is drawn as high as the map says', t && t.h === 45); }
{ const { l } = run(house(box(0, 0, 40, 18), { how: 'laser', scanned: true })); check('a measured flat roof stays', l.length === 1 && l[0].roof.k === 'flat'); }
{ const { l } = run(house(box(0, 0, 20, 12), { use: 'religious', name: "St Saviour's Church", how: 'laser' })); check('a name tells that it is a church', l[0].use === 'church'); }
{ const { l } = run(house(box(0, 0, 20, 12), { use: '', name: 'Church Court' })); check('a block of flats called after a church is none', l[0].use === ''); }
{ const { l } = run(house(box(0, 0, 20, 12), { name: 'Pilrig Church Hall' })); check('a church hall is a hall', l.length === 1 && l[0].h < 8); }
process.exitCode = bad ? 1 : 0;
