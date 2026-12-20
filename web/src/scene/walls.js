// What the walls of a building are made of when no source says it about this very part. Nothing is picked at random: the answer comes from, in this order,
// another part of the same building or complex, what the buildings close by are made of where the map knows it, and last one plain usual colour for the region, marked as invented.
import { ESTIMATED, INVENTED, MEASURED, PREDICTED } from '../data/provenance.js';
import { MATERIAL } from './styles.js';

const KIND = { classical: ['stone', 'sandstone', 'limestone', 'granite', 'marble'], brick: ['brick', 'bricks'], plaster: ['plaster', 'stucco'], modern: ['concrete', 'metal'] }, TYPICAL = { classical: 'beb29b', brick: '8f5a43', plaster: 'ddd6c6', modern: 'b4b1aa' };
const rgb = t => [1, 3, 5].map(i => parseInt(t.slice(i, i + 2), 16)), text = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join(''), mid = l => [...l].sort((a, b) => a - b)[l.length >> 1], area = p => Math.abs(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2, top = h => h.roof.k === 'flat' ? h.roof.z : h.roof.r;
// the middle colour of all photographed walls of the building
const shown = h => { const l = (h.seen || []).map(f => f.wall).filter(Boolean).map(rgb); return l.length ? { colour: text([0, 1, 2].map(i => mid(l.map(c => c[i])))), from: MEASURED, photo: 1 } : null; };
const told = h => { const s = shown(h); if (s) return h.seenWall = s;  const m = MATERIAL[(h.material || '').toLowerCase()]; return /^#[0-9a-f]{6}$/i.test(h.colour || '') ? { colour: h.colour, from: h.colourWord ? ESTIMATED : MEASURED } : /^#[0-9a-f]{6}$/i.test(h.front?.colour || '') ? { colour: h.front.colour, from: MEASURED } : m ? { colour: '#' + m, from: ESTIMATED } : null; };

// Which buildings belong together: parts of one building, parts with one name, and large buildings that touch along a wall and end at the same height
export function complexes(houses) {
  const up = houses.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, join = (a, b) => { up[root(a)] = root(b); }, by = new Map(), size = houses.map(h => area(h.p)), mids = houses.map(h => [0, 1].map(k => h.p.reduce((s, q) => s + q[k], 0) / h.p.length));
  houses.forEach((h, i) => { for (const k of [h.of !== undefined && `o${h.of}`, `o${h.id}`, h.name && `n${h.name}`]) { if (!k) continue; const list = by.get(k) || by.set(k, []).get(k); for (const j of list) if (k[0] === 'o' || Math.hypot(mids[i][0] - mids[j][0], mids[i][1] - mids[j][1]) < 160) { join(i, j); break; } list.push(i); } });
  const corners = new Map(); houses.forEach((h, i) => { if (size[i] < 250 || h.low) return; for (const q of h.p) { const k = `${Math.round(q[0] * 2)},${Math.round(q[1] * 2)}`; (corners.get(k) || corners.set(k, new Set()).get(k)).add(i); } }); const pairs = new Map(); for (const s of corners.values()) { const l = [...s]; for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) { const k = `${l[a]},${l[b]}`; pairs.set(k, (pairs.get(k) || 0) + 1); } }
  for (const [k, n] of pairs) { if (n < 2) continue; const [a, b] = k.split(',').map(Number); if (Math.abs(top(houses[a]) - top(houses[b])) < 1.5 && (houses[a].use || '') === (houses[b].use || '') && !(houses[a].name && houses[b].name && houses[a].name !== houses[b].name)) join(a, b); }
  return houses.map((_, i) => root(i));
}

// Gives every building without a colour of its own a walls: { colour, from, why }. Answers how many got theirs in which way
export function settleWalls(houses) {
  const own = houses.map(told), of = complexes(houses), size = houses.map(h => area(h.p)), best = new Map(), count = { own: 0, complex: 0, near: 0, usual: 0 };
  houses.forEach((h, i) => { if (!own[i]) return; const l = best.get(of[i]) || best.set(of[i], {}).get(of[i]), k = own[i].colour; (l[k] ||= { ...own[i], size: 0 }).size += size[i]; });
  // the middle colour of each material among the buildings here whose colour somebody measured
  const usual = {}; for (const k in KIND) { const l = houses.filter(h => KIND[k].includes((h.material || '').toLowerCase()) && /^#/.test(h.colour || '') && !h.colourWord).map(h => rgb(h.colour)); usual[k] = l.length > 4 ? text([0, 1, 2].map(i => mid(l.map(c => c[i])))) : '#' + TYPICAL[k]; }
  const groups = new Map(); houses.forEach((h, i) => { (groups.get(of[i]) || groups.set(of[i], []).get(of[i])).push(i); });
  for (const [g, list] of groups) { const same = best.has(g) ? Object.values(best.get(g)).sort((a, b) => b.size - a.size)[0] : null, near = {}; for (const i of list) if (houses[i].near) near[houses[i].near.order] = (near[houses[i].near.order] || 0) + size[i]; const kind = Object.keys(near).sort((a, b) => near[b] - near[a])[0];
    for (const i of list) { const h = houses[i]; delete h.wallAs; if (own[i]) count.own++; else if (same) { h.wallAs = { colour: same.colour, from: PREDICTED, why: 'another part of the same building, whose walls are known' }; count.complex++; } else if (kind) { h.wallAs = { colour: usual[kind], from: PREDICTED, kind, why: 'the buildings close by whose material is on the map' }; count.near++; } else { h.wallAs = { from: INVENTED, why: 'a usual colour here, no source shows it' }; count.usual++; } h.whole = String(houses[g].id); } }
  return count;
}
