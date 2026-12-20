// Which country or state a spot lies in, for the sources that only one of them publishes. The borders come from Natural Earth (public domain) and are made by
// tools/fetch-coverage.mjs borders. Codes: NL, CH (with Liechtenstein), BE, LU, FR, DE, GB; German states as DE-NW, DE-BY ...; Belgian regions BE-VLG, BE-WAL, BE-BRU.
import fs from 'node:fs';
import { inside } from './region.mjs';

let areas = null; const boxes = new Map();
const load = () => areas ||= JSON.parse(fs.readFileSync(new URL('./borders.json', import.meta.url), 'utf8')).areas;
export function inArea(code, lat, lon) {
  const list = load()[code]; if (!list) return false; let b = boxes.get(code);
  if (!b) { b = list.map(rings => { const xs = rings[0].map(q => q[0]), ys = rings[0].map(q => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; }); boxes.set(code, b); }
  return list.some((rings, i) => lon >= b[i][0] && lon <= b[i][2] && lat >= b[i][1] && lat <= b[i][3] && rings.reduce((n, r) => n ^ inside(lon, lat, r), false));
}
// The code among these that holds the spot, or null
export const areaOf = (codes, lat, lon) => codes.find(c => inArea(c, lat, lon)) || null;
