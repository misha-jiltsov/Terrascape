// Plans and builds places in a separate process, and looks after the folder they are kept in (%APPDATA%\Terrascape\places).
const { shell, utilityProcess } = require('electron');
const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const ID = /^[a-z0-9][a-z0-9-]{0,50}$/, FILE = /^(?:land\/|town\/)?(?:tiles\/\d{1,2}-\d{1,3}-\d{1,3}|[a-z]+(?:-[a-z]+)?)\.(?:bin|json|jpg)$/, CACHE_LIMIT = 6e9;
// folder: the user data folder. web: the viewer files. send(message): tells the page what happens.
function createBuilder({ folder, web, script, send }) {
  const places = path.join(folder, 'places'), cache = path.join(folder, 'source-cache'), index = path.join(web, 'coverage', 'us-lidar.json');
  let running = null, planning = null, adding = null, waiting = []; // waiting: places to build again, one after the other
  const latest = fs.readFile(path.join(path.dirname(script), 'version.json'), 'utf8').then(t => JSON.parse(t), () => ({ version: 1, changes: {} }));
  // What a stopped build or a crash left behind. A place whose swap was interrupted gets its old version back.
  const ready = (async () => { await fs.mkdir(places, { recursive: true }); for (const f of await fs.readdir(places)) { const p = path.join(places, f); if (f.startsWith('.building-')) await fs.rm(p, { recursive: true, force: true }); else if (f.startsWith('.old-')) { const to = path.join(places, f.slice(5)); if (await fs.stat(to).catch(() => null)) await fs.rm(p, { recursive: true, force: true }); else await fs.rename(p, to); } } })().catch(() => {});

  // Only plain values in the expected ranges reach the pipeline
  function check(j) {
    // several shapes that make one place: each is checked like a single one, and the square around all of them counts as the outline
    if (Array.isArray(j?.outlines) && j.outlines.length > 1) { if (j.outlines.length > 40) throw new Error('A place can have at most 40 sections'); const all = j.outlines.map(outline => check({ ...j, outlines: null, outline }).outline), X = all.flat().map(p => p[0]), Y = all.flat().map(p => p[1]), [w, e, s, n] = [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)]; return { ...check({ ...j, outlines: null, outline: [[w, s], [e, s], [e, n], [w, n]] }), outlines: all, reread: Array.isArray(j.reread) ? j.reread.filter(i => Number.isInteger(i) && i >= 0 && i < all.length) : undefined }; }
    const num = (v, a, b) => typeof v === 'number' && v >= a && v <= b; if (!j || typeof j !== 'object') throw new Error('Nothing to build'); if (!Array.isArray(j.outline) || j.outline.length < 3 || j.outline.length > 60 || !j.outline.every(p => Array.isArray(p) && p.length === 2 && num(p[0], -180, 180) && num(p[1], -80, 80))) throw new Error('The outline is not valid');
    const lons = j.outline.map(p => p[0]), lats = j.outline.map(p => p[1]); const kind = j.kind === 'land' ? 'land' : 'laser', most = kind === 'land' ? .37 : .05; if ((Math.max(...lons) - Math.min(...lons)) * Math.cos(lats[0] * Math.PI / 180) > most || Math.max(...lats) - Math.min(...lats) > most) throw new Error('The region is too large');
    const text = (v, n) => String(v || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
    return { kind, heights: ['copernicus', 'tiles'].includes(j.heights) ? j.heights : 'auto', ring: j.ring !== false, name: text(j.name, 60) || 'New place', where: text(j.where, 80), outline: j.outline, cell: j.cell === 1 ? 1 : .5, points: num(j.points, 1, 200) ? j.points : null, buildings: j.buildings !== false, trees: j.trees !== false, cars: j.cars !== false, far: j.far !== false, imagery: j.imagery === 'satellite' ? 'satellite' : 'aerial', first: typeof j.first === 'string' && /^[\w.-]{1,120}$/.test(j.first) ? j.first : undefined, estimate: j.estimate && typeof j.estimate === 'object' ? JSON.parse(JSON.stringify(j.estimate).slice(0, 20000)) : null };
  }
  const clean = (v, n) => String(v || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n), slug = (name, used) => { const word = name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'place'; let id = word, n = 2; while (used.includes(id) || id === 'alamo') id = `${word}-${n++}`; return id; };
  function start(what, job, hear) {
    const child = utilityProcess.fork(script, [], { serviceName: 'Terrascape builder', stdio: 'pipe' }); child.once('spawn', () => { try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* it only runs at normal speed then */ } }); let last = null, text = ''; child.stderr?.on('data', d => { text = (text + d).slice(-2000); });
    const done = new Promise((ok, no) => { child.on('message', m => { if (m.type === 'result') { last = m; ok(m.result); } else if (m.type === 'error') { last = m; no(new Error(m.message)); } else hear(m); }); child.on('exit', code => { if (!last) no(Object.assign(new Error(child.stopped ? 'Stopped' : `The builder ended unexpectedly (${code}). ${/heap|memory/i.test(text) ? 'It ran out of memory: choose a smaller region or larger cells.' : ''}`), { stopped: child.stopped })); }); });
    child.postMessage({ what, job, index, folders: { cache, places } }); return { child, done };
  }
  const kill = p => { p.child.stopped = true; p.child.kill(); };
  // The oldest downloads go first when there are too many
  async function trim() { const files = []; const walk = async d => { for (const f of await fs.readdir(d, { withFileTypes: true }).catch(() => [])) { const p = path.join(d, f.name); if (f.isDirectory()) await walk(p); else if (d.includes(`${path.sep}sections`)) { /* read once at a cost of minutes, and small: these stay, so that a place can grow */ } else { const s = await fs.stat(p).catch(() => null); if (s && f.name.endsWith('.part') && Date.now() - s.mtimeMs > 36e5) await fs.rm(p, { force: true }).catch(() => {}); /* left by a download that was stopped */ else if (s) files.push({ p, s: s.size, t: Math.max(s.atimeMs, s.mtimeMs) }); } } }; await walk(cache); let total = files.reduce((a, f) => a + f.s, 0); for (const f of files.sort((a, b) => a.t - b.t)) { if (total <= CACHE_LIMIT) break; await fs.rm(f.p, { force: true }); total -= f.s; } return total; }
  // settings: what was chosen when it was built. Places from before version 2 only kept a part of that.
  const brief = (a, v) => ({ pipeline: a.pipeline || 1, latest: v.version, news: Object.entries(v.changes).filter(([n]) => +n > (a.pipeline || 1)).map(([, t]) => t), settings: a.settings || { ...a.options, kind: a.kind || 'laser', imagery: a.options?.imagery || (a.imagery === 'satellite' ? 'satellite' : 'aerial') },  id: a.id, name: a.name, where: a.where, lat: a.lat, lon: a.lon, half: a.half, sea: a.sea, entry: a.entry, made: a.made, counts: a.counts, outline: a.outline, outlines: a.outlines, laser: a.laser && { sections: a.laser.sections.length, bare: a.laser.bare }, square: a.square, kind: a.kind, missing: a.missing, model: !!a.model, only: a.only, from: a.from, parts: Array.isArray(a.parts) ? a.parts.map(({ made, lat, lon, from }) => ({ made, lat, lon, from })) : undefined });

  const names = () => waiting.map(j => ({ id: j.id, name: j.name })), queue = () => send({ type: 'queue', about: 'build', waiting: names() }), next = () => { if (running || !waiting.length) return; const job = waiting.shift(); launch(job); queue(); };
  function launch(job) {
    send({ type: 'begun', about: 'build', id: job.id, name: job.name, kind: job.kind, again: !!job.again });
    const p = running = { ...start('build', job, m => { if (m.type === 'step') { const s = p.steps.find(s => s.id === m.id); s ? Object.assign(s, m) : p.steps.push({ ...m }); } send({ ...m, about: 'build' }); }), job, steps: [], began: Date.now() };
    p.done.then(async a => { const v = await latest; running = null; send({ type: 'finished', about: 'build', place: brief(a, v), measured: a.measured, estimate: a.estimate }); trim().catch(() => {}); next(); }, async e => { running = null; await new Promise(r => setTimeout(r, 300)); await fs.rm(path.join(places, `.building-${job.id}`), { recursive: true, force: true }).catch(() => {}); send({ type: 'failed', about: 'build', message: e.message, stopped: !!e.stopped }); next(); });
  }

  return {
    places, async list() { await ready; const out = []; for (const f of await fs.readdir(places).catch(() => [])) if (ID.test(f)) try { const a = JSON.parse(await fs.readFile(path.join(places, f, 'about.json'), 'utf8')); if (a.id === f) out.push(brief(a, await latest)); } catch { /* not a place */ } return out.sort((a, b) => a.made < b.made ? -1 : 1); },
    // The streets, courts and lamps of a place that was built while the map service was busy. Answers whether they are there now; nothing is asked while a place is being built
    async details(id, older = false) { // older: the page found that what is there was made by an earlier version. If nothing comes, the old ones stay
      await ready; if (!ID.test(id)) throw new Error('Unknown place'); const has = f => fs.stat(path.join(places, id, f)).then(() => true, () => false); if (!older && await has('details.json')) return true; if (adding || running || waiting.length || !await has('about.json')) return false;
      const p = adding = start('details', { id }, () => {}); try { return await p.done; } catch { return false; } finally { if (adding === p) adding = null; }
    },
    // Only the name changes; the folder keeps its own
    async rename(id, name) {
      await ready; name = String(name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 60); if (!ID.test(id)) throw new Error('Unknown place'); if (!name) throw new Error('A name is needed'); if (running?.job.id === id) throw new Error('This place is being built just now. Rename it when that is done.');
      const file = path.join(places, id, 'about.json'), a = JSON.parse(await fs.readFile(file, 'utf8')); a.name = name; await fs.writeFile(file + '.new', JSON.stringify(a, null, 1)); await fs.rename(file + '.new', file); for (const j of waiting) if (j.id === id) j.name = name; return brief(a, await latest);
    },
    // Keeps an imported place. With the id of a place that is there, the new one takes its place and the old one goes to the Recycle Bin. The page made the files, and here only names and sizes that a place can have are let through.
    async put(p) {
      await ready; const files = p?.files; if (!Array.isArray(files) || files.length < 3 || files.length > 60000 || !files.every(f => Array.isArray(f) && FILE.test(f[0]) && f[1] instanceof Uint8Array) || new Set(files.map(f => f[0])).size !== files.length || files.reduce((s, f) => s + f[1].length, 0) > 4e9) throw new Error('This place cannot be kept');
      const text = files.find(f => f[0] === 'about.json')?.[1]; if (!text || !files.some(f => f[0] === 'place.json')) throw new Error('This place is not complete'); const a = JSON.parse(Buffer.from(text).toString('utf8')), there = p.id !== null && p.id !== undefined; if (there && (!ID.test(p.id) || p.id === 'alamo' || !await fs.stat(path.join(places, p.id, 'about.json')).catch(() => null))) throw new Error('This place no longer exists');
      if (!running && adding?.done) { const q = adding; kill(q); await q.done.catch(() => {}); if (adding === q) adding = null; } // newer street details can be fetched again when the place is opened
      if (running || adding || waiting.some(j => j.id === p.id)) throw new Error('A place is being built or changed just now. Import when that is done.'); if (![a.lat, a.lon, a.half].every(Number.isFinite)) throw new Error('This place is not complete'); a.name = clean(a.name, 60) || 'Imported place'; const id = a.id = there ? p.id : slug(clean(p.name, 60) || a.name, await fs.readdir(places)), to = path.join(places, id), tmp = path.join(places, `.building-${id}`), mine = adding = { child: { kill() {} } };
      try {
        await fs.rm(tmp, { recursive: true, force: true }); for (const d of new Set(files.map(f => path.dirname(f[0])))) await fs.mkdir(path.join(tmp, d), { recursive: true }); for (let i = 0; i < files.length; i += 32) await Promise.all(files.slice(i, i + 32).map(([n, b]) => fs.writeFile(path.join(tmp, n), n === 'about.json' ? JSON.stringify(a, null, 1) : b)));
        if (there) { await shell.trashItem(to); if (await fs.stat(to).catch(() => null)) throw new Error('The old version could not be moved to the Recycle Bin, so nothing was changed'); } await fs.rename(tmp, to); return brief(a, await latest);
      } finally { if (adding === mine) adding = null; await fs.rm(tmp, { recursive: true, force: true }).catch(() => {}); }
    },
    async remove(id) { await ready; if (!ID.test(id)) throw new Error('Unknown place'); if (running?.job.id === id) throw new Error('This place is being built just now. Stop that first.'); waiting = waiting.filter(j => j.id !== id); queue(); await shell.trashItem(path.join(places, id)); },
    status: () => running && { job: running.job, steps: running.steps, began: running.began, waiting: names() },
    async plan(j) { await ready; if (planning) kill(planning); const p = planning = start('plan', check(j), m => send({ ...m, about: 'plan' })); try { return await p.done; } finally { if (planning === p) planning = null; } },
    async build(j) {
      await ready; if (running || waiting.length) throw new Error('Another place is being built. Wait for it, or stop it first.'); const job = check(j), id = job.id = slug(job.name, await fs.readdir(places)); launch(job); return { id, name: job.name };
    },
    // Builds places again under their own names. The old version of each stays until the new one is complete; see finish in pipeline/job.mjs.
    async rebuild(list) {
      await ready; if (!Array.isArray(list) || !list.length || list.length > 200) throw new Error('Nothing to build'); const jobs = [];
      for (const j of list) { if (!ID.test(j?.id) || !await fs.stat(path.join(places, j.id, 'about.json')).catch(() => null)) throw new Error('This place no longer exists'); jobs.push({ ...check(j), id: j.id, again: true }); }
      for (const job of jobs) { waiting = waiting.filter(w => w.id !== job.id); waiting.push(job); } queue(); next(); return names();
    },
    unqueue(id) { waiting = typeof id === 'string' ? waiting.filter(j => j.id !== id) : []; queue(); },
    cancel() { if (running) kill(running); }, cancelPlan() { if (planning) kill(planning); },
    async cacheInfo() { return { bytes: await trim(), limit: CACHE_LIMIT, folder: cache }; },
    async hardware() {
      const run = (f, a) => new Promise(ok => execFile(f, a, { timeout: 4000, windowsHide: true }, (e, out) => ok(e ? '' : out))), sys = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32'), gpus = [];
      if (process.platform === 'win32') {
        for (const l of (await run(path.join(sys, 'nvidia-smi.exe'), ['--query-gpu=name,memory.total,memory.free', '--format=csv,noheader,nounits'])).trim().split('\n')) { const [name, total, free] = l.split(',').map(s => s.trim()); if (+total) gpus.push({ name, total: +total * 1048576, free: +free * 1048576, how: 'read from the NVIDIA driver' }); }
        const reg = await run(path.join(sys, 'reg.exe'), ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}', '/s', '/v', 'HardwareInformation.qwMemorySize']); for (const m of reg.matchAll(/qwMemorySize\s+REG_QWORD\s+0x([0-9a-f]+)/gi)) { const v = parseInt(m[1], 16); if (v > 5e8 && !gpus.some(g => Math.abs(g.total - v) < 1e9)) gpus.push({ name: '', total: v, how: 'read from the Windows registry' }); }
      }
      const disk = await fs.statfs(folder).catch(() => null); return { cpu: os.cpus()[0]?.model.replace(/\s+/g, ' ').trim() || 'Unknown', cores: os.cpus().length, ram: os.totalmem(), freeRam: os.freemem(), disk: disk ? disk.bavail * disk.bsize : null, gpus };
    },
    busy: () => !!running || waiting.length > 0,
    stop() { waiting = []; for (const p of [running, planning, adding]) if (p) kill(p); },
  };
}
module.exports = { createBuilder, ID };
