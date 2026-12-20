// The separate process in which the desktop app plans and builds places, so that the window never waits for it. It does one job and ends; stopping a job is ending the process.
import fs from 'node:fs';
import path from 'node:path';
import { regionOf } from './region.mjs';
import { scansAt } from './coverage.mjs';

const ONE = 800; // metres along one side up to which a place is read in one piece

process.parentPort.once('message', async ({ data }) => {
  const { what, job, index, folders } = data, tell = m => process.parentPort.postMessage(m);
  try {
    if (what === 'details') { const a = JSON.parse(fs.readFileSync(path.join(folders.places, job.id, 'about.json'), 'utf8')), { createNet } = await import('./net.mjs'), { streetDetails } = await import('./details.mjs'), d = await streetDetails(createNet(folders.cache), regionOf(a.outline, a.half, a.outlines), a.half); if (d) { const to = path.join(folders.places, job.id, 'details.json'); fs.writeFileSync(to + '.new', JSON.stringify(d)); fs.renameSync(to + '.new', to); } tell({ type: 'result', result: !!d }); setTimeout(() => process.exit(0), 200); return; }
    const G = regionOf(job.outline, 0, job.outlines), list = JSON.parse(fs.readFileSync(index, 'utf8')), full = { ...job, scans: scansAt(list, G, G.HALF), farScans: scansAt(list, G, 2500) };
    const land = job.kind === 'land', many = job.kind === 'laser' && (job.outlines?.length > 1 || 2 * G.HALF > ONE); // laser detail over a large region is read in sections and shown like a terrain place
    const result = many ? what === 'plan' ? await (await import('./estimate.mjs')).planSections(job, { ...folders, index: list, tell }) : await (await import('./land.mjs')).buildLand(job, { ...folders, index: list, tell }) : land ? what === 'plan' ? await (await import('./estimate.mjs')).planLand(job, { ...folders, tell }) : await (await import('./land.mjs')).buildLand(job, { ...folders, tell }) : what === 'plan' ? await (await import('./estimate.mjs')).plan(full, { ...folders, tell }) : await (await import('./build.mjs')).build(full, { ...folders, tell }); tell({ type: 'result', result });
  } catch (e) { tell({ type: 'error', message: e.code === 'ENOSPC' ? 'The disk is full.' : e.message, stack: e.stack }); }
  setTimeout(() => process.exit(0), 200);
});
