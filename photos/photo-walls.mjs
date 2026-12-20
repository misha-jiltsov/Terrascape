// Every wall of every building that a street photo could show, as straight fronts: a corner building has two or more, a long block is cut into sections, and a building
// whose roof was cut into pieces still has whole fronts. Works on the outlines alone, so it is the same for a terraced house and a palace.
//   fronts(houses, { only }) -> [{ id, h, k, w }]   h: what the measuring steps need to know of the building, k: number of the building in `foot`, w: { p, q, L }
import { roofAt, topOf } from '../web/src/scene/styles.js';

const LONGEST = 20, SHORTEST = 2.6, away = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
export const building = h => h.of ?? h.id;
export function fronts(houses, number) {
  const all = new Map(), out = []; for (const h of houses) if (!h.low && !h.boat && !h.step) (all.get(building(h)) || all.set(building(h), []).get(building(h))).push(h);
  for (const [id, pieces] of all) {
    const E = pieces.flatMap(h => h.p.map((p, i) => ({ h, p, q: h.p[(i + 1) % h.p.length], t: h.walls[i] }))).filter(e => e.t && away(e.p, e.q) > .05); for (const e of E) e.a = Math.atan2(e.q[1] - e.p[1], e.q[0] - e.p[0]); if (pieces.length > 1) for (let i = E.length; i--;) { const e = E[i], m = [(e.p[0] + e.q[0]) / 2 + Math.sin(e.a) * .5, (e.p[1] + e.q[1]) / 2 - Math.cos(e.a) * .5]; if (pieces.some(o => o !== e.h && inside(m, o.p))) E.splice(i, 1); } // between two pieces of the same building
    const used = new Set(), runs = []; for (const e of [...E].sort((a, b) => away(b.p, b.q) - away(a.p, a.q))) {
      if (used.has(e)) continue; used.add(e); const run = [e]; const fits = (p, q, l) => { const L = away(p, q), a = Math.atan2(q[1] - p[1], q[0] - p[0]); return turn(a, e.a) < .2 && l.every(x => Math.abs((x.p[0] - p[0]) * (q[1] - p[1]) - (x.p[1] - p[1]) * (q[0] - p[0])) / (L || 1) < 1.8); };
      for (let more = true; more;) { more = false; for (const o of E) { if (used.has(o)) continue; if (away(o.p, run.at(-1).q) < .15 && fits(run[0].p, o.q, [...run, o])) { run.push(o); used.add(o); more = true; } else if (away(o.q, run[0].p) < .15 && fits(o.p, run.at(-1).q, [o, ...run])) { run.unshift(o); used.add(o); more = true; } } }
      const p = run[0].p, q = run.at(-1).q, L = away(p, q); if (L >= SHORTEST) runs.push({ p, q, L, run });
    }
    for (const r of runs) { const n = Math.max(1, Math.ceil(r.L / LONGEST)), at = t => [r.p[0] + (r.q[0] - r.p[0]) * t, r.p[1] + (r.q[1] - r.p[1]) * t]; for (let i = 0; i < n; i++) {
      const p = at(i / n), q = at((i + 1) / n), here = r.run.filter(e => { const u = v => ((v[0] - r.p[0]) * (r.q[0] - r.p[0]) + (v[1] - r.p[1]) * (r.q[1] - r.p[1])) / r.L ** 2; return u(e.q) > i / n + .02 && u(e.p) < (i + 1) / n - .02; }); if (!here.length) continue;
      const zs = here.flatMap(e => [roofAt(e.h, e.p), roofAt(e.h, e.q)]).sort((a, b) => a - b), top = zs[zs.length * .7 | 0], high = Math.max(...here.map(e => topOf(e.h))), g = Math.min(...here.map(e => e.h.g)); if (top - g < 2.2) continue;
      out.push({ id: `${id}_${Math.round(p[0] * 10)}_${Math.round(p[1] * 10)}`, of: id, h: { id, g, roof: { k: 'flat', z: top }, high: Math.min(high, top + 6), no: pieces[0].no, st: pieces[0].st, name: pieces[0].name }, k: number(pieces[0]), w: { p, q, L: r.L / n } }); } }
  }
  return out;
}
function inside([x, y], p) { let c = false; for (let a = 0, b = p.length - 1; a < p.length; b = a++) if ((p[a][1] > y) !== (p[b][1] > y) && x < (p[b][0] - p[a][0]) * (y - p[a][1]) / (p[b][1] - p[a][1]) + p[a][0]) c = !c; return c; }
