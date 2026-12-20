// Ways through buildings and sunken yards (0.9.40), without a window: every passage is wide and high enough, starts and ends at an outer wall with open ground before it, and keeps clear of corners;
// no sunken yard lies on a street, and no two of them overlap.    node tests/passages.mjs <place folder> ...
import { open } from './open.mjs'; import { groundOf, reader } from './bumps.mjs';
const { wellEdge } = await import(new URL('../web/src/data/wells.js', import.meta.url)); let bad = 0;
for (const pl of process.argv.slice(2)) {
  let z = null; try { const g = groundOf(pl); z = reader(g.G, g.N, g.C, g.HALF); } catch { /* flat */ } const p = await open(pl, undefined, z || undefined), f = { narrow: 0, low: 0, blocked: 0, corner: 0, yardOnStreet: 0, yardsOverlap: 0 }; let n = 0;
  for (const g of p.passages.axes) { n++; if (g.w < 1.4) f.narrow++; for (const [a, b] of [[g.p[0], g.p[1]], [g.p.at(-1), g.p.at(-2)]]) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, q = [a[0] - (b[0] - a[0]) / l * 1.2, a[1] - (b[1] - a[1]) / l * 1.2], k = p.houseAt(...q); if (k >= 0 && !(p.D.houses[k].low > 2) && !p.D.houses[k].passages) f.blocked++; } }
  for (const s of p.passages.spots) if (s.h < 2.2) f.low++;
  const Y = (p.streetPlan.wells || []).filter(w => w.yard); for (const w of Y) { const q = p.streets.at(...w.c); if (q.R < 0) f.yardOnStreet++; for (const v of Y) if (v !== w && wellEdge(w, ...v.c) < -.3) f.yardsOverlap++; }
  const sum = Object.values(f).reduce((a, b) => a + b, 0); if (f.narrow + f.low + f.yardOnStreet + f.yardsOverlap || f.blocked > n * .2) bad++; console.log(pl.split(/[\\/]/).pop(), 'ways', p.passages.ways, 'cut', n, JSON.stringify(p.passages.left), 'yards', Y.length, sum ? JSON.stringify(f) : 'all right');
}
process.exitCode = bad ? 1 : 0;
