// What a person walking through a place bumps into and can stand on: houses with their bays and front steps, cars and tree trunks.
// x runs east, y north, heights in metres. Everything is kept in a grid, so a question only looks at what is close by.
import { roofAt } from '../scene/styles.js';
import { offAxis } from './passages.js';

export const BODY = { radius: .3, height: 1.8, step: .55 }; // step: how high a person climbs without jumping

// shown(kind): is this kind of thing visible? What was switched off in the Scene panel is not in the way either.
export function createSolids({ D, cars, ground, HALF, decks }, shown = () => true) {
  const S = HALF > 1500 ? 32 : 10, grid = new Map(), none = [], { radius: R, height: TALL, step: STEP } = BODY, key = (i, j) => i * 100003 + j;
  const put = o => { const [a, b, c, d] = o.box; for (let j = Math.floor(b / S); j <= Math.floor(d / S); j++) for (let i = Math.floor(a / S); i <= Math.floor(c / S); i++) { const k = key(i, j); (grid.get(k) || grid.set(k, []).get(k)).push(o); } };
  // the box is wider by the body, so that a question needs only the square the body stands in
  const shape = (kind, p, top, base = -1e9, ways) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of p) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } put({ kind, p, top, base, ways, box: [a - R, b - R, c + R, d + R] }); };
  for (const h of D.houses) { shape('buildings', h.p, (x, y) => roofAt(h, [x, y]) + .04, h.low ? h.g + h.low : undefined, h.passages); for (const s of h.solids || []) shape('buildings', s.p, () => s.top, s.base); }
  for (const c of cars) { const cs = Math.cos(c.a), sn = Math.sin(c.a), top = ground(c.x, c.y) + c.h, l = c.l / 2 - .05, w = .88; shape('cars', [[-l, -w], [l, -w], [l, w], [-l, w]].map(([u, v]) => [c.x + u * cs - v * sn, c.y + u * sn + v * cs]), () => top); }
  for (const d of decks || []) for (let i = 1; i < d.p.length; i++) { const [a, b] = [d.p[i - 1], d.p[i]], u = b[0] - a[0], v = b[1] - a[1], l = Math.hypot(u, v) || 1, w = d.w / 2 + 1.3, n = [-v / l * w, u / l * w], lo = Math.min(d.z[i - 1], d.z[i]); shape('terrain', [[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]], (x, y) => d.z[i - 1] + (d.z[i] - d.z[i - 1]) * Math.max(0, Math.min(1, ((x - a[0]) * u + (y - a[1]) * v) / (l * l))) - .1, lo - 1.1); }
  for (const t of D.trees || []) if (t.h >= 2.2) { const r = .02 * t.h + .07 + R, lo = Math.min(t.b, t.h * .45), top = ground(t.x, t.y) + lo + (t.h - lo) * .42; put({ kind: 'trees', round: r, x: t.x, y: t.y, top: () => top, box: [t.x - r, t.y - r, t.x + r, t.y + r] }); }

  const near = (x, y) => grid.get(key(Math.floor(x / S), Math.floor(y / S))) || none, over = (o, x, y) => x > o.box[0] && y > o.box[1] && x < o.box[2] && y < o.box[3];
  const at = { x: 0, y: 0, d: 0, inside: false }; // the nearest point on an outline
  const nearest = (p, x, y) => {
    let best = 1e18, c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const ax = p[j][0], ay = p[j][1], bx = p[i][0], by = p[i][1], u = bx - ax, v = by - ay; if ((ay > y) !== (by > y) && x < u * (y - ay) / v + ax) c = !c;
      const t = Math.max(0, Math.min(1, ((x - ax) * u + (y - ay) * v) / (u * u + v * v || 1))), qx = ax + u * t, qy = ay + v * t, d = (x - qx) ** 2 + (y - qy) ** 2; if (d < best) { best = d; at.x = qx; at.y = qy; }
    } at.d = Math.sqrt(best); at.inside = c; return at;
  };
  const inside = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  return {
    // Moves a body out of everything that stands in its way. Answers where it ends up, or null when there is no room.
    push(x, y, feet) {
      for (let n = 0; n < 5; n++) {
        let moved = false; for (const o of near(x, y)) {
          if (!over(o, x, y) || feet + TALL < o.base || !shown(o.kind)) continue;
          if (o.round) { const u = x - o.x, v = y - o.y, d = Math.hypot(u, v); if (d < o.round - 1e-4 && o.top() > feet + STEP) { x = o.x + (d ? u / d : 1) * o.round; y = o.y + (d ? v / d : 0) * o.round; moved = true; } continue; }
          const way = o.ways?.find(g => feet < (g.top ?? 1e9) - TALL && offAxis(g, x, y) < g.w / 2 + (inside(o.p, x, y) ? .2 : -R)); if (way) { /* in a passage only its own walls are in the way */ const e = offAxis(way, x, y), room = way.w / 2 - R; if (e > room && inside(o.p, x, y)) { let b = null, d = 1e9; for (let i = 1; i < way.p.length; i++) { const [a, c] = [way.p[i - 1], way.p[i]], u = c[0] - a[0], v = c[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1))), X = a[0] + t * u, Y = a[1] + t * v, l = Math.hypot(x - X, y - Y); if (l < d) { d = l; b = [X, Y]; } } x = b[0] + (x - b[0]) * room / d; y = b[1] + (y - b[1]) * room / d; moved = true; } continue; } const q = nearest(o.p, x, y); if (!q.inside && q.d >= R - 1e-4) continue; if (o.top(q.inside ? x : q.x, q.inside ? y : q.y) <= feet + STEP) continue;
          const k = q.d < 1e-6 ? 0 : (q.inside ? -R : R) / q.d; if (!k) continue; x = q.x + (x - q.x) * k; y = q.y + (y - q.y) * k; moved = true;
        } if (!moved) return [x, y];
      } return null;
    },
    // The highest thing at a point that is not above `most`
    floor(x, y, most) { let z = ground(x, y); for (const o of near(x, y)) { if (o.round || !over(o, x, y) || !shown(o.kind)) continue; const t = o.top(x, y); if (t > z && t <= most && inside(o.p, x, y)) z = t; } return z; },
  };
}
