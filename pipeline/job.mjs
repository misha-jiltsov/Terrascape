// What every kind of build shares: reporting steps, writing into a temporary folder, and giving the finished place its name in one move.
import fs from 'node:fs/promises';
import path from 'node:path';

export const VERSION = JSON.parse(await fs.readFile(new URL('./version.json', import.meta.url), 'utf8')).version;
const SETTINGS = ['kind', 'heights', 'imagery', 'cell', 'points', 'first', 'buildings', 'trees', 'cars', 'far', 'ring']; // what the user chose, kept so that the place can be built again in the same way

// Windows refuses to rename a folder while a virus scanner or the search index still reads its new files. A moment later it works.
export async function rename(from, to) { for (let i = 0; ; i++) try { return await fs.rename(from, to); } catch (e) { if (i > 30 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e; await new Promise(r => setTimeout(r, 250)); } }

export function createJob({ job, net, places, tell }) {
  const started = performance.now(), measured = { steps: {} }, temp = path.join(places, `.building-${job.id}`), final = path.join(places, job.id);
  net.onAway = v => tell({ type: 'log', level: v ? 'warning' : 'info', text: v ? 'The internet connection was lost. Trying again for about a minute.' : 'The internet connection is back.' });
  return {
    measured, temp, say: (text, level = 'info') => tell({ type: 'log', text, level }), out: async (f, d) => { const to = path.join(temp, f); await fs.mkdir(path.dirname(to), { recursive: true }); await fs.writeFile(to, d); },
    async step(id, name, work) {
      const t = performance.now(), own = net.part(); tell({ type: 'step', id, name, state: 'running', progress: 0 }); let shown = 0, last = 0; own.onAway = v => { if (v) tell({ type: 'step', id, name, state: 'running', progress: last, note: 'no connection, trying again for a minute' }); }; const at = (v, note) => { const now = performance.now(); if (v < 1 && now - shown < 200) return; shown = now; last = v; tell({ type: 'step', id, name, state: 'running', progress: v, note: note ?? `${(own.count.bytes / 1e6).toFixed(1)} MB` }); };
      const r = await work(at, own), took = performance.now() - t, bytes = own.count.bytes; measured.steps[id] = { seconds: took / 1000, bytes }; tell({ type: 'step', id, name, state: 'done', progress: 1, took, note: bytes ? `${(bytes / 1e6).toFixed(1)} MB downloaded` : r?.note || '' }); return r;
    },
    async begin() { await fs.rm(temp, { recursive: true, force: true }); await fs.mkdir(temp, { recursive: true }); },
    abandon: () => fs.rm(temp, { recursive: true, force: true }).catch(() => {}),
    // about: everything known about the place. measured is filled in here, at the last moment.
    async finish(about) {
      about = { ...about, pipeline: VERSION, settings: Object.fromEntries(SETTINGS.filter(k => job[k] !== undefined).map(k => [k, job[k]])) };
      Object.assign(measured, { seconds: (performance.now() - started) / 1000, peak: process.resourceUsage().maxRSS * 1024, bytes: net.count.bytes, files: net.count.files, fromDisk: net.count.fromDisk }); let size = 0; const walk = async d => { for (const f of await fs.readdir(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) await walk(p); else size += (await fs.stat(p)).size; } }; await walk(temp); measured.disk = size; await fs.writeFile(path.join(temp, 'about.json'), JSON.stringify({ ...about, measured }, null, 1));
      await fs.copyFile(path.join(final, 'fronts.json'), path.join(temp, 'fronts.json')).catch(() => {}); // what street photos showed stays true
      const old = path.join(places, `.old-${job.id}`); await fs.rm(old, { recursive: true, force: true }); const had = await rename(final, old).then(() => true, e => { if (e.code === 'ENOENT') return false; throw e; }); try { await rename(temp, final); } catch (e) { if (had) await rename(old, final); throw e; } await fs.rm(old, { recursive: true, force: true }).catch(() => {}); return { ...about, measured };
    },
  };
}
