// Writes web/coverage/trees-london.json: in which parts of London's tree list the trees of each small square are, so that a build downloads a few MB and not all 209.
// Only needed when the city publishes a new list:  node tools/tree-index.mjs <the downloaded csv>
import fs from 'node:fs';
import { LONDON as L } from '../pipeline/tree-lists.mjs';
const d = fs.readFileSync(process.argv[2]), cells = {}; let p = d.indexOf(10) + 1;
while (p < d.length) { let e = d.indexOf(10, p); if (e < 0) e = d.length; const f = d.toString('latin1', p, Math.min(e, p + 120)).split(','), i = Math.floor(+f[1] / L.lat), j = Math.floor(+f[2] / L.lon); if (+f[1] && +f[2]) { const s = cells[`${i},${j}`] ||= []; for (let k = p / L.block | 0; k <= ((e - 1) / L.block | 0); k++) if (s.at(-1) !== k) s.push(k); } p = e + 1; }
for (const k in cells) { const runs = []; let last = 0; for (const b of cells[k].sort((a, c) => a - c)) { const r = runs.at(-1); if (r && b === r.end) { r.n++; r.end++; } else runs.push({ d: b - last, n: 1, end: b + 1, from: last = b }); } cells[k] = runs.map(r => [r.d, r.n]); }
fs.writeFileSync('web/coverage/trees-london.json', JSON.stringify({ size: d.length, cells })); console.log(Object.keys(cells).length, 'squares');
