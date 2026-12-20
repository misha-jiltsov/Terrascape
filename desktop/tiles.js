// Map pictures and heights for the Earth view. The page asks for app://place/tiles/<source>/<z>/<x>/<y>; this file fetches the tile from
// the one fixed address of that source and keeps a copy on disk. When the copies outgrow the limit, the longest unused ones are deleted.
const fs = require('node:fs/promises');
const path = require('node:path');

const AGENT = 'globe-viewer/0.9'; // names the kind of program, as map services ask, and nothing about the user
const DAY = 864e5, KEEP = 30 * DAY, KEEP_MISSING = 7 * DAY, LIMITS = [256, 512, 1024, 2048, 4096], MB = 1048576;

// session: a separate Electron session without cookies. folder: where the copies go. web: where sources.json is.
function createTiles({ session, folder, web }) {
  session.setUserAgent(AGENT);
  const index = new Map(); // file name -> { size, used, made }; size 0 means the source has no such tile
  let total = 0, limit = 1024 * MB, changed = false, cleaning = false, sources = {}, search = null, lastSearch = 0, queue = Promise.resolve();
  const refused = new Map(); // source -> when it may be asked again, after it said no
  const found = new Map(), busy = new Map(), count = { downloaded: 0, bytes: 0, fromDisk: 0 }, file = key => path.join(folder, key), book = path.join(folder, 'index.json');

  const ready = (async () => {
    const S = JSON.parse(await fs.readFile(path.join(web, 'earth', 'sources.json'), 'utf8')); sources = { ...S.imagery, ...S.elevation }; search = S.search;
    // The search service must be replaceable without a new version of the app: services.json in the user data folder overrides it.
    try { const own = JSON.parse(await fs.readFile(path.join(folder, '..', 'services.json'), 'utf8')).search; if (typeof own?.enabled === 'boolean') search.enabled = own.enabled; if (typeof own?.url === 'string' && own.url.startsWith('https://')) search.url = own.url; } catch { /* no such file: keep the standard service */ }
    await fs.mkdir(folder, { recursive: true });
    try {
      const saved = JSON.parse(await fs.readFile(book, 'utf8')); if (LIMITS.includes(saved.limit)) limit = saved.limit * MB;
      for (const [k, size, used, made] of saved.files) { index.set(k, { size, used, made }); total += size; } for (const [q, r] of saved.found || []) found.set(q, r);
    } catch { // no index, or a damaged one: count what is really there
      for (const s of await fs.readdir(folder, { withFileTypes: true })) if (s.isDirectory()) for (const f of await fs.readdir(path.join(folder, s.name))) { const i = await fs.stat(path.join(folder, s.name, f)); index.set(`${s.name}/${f}`, { size: i.size, used: i.mtimeMs, made: i.mtimeMs }); total += i.size; }
    }
  })();

  async function save() {
    if (!changed) return; changed = false;
    const text = JSON.stringify({ limit: limit / MB, files: [...index].map(([k, v]) => [k, v.size, v.used, v.made]), found: [...found].slice(-500) });
    try { await fs.writeFile(book + '.new', text); await fs.rename(book + '.new', book); } catch { changed = true; }
  }
  setInterval(save, 20000).unref();
  async function trim() {
    if (cleaning || total <= limit) return; cleaning = true;
    try { for (const [k, v] of [...index].sort((a, b) => a[1].used - b[1].used)) { if (total <= limit * .9) break; index.delete(k); total -= v.size; if (v.size) await fs.rm(file(k), { force: true }); } } finally { cleaning = false; changed = true; }
  }

  async function fetchTile(key, url) {
    const name = key.split('/')[0], pause = refused.get(name); if (pause?.until > Date.now()) throw Object.assign(new Error('resting'), { refused: true });
    const r = await session.fetch(url, { headers: { 'User-Agent': AGENT }, credentials: 'omit', signal: AbortSignal.timeout(20000) });
    if (r.status === 404) { index.set(key, { size: 0, used: Date.now(), made: Date.now() }); changed = true; return null; }
    const type = r.headers.get('content-type') || '';
    if (r.status === 403 || r.status === 429 || r.status === 503 || (r.ok && type.startsWith('text/html'))) { const wait = Math.min(300000, (pause?.wait || 10000) * 2); refused.set(name, { until: Date.now() + wait, wait }); throw Object.assign(new Error(`refused with ${r.status}`), { refused: true }); } refused.delete(name);
    if (!r.ok || !type.startsWith('image/')) throw new Error(`answered ${r.status}`);
    const data = Buffer.from(await r.arrayBuffer()); if (data.length > 2 * MB) throw new Error('too large'); count.downloaded++; count.bytes += data.length;
    try { await fs.mkdir(path.dirname(file(key)), { recursive: true }); await fs.writeFile(file(key), data); total += data.length - (index.get(key)?.size || 0); index.set(key, { size: data.length, used: Date.now(), made: Date.now() }); changed = true; trim(); } catch { /* a full disk must not stop the map */ }
    return data;
  }

  const address = (url, z, x, y, date) => { const E = 20037508.342789244, s = 2 * E / 2 ** z; return url.replace('{z}', z).replace('{x}', x).replace('{-y}', 2 ** z - 1 - y).replace('{y}', y).replace('{date}', date).replace('{bbox}', [x * s - E, E - (y + 1) * s, (x + 1) * s - E, E - y * s].map(v => v.toFixed(3)).join()); }; // as in pipeline/address.mjs
  const image = data => new Response(data, { headers: { 'Content-Type': data[0] === 0x89 ? 'image/png' : 'image/jpeg', 'Cache-Control': 'no-store' } }), none = () => new Response(null, { status: 404 });
  async function tile(url) {
    await ready; const m = url.pathname.match(/^\/tiles\/([a-z]{1,20})\/(\d{1,2})\/(\d{1,6})\/(\d{1,6})$/), s = m && Object.hasOwn(sources, m[1]) && sources[m[1]], date = url.searchParams.get('date') || '';
    if (!s) return none(); const [z, x, y] = m.slice(2).map(Number); if (z > s.max || x >= 2 ** z || y >= 2 ** z || (date && !/^20\d\d-[01]\d-[0-3]\d$/.test(date)) || (s.daysAgo && !date)) return none();
    const key = `${m[1]}/${date && date + '_'}${z}_${x}_${y}`, have = index.get(key), age = have ? Date.now() - have.made : Infinity; let copy = null;
    if (have) { have.used = Date.now(); changed = true; if (!have.size && age < KEEP_MISSING) return none(); if (have.size) { try { copy = await fs.readFile(file(key)); } catch { total -= have.size; index.delete(key); } } if (copy && age < KEEP) { count.fromDisk++; return image(copy); } }
    if (!busy.has(key)) busy.set(key, fetchTile(key, address(s.url, z, x, y, date)).finally(() => busy.delete(key)));
    try { const data = await busy.get(key); return data ? image(data) : none(); } catch (e) { return copy ? image(copy) : new Response(null, { status: e.refused ? 429 : 502 }); }
  }

  // Place search. OpenStreetMap's rules: at most one question per second, remember the answers, never while typing.
  async function find(url) {
    await ready; const q = (url.searchParams.get('q') || '').trim().replace(/\s+/g, ' ').slice(0, 120), key = q.toLowerCase(), answer = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
    if (!search.enabled) return answer({ error: 'Online search is switched off.' }, 503); if (!q) return answer([]);
    const old = found.get(key); if (old && Date.now() - old.made < KEEP) return answer(old.list);
    const ask = queue.then(async () => {
      const rest = lastSearch + 1100 - Date.now(); if (rest > 0) await new Promise(r => setTimeout(r, rest)); lastSearch = Date.now();
      const r = await session.fetch(`${search.url}?${new URLSearchParams({ q, format: 'jsonv2', limit: '6', 'accept-language': 'en' })}`, { headers: { 'User-Agent': AGENT }, credentials: 'omit', signal: AbortSignal.timeout(15000) }); lastSearch = Date.now(); if (!r.ok) throw new Error(`The search service answered ${r.status}.`);
      const list = (await r.json()).slice(0, 6).map(p => ({ name: String(p.name || ''), text: String(p.display_name || ''), lat: +p.lat, lon: +p.lon, box: (p.boundingbox || []).map(Number), type: String(p.addresstype || p.type || '') })); found.set(key, { made: Date.now(), list }); changed = true; return list;
    });
    queue = ask.catch(() => {}); try { return answer(await ask); } catch (e) { return answer({ error: /^The /.test(e.message) ? e.message : 'The search service could not be reached. Is this computer online?' }, 502); }
  }

  // What stands at a spot, to name a place after it. Same service, same rules: one question per second for searches and spots together.
  const spots = new Map();
  async function where(url) {
    await ready; const lat = +url.searchParams.get('lat'), lon = +url.searchParams.get('lon'), zoom = url.searchParams.get('zoom') === '14' ? '14' : '17', key = `${zoom},${lat.toFixed(4)},${lon.toFixed(4)}`, answer = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
    if (!search.enabled) return answer({ error: 'Online search is switched off.' }, 503); if (!(Math.abs(lat) <= 85 && Math.abs(lon) <= 180)) return answer({ error: 'Not a spot on the map' }, 400); if (spots.has(key)) return answer(spots.get(key));
    const ask = queue.then(async () => {
      const rest = lastSearch + 1100 - Date.now(); if (rest > 0) await new Promise(r => setTimeout(r, rest)); lastSearch = Date.now();
      const r = await session.fetch(`${search.url.replace(/search$/, 'reverse')}?${new URLSearchParams({ lat: lat.toFixed(4), lon: lon.toFixed(4), zoom, format: 'jsonv2', 'accept-language': 'en' })}`, { headers: { 'User-Agent': AGENT }, credentials: 'omit', signal: AbortSignal.timeout(15000) }); lastSearch = Date.now(); if (!r.ok) throw new Error(`The search service answered ${r.status}.`);
      const a = await r.json(), out = { name: String(a.name || ''), category: String(a.category || ''), type: String(a.type || ''), address: Object.fromEntries(Object.entries(a.address || {}).map(([k, v]) => [k, String(v)])) }; spots.set(key, out); return out;
    });
    queue = ask.catch(() => {}); try { return answer(await ask); } catch (e) { return answer({ error: /^The /.test(e.message) ? e.message : 'The search service could not be reached. Is this computer online?' }, 502); }
  }

  // One map tile with the buildings of OpenStreetMap, for "count them". The address of the tiles changes with each weekly edition, so it is asked first.
  const MAPS = 'https://tiles.openfreemap.org/planet'; let edition = null;
  async function buildings(url) {
    await ready; const m = url.pathname.match(/^\/buildings\/14\/(\d{1,5})\/(\d{1,5})$/); if (!m || m[1] >= 16384 || m[2] >= 16384) return none();
    const key = `buildings/14_${m[1]}_${m[2]}`, have = index.get(key), old = have?.size ? await fs.readFile(file(key)).catch(() => null) : null, answer = (b, made) => new Response(b, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Made': new Date(made).toISOString().slice(0, 10) } });
    if (old) { have.used = Date.now(); changed = true; if (Date.now() - have.made < KEEP) return answer(old, have.made); }
    const ask = async u => { const r = await session.fetch(u, { headers: { 'User-Agent': AGENT }, credentials: 'omit', signal: AbortSignal.timeout(20000) }); if (r.status === 404 || r.status === 204) return null; if (!r.ok) throw new Error(`The map service answered ${r.status}.`); return r; };
    try {
      if (!edition || Date.now() - edition.at > DAY) { const t = (await (await ask(MAPS)).json()).tiles[0]; if (!t.startsWith('https://tiles.openfreemap.org/')) throw new Error('The map service gave an unexpected address.'); edition = { at: Date.now(), url: t }; }
      const r = await ask(edition.url.replace('{z}', 14).replace('{x}', m[1]).replace('{y}', m[2])); if (!r) return none(); const data = Buffer.from(await r.arrayBuffer()); if (data.length > 8 * MB) throw new Error('The map tile is too large.'); count.downloaded++; count.bytes += data.length;
      try { await fs.mkdir(path.dirname(file(key)), { recursive: true }); await fs.writeFile(file(key), data); total += data.length - (have?.size || 0); index.set(key, { size: data.length, used: Date.now(), made: Date.now() }); changed = true; trim(); } catch { /* a full disk must not stop the count */ }
      return answer(data, Date.now());
    } catch (e) { return old ? answer(old, have.made) : new Response(/^The map/.test(e.message) ? e.message : 'The map service could not be reached. Is this computer online?', { status: 502 }); }
  }

  return {
    tile, find, where, buildings, save,
    async info() { await ready; return { used: total, limit, limits: LIMITS.map(v => v * MB), files: index.size, folder, ...count }; },
    async setLimit(bytes) { await ready; if (!LIMITS.includes(bytes / MB)) throw new Error('Not a possible limit'); limit = bytes; changed = true; await trim(); await save(); },
    async clear() { await ready; for (const id of [...Object.keys(sources), 'buildings']) await fs.rm(path.join(folder, id), { recursive: true, force: true }); index.clear(); total = 0; found.clear(); changed = true; await save(); },
  };
}
module.exports = { createTiles };
