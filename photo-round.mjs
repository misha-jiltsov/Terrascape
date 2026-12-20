// Photos that look all round (360 degrees), from Panoramax (open, no key: many towns of France publish theirs there under Licence Ouverte) and from Mapillary (with the user's own key).
// A car or a walker takes one every few metres, so they show nearly every house front straight on.
//   panoramas(place, houses): which of them see which front, going by where they were taken and what stands in between in the scan
import fs from 'node:fs';
import { WORK } from './photo-paths.mjs';
import { allFronts, C, HALF, ground } from './photo-pose.mjs';
import { couldSee } from './facade-measure.mjs';
import { get, token } from './street-photos.mjs';

const FIELDS = 'id,computed_geometry,captured_at,width,height,camera_type,sfm_cluster', FILE = () => WORK + 'photos/round.json', wait = ms => new Promise(r => setTimeout(r, ms));
const ask = async (url, tries = 3) => (await get('https://graph.mapillary.com/' + url, 'json', tries, { Authorization: `OAuth ${token()}` })).data || [];

// All of them, in small squares, because the answer holds at most 500 and takes long for a large area. Kept on disk.
export async function listRound({ LAT, LON, k }, log = () => {}) {
  const at = [LAT, LON, HALF, !!token()].join(); try { const c = JSON.parse(fs.readFileSync(FILE(), 'utf8')); if (c.key === at) return c.out; } catch { /* not asked before */ }
  const n = Math.ceil(2 * HALF / 70), dl = HALF / 110540, dn = HALF / (111320 * k), cells = [], all = new Map(); let failed = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) cells.push([i, j]);
  await Promise.all([0, 1, 2].map(async () => { for (let c; (c = cells.pop());) { if (!token()) continue; const [i, j] = c, box = [LON - dn + 2 * dn * i / n, LAT - dl + 2 * dl * j / n, LON - dn + 2 * dn * (i + 1) / n, LAT - dl + 2 * dl * (j + 1) / n].map(v => v.toFixed(6)); try { for (const m of await ask(`images?bbox=${box}&is_pano=true&limit=500&fields=${FIELDS}`)) if (m.computed_geometry && m.camera_type === 'spherical' && m.sfm_cluster?.id) all.set(m.id, { id: 'mapillary-' + m.id, lat: m.computed_geometry.coordinates[1], lon: m.computed_geometry.coordinates[0], width: m.width, height: m.height, year: new Date(m.captured_at).getFullYear(), cluster: m.sfm_cluster.id }); } catch (e) { failed++; log(e.message); } } }));
  for (const p of await panoramax({ LAT, LON, k }, log)) all.set(p.id, p);
  const out = [...all.values()]; if (failed) log(`${failed} squares gave no answer`); fs.writeFileSync(FILE(), JSON.stringify({ key: at, failed, out })); return out;
}

// Panoramax: its own search answers at most 500 photos, so the place is asked in squares too. Only photos all round, with a compass direction and an open licence
const OPEN = /^(CC-BY|CC-BY-SA|CC0|etalab|ODbL|LO)/i;
async function panoramax({ LAT, LON, k }, log) {
  const n = Math.ceil(2 * HALF / 140), dl = HALF / 110540, dn = HALF / (111320 * k), cells = [], out = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) cells.push([i, j]); let failed = 0;
  await Promise.all([0, 1].map(async () => { for (let c; (c = cells.pop());) { const [i, j] = c, box = [LON - dn + 2 * dn * i / n, LAT - dl + 2 * dl * j / n, LON - dn + 2 * dn * (i + 1) / n, LAT - dl + 2 * dl * (j + 1) / n].map(v => v.toFixed(6)); try {
    for (const f of (await get(`https://api.panoramax.xyz/api/search?bbox=${box}&limit=500`, 'json', 3)).features || []) { const p = f.properties, o = p['pers:interior_orientation'] || {}, [w, h] = o.sensor_array_dimensions || [8192, 4096]; if (o.field_of_view !== 360 || p['view:azimuth'] == null || !OPEN.test(p.license || '') || !f.assets?.hd?.href) continue;
      out.push({ id: 'panoramax-' + f.id, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], width: w, height: h, year: new Date(p.datetime).getFullYear(), cluster: f.collection, heading: p['view:azimuth'], url: f.assets.hd.href, small: f.assets.sd?.href, author: p['geovisio:producer'] || 'unknown', licence: /etalab/i.test(p.license) ? 'Licence Ouverte 2.0 (Etalab)' : p.license.replace(/-(\d)/, ' $1').replace(/-/g, ' '), source: 'Panoramax', page: `https://api.panoramax.xyz/#focus=pic&pic=${f.id}`, round: true }); }
  } catch (e) { failed++; log(`Panoramax: ${e.message}`); } } }));
  if (failed) log(`Panoramax: ${failed} squares gave no answer`); return out;
}

