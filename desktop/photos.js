// Reads street photos of a finished place in the background, so that its buildings get the windows, doors and colours they really have (see photos/photo-fronts.mjs).
// It runs at low priority, waits while the app or a game uses the graphics card, can be stopped at any time and goes on where it was. The photos come from Panoramax (open, no key) and from Mapillary, with the user's own free key.
const { safeStorage, powerMonitor } = require('electron');
const { spawn, execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');

// Reading one front takes about 40 s on a laptop graphics card (cutting it out of its photos, then finding its parts), and finding and lining up the photos about
// 10 minutes for a place; the app says so before it starts. After each place the time it really took is kept, and used for the next guess
const PER_FRONT = 40, SETUP = 600, READER = { id: 'onnx-community/Qwen3-VL-2B-Instruct-ONNX', size: 1.39e9, name: 'Qwen3-VL 2B', licence: 'Apache 2.0', by: 'Qwen team (Alibaba Cloud); ONNX build by onnx-community' };
const KEY = /^MLY\|\d{5,25}\|[0-9a-f]{16,64}$/i, MODELS = 1.1e9, SHARE = { 'photo-place': [0, .08], 'photo-skyline': [.08, .2], cut: [.2, .45], find: [.45, .97], 'read-fronts': [.2, .45], 'merge-fronts': [.97, 1] };
const SAY = { 'photo-place': 'Finding street photos and where they were taken', 'photo-skyline': 'Lining the photos up with the roofs', 'read-fronts': 'Cutting the walls out of the photos', cut: 'Cutting the walls out of the photos', find: 'Finding windows, doors and balconies', 'merge-fronts': 'Putting the photos of each wall together' };
// folder: the user data folder. root: where the scripts are. building(): whether a place is being built just now
function createPhotos({ folder, root, places, ID, send, building }) {
  const script = path.join(root, 'photos/photo-fronts.mjs'), secret = path.join(folder, 'street-photos.key'), work = path.join(folder, 'street-photos'), models = path.join(folder, 'models');
  let running = null, waiting = [], held = '', getting = null; const queue = path.join(folder, 'street-photos-queue.json'), speedFile = path.join(folder, 'street-photos-speed.json'), choice = path.join(folder, 'street-photos-reader.json');
  // what waits is kept, so that it goes on after the app is opened again
  const keep = () => fs.writeFile(queue, JSON.stringify({ waiting: [...(running ? [running.id] : []), ...waiting.filter(w => w !== running?.id)] })).catch(() => {});
  fs.readFile(queue, 'utf8').then(t => { const l = JSON.parse(t).waiting || []; for (const id of l) if (ID.test(id) && !waiting.includes(id)) waiting.push(id); if (waiting.length) setTimeout(next, 60000); }).catch(() => {});
  // the better reader: chosen by the user, downloaded only then
  const reader = async () => { try { return JSON.parse(await fs.readFile(choice, 'utf8')).reader === 'qwen' ? 'qwen' : 'standard'; } catch { return 'standard'; } };
  const readerHere = async () => await size(path.join(models, ...READER.id.split('/'))) > READER.size * .95;
  // on battery the work waits for the charger: it would empty the battery
  const battery = () => { try { return powerMonitor.isOnBatteryPower(); } catch { return false; } };
  powerMonitor.on?.('on-battery', () => { if (running) { held = 'battery'; waiting.unshift(running.id); halt(true); } tell(); }); powerMonitor.on?.('on-ac', () => { held = ''; next(); tell(); });
  // Windows encrypts the key for this user. It is never shown again, written to a log or sent to anyone but Mapillary
  const key = async () => { try { return safeStorage.decryptString(await fs.readFile(secret)); } catch { return ''; } };
  const state = async () => ({ held: battery() ? 'battery' : held, reader: await reader(), readerHere: await readerHere(), getting, better: READER, key: !!await key(), ready: !!await fs.stat(script).catch(() => null), models: await size(models) > MODELS * .8, download: MODELS, running: running && { id: running.id, done: running.done, step: running.step, quiet: running.quiet }, waiting: [...waiting] });
  async function size(d) { let n = 0; for (const f of await fs.readdir(d, { withFileTypes: true }).catch(() => [])) { const p = path.join(d, f.name); n += f.isDirectory() ? await size(p) : (await fs.stat(p).catch(() => ({ size: 0 }))).size; } return n; }
  const tell = async () => send({ about: 'photos', type: 'state', ...await state() });
  async function next() {
    if (running || !waiting.length) return; if (battery()) { held = 'battery'; tell(); return; } if (building() || getting) { setTimeout(next, 15000); return; } held = ''; const id = waiting.shift(), own = running = { id, done: 0, step: 'Starting', quiet: false, t: Date.now() }, token = await key(), better = await reader() === 'qwen' && await readerHere(); /* without a token only Panoramax is asked, which needs none */ keep();
    const child = own.child = spawn(process.execPath, [script], { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', TERRASCAPE_PLACE: path.join(places, id), TERRASCAPE_WORK: path.join(work, id), TERRASCAPE_MODELS: models, ...(better ? { FRONTS_READER: 'qwen' } : {}), ...(token ? { MAPILLARY_TOKEN: token } : {}) } }); let rest = '', last = '', wrong = '';
    const line = t => { const m = t.match(/^PROGRESS (\S+) (\d+) (\d+)/); if (m) { const [a, b] = SHARE[m[1]] || [0, 0]; own.done = Math.max(own.done, a + (b - a) * Math.min(1, m[2] / Math.max(1, m[3]))); own.step = SAY[m[1]] || own.step; own.note = +m[3] > 1 ? `${m[2]} of ${m[3]} walls` : ''; own.quiet = false; } else if (/waiting: /.test(t)) own.quiet = true; else if (/^READER standard/.test(t)) { fs.writeFile(choice, JSON.stringify({ reader: 'standard', unable: last })).catch(() => {}); send({ about: 'photos', type: 'reader-off', message: last }); return; } else { if (t.trim()) last = t.trim(); return; } send({ about: 'photos', type: 'progress', id, done: own.done, step: own.step, note: own.note, quiet: own.quiet }); };
    child.stdout.on('data', d => { rest += d; const l = rest.split(/\r?\n/); rest = l.pop(); l.forEach(line); }); child.stderr.on('data', d => { wrong = (wrong + d).slice(-3000); });
    const end = async code => { if (running !== own) return; running = null; if (own.paused) { keep(); tell(); return; } /* waits for the charger or the download, and goes on from here */ if (code === 0) { waiting = waiting.filter(w => w !== id); try { const f = JSON.parse(await fs.readFile(path.join(work, id, 'round', 'found.json'), 'utf8')), n = Object.keys(f).length; if (n > 5) await fs.writeFile(speedFile, JSON.stringify({ perFront: Math.max(10, ((Date.now() - own.t) / 1000 - SETUP) / n) })); } catch { /* no guess kept */ } } keep(); send({ about: 'photos', type: code === 0 ? 'finished' : 'failed', id, stopped: !!own.stopped, message: code === 0 ? last : (wrong.match(/(?:Error: )([^\n]+)/)?.[1] || last || 'It ended unexpectedly').replaceAll(token, '(key)') }); tell(); next(); };
    child.once('error', e => { wrong = `Error: ${e.message}`; end(1); }); child.once('exit', end); tell();
  }
  // The steps are processes of their own: all of them end together
  const halt = (quietly) => { if (!running?.child) return; running.stopped = !quietly; running.paused = !!quietly; if (process.platform === 'win32') execFile('taskkill', ['/PID', String(running.child.pid), '/T', '/F'], { windowsHide: true }, () => {}); else running.child.kill(); };
  async function getReader() { if (getting) return state(); const free = await fs.statfs(folder).then(s => s.bavail * s.bsize, () => Infinity); if (free < READER.size * 1.5) throw new Error(`The better reader needs ${(READER.size / 1e9).toFixed(1)} GB and some room to spare: there are only ${(free / 1e9).toFixed(1)} GB free`); if (running) { waiting.unshift(running.id); halt(true); }
      getting = { done: 0 }; const child = spawn(process.execPath, [path.join(root, 'photos/get-reader.mjs')], { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', TERRASCAPE_MODELS: models } }); getting.child = child; let rest = '', wrong = '';
      child.stdout.on('data', d => { rest += d; const l = rest.split(/\r?\n/); rest = l.pop(); for (const t of l) { const m = t.match(/^PROGRESS download (\d+) (\d+)/); if (m) { getting.done = Math.min(1, m[1] / m[2]); send({ about: 'photos', type: 'reader', done: getting.done }); } } }); child.stderr.on('data', d => { wrong = (wrong + d).slice(-2000); });
      child.once('exit', async code => { const stopped = getting?.stopped; getting = null; if (code !== 0 && !stopped) send({ about: 'photos', type: 'failed', id: '', message: `The better reader could not be downloaded. ${wrong.match(/Error: ([^\n]+)/)?.[1] || ''}`.trim() }); if (code !== 0) await fs.writeFile(choice, JSON.stringify({ reader: 'standard' })); tell(); next(); }); tell(); return state(); }
  function cancelReader() { if (!getting?.child) return; getting.stopped = true; if (process.platform === 'win32') execFile('taskkill', ['/PID', String(getting.child.pid), '/T', '/F'], { windowsHide: true }, () => {}); else getting.child.kill(); }
  return {
    state,
    async setKey(text) { text = String(text || '').trim(); if (!text) { await fs.rm(secret, { force: true }); return state(); } if (!KEY.test(text)) throw new Error('This does not look like a Mapillary token. It starts with MLY| and has three parts.'); if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows cannot keep a key safe here'); await fs.writeFile(secret, safeStorage.encryptString(text)); return state(); },
    async start(id) { if (!ID.test(id)) throw new Error('Unknown place'); const about = JSON.parse(await fs.readFile(path.join(places, id, 'about.json'), 'utf8').catch(() => { throw new Error('Unknown place'); })); if (about.kind === 'land') throw new Error('Street photos can only be matched in places made from a laser scan'); /* Panoramax needs no key: Mapillary is asked as well where there is one */ if (running?.id !== id && !waiting.includes(id)) waiting.push(id); keep(); next(); return state(); },
    // how many fronts, and how long, before it starts
    async estimate(id) { if (!ID.test(id)) throw new Error('Unknown place'); const out = await new Promise((ok, no) => execFile(process.execPath, [path.join(root, 'photos/photo-estimate.mjs')], { cwd: root, windowsHide: true, timeout: 60000, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', TERRASCAPE_PLACE: path.join(places, id), TERRASCAPE_WORK: path.join(work, id) } }, (e, t) => e ? no(new Error('Could not count the fronts of this place')) : ok(t))); const { fronts } = JSON.parse(out.trim().split(/\r?\n/).pop()); let per = PER_FRONT; try { per = JSON.parse(await fs.readFile(speedFile, 'utf8')).perFront || per; } catch { /* first time: the usual guess */ } const done = await fs.readFile(path.join(work, id, 'round', 'found.json'), 'utf8').then(t => Object.values(JSON.parse(t)).filter(f => f.views.every(v => v.boxes)).length, () => 0); return { fronts, done, seconds: Math.round(SETUP + Math.max(0, fronts - done) * per) }; },
    // the better reader: turning it on downloads it (with the size shown first), turning it off keeps the download
    async setReader(which) { which = which === 'qwen' ? 'qwen' : 'standard'; await fs.writeFile(choice, JSON.stringify({ reader: which })); if (which === 'qwen' && !await readerHere()) await getReader(); return state(); },
    getReader,
    cancelReader,
    cancel() { waiting = []; keep(); halt(); }, stop: () => { halt(); cancelReader(); }, busy: () => !!running || !!getting,
  };
}
module.exports = { createPhotos };
