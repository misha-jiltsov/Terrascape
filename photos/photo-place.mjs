// First step of reading street photos: chooses the all-round photos that show the most fronts and places them in the laser scan. Writes photos/round-poses.json
import fs from 'node:fs';
import { meta, WORK } from './photo-paths.mjs';
import { chooseRound, detail, listRound } from './photo-round.mjs';
import { placeByCloud, placeByTag } from './photo-cloud.mjs';
import { capPhotos } from './photo-cache.mjs';
const log = t => console.log(t), M = meta(), c = chooseRound(await listRound(M, log), M), P = await detail(c.photos, log), file = WORK + 'photos/round-poses.json';
log(`${c.count.fronts} walls, ${c.count.seen} of them near a photo, ${P.length} photos`); let kept = {}; try { kept = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first time */ }
const { poses, report } = await placeByCloud(P.filter(p => !kept[p.id] && p.source !== 'Panoramax'), M, log); Object.assign(poses, placeByTag(P.filter(p => !kept[p.id] && p.source === 'Panoramax'), M)); for (const r of report) if (r.why) log(`group of ${r.photos}: ${r.why}`);
fs.writeFileSync(file, JSON.stringify({ ...kept, ...poses }, (k, v) => k === 'pose' ? undefined : v)); log(`${Object.keys(poses).length} photos placed`);
capPhotos(WORK + '..', WORK);