const around = (x, y) => { const z0 = ground(x, y) + 2.4; return { x, y, up: 2.4, f: 1 / (2 * Math.PI), R: 1, see: (X, Y, Z) => { const d = Math.hypot(X - x, Y - y); return [0, Math.atan2(Z - z0, d) / (2 * Math.PI), d]; } }; };
// For each front the best photo of each of the best few drives. Answers { photos, wanted: photo id -> [house number in the list] }
export function chooseRound(list, { LAT, LON, k }, groups = 4) {
  const size = {}; for (const m of list) { size[m.cluster] = (size[m.cluster] || 0) + 1; m.x = (m.lon - LON) * 111320 * k; m.y = (m.lat - LAT) * 110540; } const use = list.filter(m => size[m.cluster] >= 10 && Math.abs(m.x) < HALF && Math.abs(m.y) < HALF), wanted = new Map(), count = { fronts: 0, seen: 0 }, views = [];
  for (const { h, k: n, w } of allFronts()) {
    count.fronts++; const mx = (w.p[0] + w.q[0]) / 2, my = (w.p[1] + w.q[1]) / 2, best = new Map();
    for (const m of use) { if (Math.hypot(m.x - mx, m.y - my) > 34) continue; const c = couldSee(h, n, w, around(m.x, m.y), m.width, m.height); if (!c || c.share < .5) continue; const s = c.share * c.facing * Math.min(1, c.scale / 60); if (s > (best.get(m.cluster)?.s || 0)) best.set(m.cluster, { m, s }); } if (best.size) count.seen++; views.push({ n, best });
  }
  // drives that many houses share come first, so that fewer have to be fetched
  const worth = {}; for (const v of views) for (const [g, b] of v.best) worth[g] = (worth[g] || 0) + b.s;
  for (const v of views) for (const [, b] of [...v.best].sort((p, q) => q[1].s * (1 + worth[q[0]] / 40) - p[1].s * (1 + worth[p[0]] / 40)).slice(0, groups)) wanted.set(b.m, [...(wanted.get(b.m) || []), v.n]);
  return { photos: [...wanted.keys()], wanted: new Map([...wanted].map(([m, v]) => [m.id, v])), count };
}
// What is needed to place and fetch the chosen ones
export async function detail(photos, log = () => {}) {
  const file = WORK + 'photos/round-detail.json'; let kept = {}; try { kept = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first time */ }
  const todo = photos.filter(p => p.source !== 'Panoramax').filter(p => !kept[p.id] || Date.now() - kept[p.id].at > 2 * 864e5 && !fs.existsSync(`${WORK}photos/${p.id}.jpg`)); await Promise.all(Array.from({ length: 6 }, async () => { for (let p; (p = todo.pop());) try { const m = await get(`https://graph.mapillary.com/${p.id.slice(10)}?fields=computed_rotation,thumb_original_url,creator`, 'json', 3, { Authorization: `OAuth ${token()}` }); kept[p.id] = { at: Date.now(), rotation: m.computed_rotation, url: m.thumb_original_url, author: m.creator?.username || 'unknown' }; await wait(50); } catch (e) { log(`${p.id}: ${e.message}`); } })); fs.writeFileSync(file, JSON.stringify(kept));
  return photos.filter(p => p.source === 'Panoramax' || kept[p.id]?.rotation).map(p => p.source === 'Panoramax' ? p : ({ ...p, ...kept[p.id], source: 'Mapillary', licence: 'CC BY-SA 4.0', page: `https://www.mapillary.com/app/?pKey=${p.id.slice(10)}`, round: true }));
}
