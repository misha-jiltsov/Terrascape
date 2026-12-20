// Buildings that the map describes in parts: the steps of a tower, the sloping sides of a glass tower, a dome on its drum. Each part has its own outline, height, lower edge and roof.
// Where the parts cover a building they take the place of its plain outline. Towers without parts get steps from the laser heights, see stepsOf.
import { inside, signedArea } from './region.mjs';

const mid = p => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length], size = p => Math.abs(signedArea(p));
const squares = list => { const m = new Map(), S = 60, key = (x, y) => Math.floor(x / S) * 100003 + Math.floor(y / S); for (const b of list) { const k = key(...b.mid); (m.get(k) || m.set(k, []).get(k)).push(b); } return (x, y, r = 2) => { const o = []; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const q = m.get(key(x + i * S, y + j * S)); if (q) o.push(...q); } return o; }; };

// buildings, parts: from overture(). Answers the list with parts in it, and the outlines that were replaced
export function joinParts(buildings, parts) {
  const by = new Map(), near = squares(buildings), gone = new Set(), kept = []; let n = 0;
  for (const q of parts) { if (q.size < 3) continue; const b = near(...q.mid, 4).filter(b => (q.owner && b.gid === q.owner) || inside(...q.mid, b.p)).sort((a, c) => (c.gid === q.owner) - (a.gid === q.owner) || a.size - c.size)[0]; if (b) (by.get(b) || by.set(b, []).get(b)).push(q); }
  for (const [b, list] of by) {
    const ground = list.filter(q => q.low < 3).reduce((s, q) => s + q.size, 0), told = list.filter(q => q.h || q.floors); if (!told.length) continue; const whole = ground > .5 * b.size; // parts that only add something, such as a tower on a hall, stand together with the outline
    if (whole) gone.add(b); n++;
    for (const q of list) { if (!q.h && !q.floors && !whole) continue; kept.push({ ...q, part: true, h: q.h || (q.floors ? q.floors * 3.6 : b.h || 0), how: q.h ? q.how : q.floors ? 'floors' : b.how, use: q.use || b.use, kind: q.kind || b.kind, name: b.name, colour: q.colour || b.colour, material: q.material || b.material, osm: q.osm || b.osm, of: b.osm || b.gid, floors: q.floors || undefined }); }
  }
  return { list: [...buildings.filter(b => !gone.has(b)), ...kept], gone: [...gone], count: n };
}

// ---------- steps of a tower from a laser scan. at: heights inside the outline as [x, y, z]. Answers flat-topped shapes from the lowest up, or null when one flat roof says it all
// C: side of a cell. g: height of the ground. angle: direction of the longest wall
export function stepsOf(points, C, g, angle) {
  if (points.length * C * C < 120) return null; const z = points.map(p => p[2]).sort((a, b) => a - b), top = z[z.length * .98 | 0]; if (top - g < 22) return null;
  // the heights where much roof lies: peaks of how often each height occurs, at least 5 m apart
  const bins = new Float64Array(Math.ceil((top - g) / 1.5) + 2); for (const v of z) if (v > g + 4 && v < top + 2) bins[(v - g) / 1.5 | 0]++; const peaks = [], soft = [...bins].map((v, i) => v + .5 * ((bins[i - 1] || 0) + (bins[i + 1] || 0)));
  for (const i of soft.map((_, i) => i).sort((a, b) => soft[b] - soft[a])) { if (soft[i] * C * C < Math.max(30, .06 * points.length * C * C)) break; if (peaks.every(p => Math.abs(p - i) * 1.5 > 5)) peaks.push(i); if (peaks.length === 5) break; }
  const levels = peaks.map(i => { const l = z.filter(v => Math.abs((v - g) / 1.5 - i - .5) < 1.5); return l[l.length >> 1]; }).sort((a, b) => a - b); if (levels.length < 2) return null;
  const ca = Math.cos(angle), sa = Math.sin(angle), out = []; for (let k = 1; k < levels.length; k++) {
    const cut = (levels[k - 1] + levels[k]) / 2, cells = new Map(); for (const p of points) if (p[2] > cut) cells.set(`${Math.round(p[0] / C)},${Math.round(p[1] / C)}`, p); const seen = new Set();
    for (const [key, p] of cells) { if (seen.has(key)) continue; const stack = [key], part = []; seen.add(key); while (stack.length) { const c = stack.pop(); part.push(cells.get(c)); const [i, j] = c.split(',').map(Number); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = `${i + a},${j + b}`; if (cells.has(q) && !seen.has(q)) { seen.add(q); stack.push(q); } } }
      const area = part.length * C * C; if (area < 40) continue; const u = part.map(p => p[0] * ca + p[1] * sa).sort((a, b) => a - b), v = part.map(p => -p[0] * sa + p[1] * ca).sort((a, b) => a - b), q = (l, t) => l[Math.min(l.length - 1, l.length * t | 0)], u0 = q(u, .015) - C / 2, u1 = q(u, .985) + C / 2, v0 = q(v, .015) - C / 2, v1 = q(v, .985) + C / 2; if (u1 - u0 < 4 || v1 - v0 < 4) continue; const fill = area / ((u1 - u0) * (v1 - v0)); if (fill < .55) continue;
      const pull = fill < .9 ? Math.sqrt(fill) : 1, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, hu = (u1 - u0) / 2 * pull, hv = (v1 - v0) / 2 * pull; out.push({ low: levels[k - 1], z: levels[k], p: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const x = cu + a * hu, y = cv + b * hv; return [x * ca - y * sa, x * sa + y * ca]; }) }); }
  }
  return out.length ? { base: levels[0], steps: out } : null;
}
export { mid, size };
