// The lists that cities keep of their own street and park trees: where each one stands, its kind, and often its height and the width of its crown.
// A laser scan flown in winter sees little of bare trees, and a photo from above cannot tell the kind, so such a list is the best source there is.
// Only lists whose licence was checked are here. New York and Amsterdam publish one too, but their pages name no licence (looked up on 16 December 2026).
import fs from 'node:fs/promises';
import { allow } from './net.mjs';

const num = v => { const m = String(v ?? '').match(/\d+(\.\d+)?/g); return m ? (/^\s*</.test(v) ? +m[0] * .7 : m.length > 1 && / to |-/.test(v) ? (+m[0] + +m[1]) / 2 : +m[0]) : 0; }, words = s => String(s || '').trim();
// The shape of a crown follows from the kind of tree
const CONE = /^(Pinus|Picea|Abies|Cedrus|Cupressus|Taxus|Sequoia|Sequoiadendron|Metasequoia|Taxodium|Thuja|Chamaecyparis|Larix|Pseudotsuga|Juniperus|Tsuga|Araucaria|X? ?Cuprocyparis|Cryptomeria)/i, PALM = /^(Phoenix|Washingtonia|Trachycarpus|Syagrus|Chamaerops|Archontophoenix|Brahea|Livistona|Butia|Cordyline)/i, COLUMN = /fastigiat|columnar|'?Italica|Frans Fontaine|Pyramidalis|Chanticleer/i, SMALL = /^(Prunus|Malus|Crataegus|Sorbus|Pyrus|Amelanchier|Magnolia|Lagerstroemia|Cercis|Ligustrum|Laburnum|Ilex|Arbutus|Corylus|Cornus|Photinia|Cotoneaster)/i;
export const kindOf = name => CONE.test(name) ? 'cone' : PALM.test(name) ? 'palm' : COLUMN.test(name) ? 'column' : /^Platanus/i.test(name) ? 'plane' : /^Betula/i.test(name) ? 'birch' : SMALL.test(name) ? 'small' : 'broad';

const csv = line => { if (!line.includes('"')) return line.split(','); const out = []; let s = '', q = false; for (const c of line) if (c === '"') q = !q; else if (c === ',' && !q) { out.push(s); s = ''; } else s += c; out.push(s); return out; };
export const LONDON = { url: 'https://data.london.gov.uk/download/2r45m/e62a6a1f-390d-4193-ae32-3aabd9846f36/Borough_tree_list_2025Nov.csv', block: 65536, lat: .005, lon: .0075 };
const LISTS = [
  { id: 'london', box: [51.28, -.52, 51.7, .34], async read(net, b) { // one file of 209 MB, so only the blocks with trees near the place are downloaded; web/coverage/trees-london.json says which those are
    const L = LONDON, index = JSON.parse(await fs.readFile(new URL('../web/coverage/trees-london.json', import.meta.url), 'utf8').catch(() => fs.readFile(new URL('../../web/coverage/trees-london.json', import.meta.url), 'utf8'))), want = new Set();
    for (let i = Math.floor(b[0] / L.lat); i <= Math.floor(b[2] / L.lat); i++) for (let j = Math.floor(b[1] / L.lon); j <= Math.floor(b[3] / L.lon); j++) { let at = 0; for (const [k, n] of index.cells[`${i},${j}`] || []) { at += k; for (let q = 0; q < n; q++) want.add(at + q); } }
    const runs = []; for (const k of [...want].sort((p, q) => p - q)) if (runs.length && k - runs.at(-1)[1] <= 12) runs.at(-1)[1] = k; else runs.push([k, k]); const rows = []; // the server answers about ten requests a minute: better a few large ones
    await net.each(runs, 2, async ([p, q]) => { const from = Math.max(0, p * L.block - 400), to = Math.min(index.size, (q + 1) * L.block + 400), text = (await net.get(`trees/london-${index.size}-${from}-${to}.csv`, L.url, { range: [from, to] })).toString('utf8'); text.split('\n').slice(1, -1).forEach(l => { const f = csv(l); if (f.length > 16) rows.push({ lat: +f[1], lon: +f[2], name: f[4], common: f[5], crown: num(f[15]), h: num(f[16]), trunk: num(f[17]) }); }); }); return rows;
  } },
  { id: 'san-francisco', box: [37.7, -122.52, 37.84, -122.35], async read(net, b) {
    const q = `$select=species,mapdbh,latitude,longitude&$where=latitude::number between ${b[0]} and ${b[2]} and longitude::number between ${b[1]} and ${b[3]}&$order=treeid&$limit=50000`, rows = await net.json(`trees/sf-${b.map(v => v.toFixed(4)).join('_')}.json`, 'https://data.sf.gov/resource/tkzw-k3nq.json?' + encodeURI(q), { days: 90 });
    return (rows || []).map(r => { const [name, common] = words(r.species).split('::').map(words); return { lat: +r.latitude, lon: +r.longitude, name, common, h: 0, crown: 0, trunk: num(r.mapdbh) * 2.54 }; }).filter(r => r.name && !/^Tree\(s\)/.test(r.name)); // trunks in inches
  } },
  { id: 'paris', box: [48.81, 2.22, 48.91, 2.47], async read(net, b) {
    const rows = await net.json(`trees/paris-${b.map(v => v.toFixed(4)).join('_')}.json`, `https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/les-arbres/exports/json?where=${encodeURIComponent(`in_bbox(geo_point_2d,${b.join(',')})`)}&select=genre,espece,libellefrancais,hauteurenm,circonferenceencm,geo_point_2d`, { days: 90 });
    return (rows || []).map(r => ({ lat: r.geo_point_2d?.lat, lon: r.geo_point_2d?.lon, name: words(`${r.genre || ''} ${r.espece || ''}`), common: r.libellefrancais, h: num(r.hauteurenm), crown: 0, trunk: num(r.circonferenceencm) / Math.PI }));
  } },
];
for (const u of ['https://data.london.gov.uk', 'https://data.sf.gov', 'https://opendata.paris.fr']) allow(u);

