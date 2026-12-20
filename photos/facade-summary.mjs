// Combines what several photos say about the same house front, and keeps only what they agree on.
import fs from 'node:fs';
import { WEB } from './photo-paths.mjs';
import { D } from './photo-pose.mjs';
import { distance, fromLab, median, toLab } from './facade-measure.mjs';

const hexLab = h => toLab(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
const mode = a => { const n = {}; for (const v of a) n[v] = (n[v] || 0) + 1; const [v, c] = Object.entries(n).sort((p, q) => q[1] - p[1])[0]; return [+v, c]; };

export function summarise(seen, photos, placed, log = console.log, searched = photos.length) {
  const fronts = {}, used = new Set(), checks = [];
  for (const [k, views] of seen) {
    const h = D.houses[k], best = [...views].sort((a, b) => b.weight - a.weight).slice(0, 9), c = best.filter(v => v.colour && !v.evening), out = {};
    if (c.length) {
      // Light differs from photo to photo, so colours count as the same when they are near each other, brightness least of all. The colour that most photos
      // share wins; houses get repainted, so newer photos count for more, and fronts marked by hand count for more than automatic ones.
      const last = Math.max(...c.map(v => v.year)), votes = v => (v.how === 'marked' ? 3 : 1) * (v.year >= last - 2 ? 1 : .5), like = (a, b) => Math.hypot((a.colour.lab[0] - b.colour.lab[0]) * .4, a.colour.lab[1] - b.colour.lab[1], a.colour.lab[2] - b.colour.lab[2]) < 10;
      const sets = c.map(v => c.filter(u => like(u, v))), tally = a => a.reduce((n, v) => n + votes(v), 0), close = sets.sort((a, b) => tally(b) - tally(a))[0], newest = Math.max(...close.map(v => v.year)), now = close;
      out.sure = +(tally(close) / tally(c)).toFixed(2);
      const lab = [0, 1, 2].map(i => median(close.map(v => v.colour.lab[i]))); lab[0] = Math.min(92, Math.max(30, lab[0])); out.colour = fromLab(lab); out.photos = close.length; out.year = newest; out.how = (now.find(v => v.how === 'marked') || now[0]).how; close.forEach(v => used.add(v.photo));
      if (h.colour) checks.push({ house: `${h.no} ${h.st}`, map: h.colour, photo: out.colour, off: distance(hexLab(h.colour), hexLab(out.colour)) });
    }
    // a row hidden behind a street tree would be missed, so count windows only where most of the front is in view
    const g = best.filter(v => v.grid && v.share > .7); if (g.length) { const [rows] = mode(g.map(v => v.grid.rows)), same = g.filter(v => v.grid.rows === rows); out.rows = rows; out.cols = mode(same.map(v => v.grid.cols))[0]; out.heights = Array.from({ length: rows }, (_, i) => +median(same.map(v => v.grid.heights[i])).toFixed(1)); same.forEach(v => used.add(v.photo)); }
    if (out.colour || out.rows) fronts[h.id] = out;
  }
  const credits = photos.filter(p => used.has(p.id)).map(({ source, author, licence, page, year }) => ({ source, author, licence, page, year })), F = Object.values(fronts);
  fs.writeFileSync(WEB + 'facades.json', JSON.stringify({ fronts, credits, searched, placed }));
  log(`${seen.length} of ${D.houses.length} house fronts appear clearly in at least one photo; ${F.filter(f => f.colour).length} got a wall colour and ${F.filter(f => f.rows).length} a window count`);
  if (checks.length) { log('check against wall colours already on the map (difference 0 = same, 10 = close, 25+ = clearly different):'); for (const c of checks) log(`  ${c.house}: map ${c.map}, photos ${c.photo}, difference ${c.off.toFixed(0)}`); }
  return { fronts, checks };
}
