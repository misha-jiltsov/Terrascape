// Keeps account of buildings: every outline of the map that was not built is written down with the reason, and each 100 m square is compared with the map.
// A building that nobody can account for is a fault of the pipeline, so it is said aloud.
import { inside, signedArea } from './region.mjs';

const TILE = 100, mid = p => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length], boxOf = p => [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))];
// mapped: outlines { id, p, name }. houses: what was built. half: half width of the square. dropped: [{ id, why }] as far as known. Answers { mapped, built, missing, squares }
export function account(mapped, houses, half, dropped = []) {
  const S = 60, cells = new Map(), key = (i, j) => i * 100003 + j, each = (b, f) => { for (let j = Math.floor(b[1] / S); j <= Math.floor(b[3] / S); j++) for (let i = Math.floor(b[0] / S); i <= Math.floor(b[2] / S); i++) f(key(i, j)); };
  for (const h of houses) { const box = boxOf(h.p); each(box, k => (cells.get(k) || cells.set(k, []).get(k)).push({ p: h.p, box })); }
  const why = new Map(dropped.map(d => [d.id, d.why])), tiles = new Map(), out = { mapped: 0, mappedArea: 0, missing: [], squares: [] };
  for (const b of mapped) {
    const m = mid(b.p); if (Math.abs(m[0]) > half || Math.abs(m[1]) > half) continue; const box = boxOf(b.p), size = Math.abs(signedArea(b.p)), s = Math.max(.7, Math.sqrt((box[2] - box[0]) * (box[3] - box[1]) / 100)); let n = 0, hit = 0;
    for (let y = box[1] + s / 2; y < box[3]; y += s) for (let x = box[0] + s / 2; x < box[2]; x += s) if (Math.abs(x) < half && Math.abs(y) < half && inside(x, y, b.p)) { n++; if ((cells.get(key(Math.floor(x / S), Math.floor(y / S))) || []).some(h => x >= h.box[0] && y >= h.box[1] && x <= h.box[2] && y <= h.box[3] && inside(x, y, h.p))) hit++; }
    if (!n) continue; const t = `${Math.floor(m[0] / TILE) * TILE},${Math.floor(m[1] / TILE) * TILE}`, q = tiles.get(t) || tiles.set(t, { area: 0, lost: 0 }).get(t), gone = 1 - hit / n; out.mapped++; out.mappedArea += size; q.area += size; if (gone < .5) continue;
    const reason = why.get(b.id); out.missing.push({ id: b.id, name: b.name, x: Math.round(m[0]), y: Math.round(m[1]), size: Math.round(size), why: reason || 'unknown' }); if (!reason) q.lost += size;
  }
  for (const [t, q] of tiles) if (q.lost > .02 * q.area) out.squares.push({ at: t.split(',').map(Number), lost: +(100 * q.lost / q.area).toFixed(1) }); out.mappedArea = Math.round(out.mappedArea); out.missing.sort((a, b) => b.size - a.size); return out;
}
export function tell(a, say) {
  const by = {}; for (const m of a.missing) by[m.why] = (by[m.why] || 0) + 1; say(`${(a.mapped - a.missing.length).toLocaleString('en')} of the ${a.mapped.toLocaleString('en')} buildings on the map were built${a.missing.length ? `. Not built: ${Object.entries(by).map(([k, n]) => `${n} (${k})`).join(', ')}` : ''}`);
  if (a.squares.length) say(`In ${a.squares.length} squares of 100 m more than 2% of the mapped buildings are missing and nothing explains why, the first at ${a.squares[0].at.join(', ')}`, 'warning');
}
