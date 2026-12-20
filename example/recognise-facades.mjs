// Step 5 (optional): reads real wall colours and window rows from openly licensed street photos.
//   node example/recognise-facades.mjs
// 1. find photos (photos/street-photos.mjs)  2. label their pixels with an open AI model (photos/photo-labels.mjs)
// 3. work out where each was taken by matching its skyline to the laser scan (photos/photo-pose.mjs)
//    Mapillary photos come with 3D points, which are fitted to the scanned walls instead (photos/photo-cloud.mjs)
//    or, for clear photos that fail this, use the corners marked by hand in example/house-fronts.json
// 4. cut out every house front the photo really sees, flatten it, and measure colour and windows
// Writes web/facades.json. The viewer uses it where it exists and falls back to invented fronts elsewhere.
import fs from 'node:fs';
import { WORK, meta } from '../photos/photo-paths.mjs';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { env, pipeline, RawImage } from '@huggingface/transformers';
import { commons, mapillary, download } from '../photos/street-photos.mjs';
import { label, readLabels } from '../photos/photo-labels.mjs';
import { D, solve } from '../photos/photo-pose.mjs';
import { placeByCloud, revive } from '../photos/photo-cloud.mjs';
import { couldSee, flatten, flattenMarked, frontOf, wallColour, windowGrid } from '../photos/facade-measure.mjs';
import { summarise } from '../photos/facade-summary.mjs';
env.cacheDir = 'data/models';

// A photo is trusted only if its skyline fits the scan closely, the buildings it shows are where the scan says, no other direction fits nearly as well,
// and the camera recorded its focal length. Checked by eye: without the focal length, wrong places can fit just as well as the right one.
export const trusted = (r, photo) => !!r.pose && !!photo.f && r.error < .3 && r.overlap > .6 && r.rival > .08;
const PIX = .1; // metres per pixel of an automatically flattened front
const MIN_SEEN = .5, MIN_DETAIL = 9; // share of the front in view, photo pixels per metre

// How many groups of Mapillary photos to ask about one house, and how far ahead of the next best place a group's fit must be
const GROUPS = 5, AHEAD = .02;