// The trees of a city's list inside a square, in local metres: { id, list: [{ x, y, h, r, name, common, k }] }, or null where no list is known. h or r is 0 where the list does not say.
export async function listedTrees(net, G, half) {
  const dLat = half / 111200, dLon = dLat / Math.cos(G.lat * Math.PI / 180), b = [G.lat - dLat, G.lon - dLon, G.lat + dLat, G.lon + dLon], L = LISTS.find(l => b[2] > l.box[0] && b[0] < l.box[2] && b[3] > l.box[1] && b[1] < l.box[3]); if (!L) return null;
  const seen = new Set(), list = []; for (const t of await L.read(net, b)) {
    if (!(t.lat && t.lon)) continue; const [x, y] = G.local([t.lon, t.lat]).map(v => Math.round(v * 100) / 100), key = `${Math.round(x)},${Math.round(y)}`; if (Math.abs(x) > half - 1 || Math.abs(y) > half - 1 || seen.has(key)) continue; seen.add(key);
    // thin trunks belong to young trees: a usual height for the trunk where the list gives none
    const k = kindOf(t.name), told = t.h >= 1 && t.h < 45, h = told ? t.h : 0, usual = t.trunk ? Math.min(k === 'small' ? 8 : 22, 2.2 + 1.9 * Math.sqrt(t.trunk)) : 0; list.push({ x, y, h: +h.toFixed(1), usual: +usual.toFixed(1), r: t.crown > 1 && t.crown < 32 ? +(t.crown / 2).toFixed(1) : 0, name: t.name || undefined, common: t.common || undefined, k });
  }
  return { id: L.id, list };
}

// Joins the list with the trees that the laser found. winter: the scan was flown while the trees were bare. high(x, y): height of whatever the laser saw around a point, or 0. free(x, y): no house stands there
export function joinTrees(scanned, listed, { winter, high, free }) {
  const pairs = [], gone = new Set(), used = new Set(), cell = 10, near = new Map(); let known = 0, added = 0, missing = 0;
  scanned.forEach((t, i) => { const k = `${Math.floor(t.x / cell)},${Math.floor(t.y / cell)}`; (near.get(k) || near.set(k, []).get(k)).push(i); });
  const around = (x, y) => { const out = [], i = Math.floor(x / cell), j = Math.floor(y / cell); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) out.push(...near.get(`${i + a},${j + b}`) || []); return out; };
  listed.forEach((l, j) => { for (const i of around(l.x, l.y)) { const d = Math.hypot(scanned[i].x - l.x, scanned[i].y - l.y); if (d < Math.min(6, 2.5 + scanned[i].r * .5)) pairs.push([d, i, j]); } }); pairs.sort((a, b) => a[0] - b[0]);
  const partner = new Map(); for (const [, i, j] of pairs) if (!used.has(i) && !partner.has(j)) { used.add(i); partner.set(j, i); }
  const out = []; listed.forEach((l, j) => {
    const t = partner.has(j) ? scanned[partner.get(j)] : null, about = { sp: l.name, en: l.common, k: l.k, list: 1 }; if (!t && !free(l.x, l.y)) return;
    if (t) { const h = winter && l.h ? Math.max(t.h, l.h * .85) : t.h, r = winter ? l.r || t.r : t.r; out.push({ ...t, ...about, x: l.x, y: l.y, h: +h.toFixed(1), r: +Math.max(r, .8).toFixed(2), b: +Math.max(h === t.h && !winter ? t.b : 0, h * (l.k === 'plane' ? .3 : l.k === 'cone' ? .1 : .25)).toFixed(1) }); known++; return; }
    const seen = high(l.x, l.y); if (!winter && seen < 1.5 && (l.h || l.usual) > 5) { missing++; return; } // felled, or planted after the flight
    const h = l.h || (seen > 2 ? Math.min(seen, l.usual || 14) : l.usual || 4); out.push({ ...about, x: l.x, y: l.y, h: +h.toFixed(1), r: +(l.r || Math.max(.8, h * (l.k === 'column' || l.k === 'cone' ? .17 : .27))).toFixed(2), b: +(h * (l.k === 'plane' ? .3 : l.k === 'cone' ? .1 : .25)).toFixed(1), c: [96, 112, 74], map: 1 }); added++;
  });
  // What the laser took for small trees right under a listed crown are its branches
  const crowns = new Map(); for (const t of out) { const k = `${Math.floor(t.x / cell)},${Math.floor(t.y / cell)}`; (crowns.get(k) || crowns.set(k, []).get(k)).push(t); }
  scanned.forEach((t, i) => { if (used.has(i)) return; const a = Math.floor(t.x / cell), b = Math.floor(t.y / cell); for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) for (const c of crowns.get(`${a + p},${b + q}`) || []) if (Math.hypot(c.x - t.x, c.y - t.y) < c.r * (winter ? .9 : .6) && t.h < c.h * 1.1) gone.add(i); });
  scanned.forEach((t, i) => { if (!used.has(i) && !gone.has(i)) out.push(t); }); return { trees: out, known, added, missing, branches: gone.size };
}
