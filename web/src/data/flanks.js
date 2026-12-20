// Which walls are outside walls (0.9.42). The map cuts buildings into pieces and marks a wall as a party wall when something once stood beside it; where nothing does, such an end wall was drawn without a single window.
// A wall with free air before it gets windows on the floors of the front, and so does a wall that rises a storey over a lower part of its own building. A wall over the lower roof of another owner stays blank: people build those blind, for fire and for the right to build next door.
import { roofAt } from '../scene/styles.js';
const S = 20, FREE = 1, LEAST = 2.4, inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
export function openFlanks(houses) {
  const count = { free: 0, over: 0 }, box = new Map(), key = (i, j) => i * 100003 + j; for (const h of houses) { if (!h.roof) continue; const X = h.p.map(q => q[0]), Y = h.p.map(q => q[1]); for (let i = Math.floor(Math.min(...X) / S); i <= Math.floor(Math.max(...X) / S); i++) for (let j = Math.floor(Math.min(...Y) / S); j <= Math.floor(Math.max(...Y) / S); j++) { const k = key(i, j); (box.get(k) || box.set(k, []).get(k)).push(h); } }
  const near = (h, x, y) => (box.get(key(Math.floor(x / S), Math.floor(y / S))) || []).filter(o => o !== h && inside(o.p, x, y)), one = h => h.of ?? h.id;
  for (const h of houses) { if (!h.walls || !h.roof || h.low || h.boat || h.open || h.walls.every(Boolean)) continue; const turn = Math.sign(h.p.reduce((s, q, i) => { const r = h.p[(i + 1) % h.p.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0)) || 1; let walls = null;
    h.p.forEach((a, i) => { if (h.walls[i]) return; const b = h.p[(i + 1) % h.p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < LEAST) return; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [u[1] * turn, -u[0] * turn], m = Math.max(4, Math.ceil(l)); let free = 0, over = 0;
      for (let k = 0; k < m; k++) { const s = (k + .5) / m * l, x = a[0] + u[0] * s, y = a[1] + u[1] * s, at = near(h, x + n[0] * .3, y + n[1] * .3); if (!at.length) { if (!near(h, x + n[0] * FREE, y + n[1] * FREE).length) free++; } else if (at.every(o => one(o) === one(h)) && roofAt(h, [x, y]) - Math.max(...at.map(o => roofAt(o, [x, y]))) > 3) over++; }
      if ((free + over) / m < .4 || (free + over) / m * l < LEAST) return; walls ||= [...h.walls]; walls[i] = 1; count[free >= over ? 'free' : 'over']++; }); if (walls) h.walls = walls; }
  return count;
}