async function main() {
  os.setPriority(os.constants.priority.PRIORITY_LOW); // takes a while; leave the computer usable
  const M = meta(), log = t => console.log(t), list = await commons(M), extra = await mapillary(M); log(`${list.length} usable photos on Wikimedia Commons${extra ? `, ${extra.length} on Mapillary` : '. No MAPILLARY_TOKEN in .env, so Mapillary was not asked'}`);
  const cloud = extra ? await cloudPoses(extra, M, log) : {}, views = new Map(), chosen = new Set(); // Mapillary has far more photos than needed: choose the best few of each house before fetching them
  for (const [k, h] of D.houses.entries()) { const w = frontOf(h); if (!w) continue; const v = []; for (const p of extra || []) { const r = cloud[p.id]; if (!r || r.rival < AHEAD || r.up < .7 || r.up > 3.3) continue; const c = couldSee(h, k, w, r.pose, p.width, p.height), scale = c && c.scale * Math.min(1, 2048 / p.width); if (c && c.share >= MIN_SEEN && scale >= MIN_DETAIL) v.push({ p, weight: c.share * c.facing * Math.min(1, scale / 25) }); } v.sort((a, b) => b.weight - a.weight); const from = new Set(); for (const { p } of v) if (from.size < GROUPS && !from.has(p.cluster)) { from.add(p.cluster); chosen.add(p); views.set(p.id, [...(views.get(p.id) || []), k]); } }
  if (extra) log(`${Object.keys(cloud).length} Mapillary photos placed in the scan; ${chosen.size} of them show a house front well`);
  const photos = await download([...list, ...chosen], log), cache = WORK + 'photos/poses.json', poses = fs.existsSync(cache) ? JSON.parse(fs.readFileSync(cache)) : {};
  for (const [i, p] of photos.entries()) { await label(p.file); if (i % 20 === 19) log(`labelled ${i + 1} of ${photos.length}`); if (p.source === 'Mapillary' || poses[p.id]) continue; p.x = (p.lon - M.LON) * 111320 * M.k; p.y = (p.lat - M.LAT) * 110540; const L = readLabels(p.file.replace(/\.jpg$/, '.lab')); poses[p.id] = L.w ? solve(p, L) : { why: 'unreadable' }; fs.writeFileSync(cache, JSON.stringify(poses)); }
  const good = photos.filter(p => p.source !== 'Mapillary' && trusted(poses[p.id], p)); log(`${good.length} Wikimedia photos could be placed with confidence`);
  const warn = console.warn; console.warn = () => {}; const finder = await pipeline('zero-shot-object-detection', 'Xenova/owlv2-base-patch16-ensemble', { dtype: 'q8', device: 'cpu' }); console.warn = warn;
  fs.rmSync(WORK + 'fronts', { recursive: true, force: true }); fs.mkdirSync(WORK + 'fronts', { recursive: true }); const seen = new Map();
  const measure = async (k, p, c, pix, how) => {
    const big = await new RawImage(c.data, c.W, c.H, 3).resize(Math.round(c.W * 760 / c.H), 760), m = c.H * pix / 760, boxes = []; let grid = null;
    if (c.scale > 13) {
      const found = (await finder(big, ['a window', 'a door', 'a garage door'], { threshold: .16 })).filter(f => f.label === 'a window').sort((a, b) => b.score - a.score);
      for (const f of found) { const b = [f.box.xmin, f.box.ymin, f.box.xmax, f.box.ymax].map(v => v * m), area = (b[2] - b[0]) * (b[3] - b[1]); if (area < c.W * c.H * pix * pix * .2 && boxes.every(q => Math.max(0, Math.min(b[2], q[2]) - Math.max(b[0], q[0])) * Math.max(0, Math.min(b[3], q[3]) - Math.max(b[1], q[1])) < .35 * Math.min(area, (q[2] - q[0]) * (q[3] - q[1])))) boxes.push(b); }
      grid = windowGrid(boxes, c.W * pix, c.H * pix);
    }
    for (const b of boxes) { const [x0, y0, x1, y1] = b.map(v => v / m | 0); for (let x = x0; x < x1; x++) for (const y of [y0, y1 - 1]) if (x >= 0 && y >= 0 && x < big.width && y < big.height) big.data.set([255, 0, 80], (y * big.width + x) * 3); for (let y = y0; y < y1; y++) for (const x of [x0, x1 - 1]) if (x >= 0 && y >= 0 && x < big.width && y < big.height) big.data.set([255, 0, 80], (y * big.width + x) * 3); }
    // glass is not wall: leave the window boxes out of the colour
    for (const b of boxes) for (let y = Math.max(0, b[1] / pix | 0); y < Math.min(c.H, b[3] / pix); y++) for (let x = Math.max(0, b[0] / pix | 0); x < Math.min(c.W, b[2] / pix); x++) c.ok[y * c.W + x] = 0;
    await big.save(`${WORK}fronts/${k}-${p.id}.png`); if (!seen.has(k)) seen.set(k, []);
    seen.get(k).push({ photo: p.id, year: p.year, source: p.source, group: p.cluster || p.id, evening: marked.evening.includes(p.id), how, colour: wallColour(c), grid, share: +c.share.toFixed(2), scale: +c.scale.toFixed(1), weight: c.share * c.facing * Math.min(1, c.scale / 25) });
  };
  const marked = JSON.parse(fs.readFileSync('example/house-fronts.json')); // evening: photos in golden or street light, whose colours are not to be trusted
  for (const p of photos) {
    if (!good.includes(p) && !marked[p.id] && !views.has(p.id)) continue; const image = (await RawImage.read(p.file)).rgb(), L = readLabels(p.file.replace(/\.jpg$/, '.lab'));
    for (const f of marked[p.id] || []) { const k = D.houses.findIndex(h => h.id === f.house), h = D.houses[k]; if (!h) continue; const eaves = h.roof.k === 'gable' ? h.roof.r - 2.6 : h.roof.z; await measure(k, p, ...(c => [c, c.pix])(flattenMarked(f.corners, Math.max(5, eaves - h.g), image, L)), 'marked'); }
    if (good.includes(p)) for (const [k, h] of D.houses.entries()) { const w = frontOf(h), c = w && flatten(h, k, w, poses[p.id].pose, image, L); if (c && c.share >= MIN_SEEN && c.scale >= MIN_DETAIL) await measure(k, p, c, PIX, 'matched'); }
    for (const k of views.get(p.id) || []) { const h = D.houses[k], c = flatten(h, k, frontOf(h), cloud[p.id].pose, image, L); if (c && c.share >= .3) { for (let y = 0; y < c.H; y++) for (let x = 0; x < c.W; x++) if (x < c.W * .12 || x > c.W * .88 || y < c.H * .08) c.ok[y * c.W + x] = 0; await measure(k, p, c, PIX, 'points'); } } // the fit can be a metre off, so the edges may show a neighbour or the sky
  }
  fs.writeFileSync(WORK + 'facades-raw.json', JSON.stringify(Object.fromEntries([...seen].map(([k, v]) => [D.houses[k].id, v]))));
  summarise([...seen], photos, good.length + chosen.size, log, (list.length + (extra?.length || 0)));
}
async function cloudPoses(photos, M, log) {
  const f = WORK + 'photos/cloud-poses.json'; let kept = {}; try { kept = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* first time */ }
  if (photos.filter(p => kept[p.id]).length < photos.length * .3) { kept = (await placeByCloud(photos, M, log)).poses; fs.writeFileSync(f, JSON.stringify(kept, (k, v) => k === 'pose' ? undefined : v)); }
  return revive(kept);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) { await main(); process.exit(0); }
