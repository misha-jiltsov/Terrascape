// Downloads with a cache on disk. Every file is written under another name first and then renamed, so a stopped download never leaves half a file.
import fs from 'node:fs/promises';
import path from 'node:path';

export const AGENT = 'globe-viewer/0.9'; // names the kind of program, as map services ask, and nothing about the user
const pause = ms => new Promise(r => setTimeout(r, ms)), HOSTS = ['s3-us-west-2.amazonaws.com', 'www.opengeodata.nrw.de', 'geo.api.vlaanderen.be', 'imagery.nationalmap.gov', 's3.amazonaws.com', 'tiles.openfreemap.org', 'tiles.maps.eox.at', 'basemap.nationalmap.gov',
  'copernicus-dem-30m.s3.amazonaws.com', 'copernicus-dem-90m.s3.amazonaws.com', 'esa-worldcover.s3.eu-central-1.amazonaws.com', 'stac.overturemaps.org', 'overturemaps-us-west-2.s3.us-west-2.amazonaws.com', 'service.pdok.nl', 'environment.data.gov.uk', 'overpass-api.de', 'cyberjapandata.gsi.go.jp', 'data.geopf.fr', 'data.geo.admin.ch', 'api.plateauview.mlit.go.jp', 'data.3dbag.nl', '3dbag.fsn1.your-objectstorage.com'];
// The servers of the photos in web/earth/sources.json are added by pictures.mjs
export const allow = url => { const { host } = new URL(url); if (!HOSTS.includes(host)) HOSTS.push(host); };

// Why a download did not work, in words that say what to do. The code at the end is for a search on the internet.
const reason = (e, url) => { const host = new URL(url).host, kept = 'What was downloaded so far is kept.'; return e.name === 'TimeoutError' ? `${host} took too long to answer. Try again later. ${kept}` : e.name === 'TypeError' || e.cause ? `No connection to ${host}. Is this computer online? ${kept}${e.cause?.code ? ` (${e.cause.code})` : ''}` : `The download did not work: ${e.message}. Try again later. ${kept}`; };

const lost = e => e.name === 'TimeoutError' || e.name === 'TypeError' || !!e.cause;
// Fetches a file or a part of one. A server may take `first` ms before it starts to answer; after that, 20 s of silence means that the connection is gone.
async function read(url, options, first, take = null) {
  const c = new AbortController(); let timer; const watch = ms => { const t = Date.now(); clearTimeout(timer); timer = setTimeout(() => Date.now() - t > ms + 1000 ? watch(ms) : c.abort(new DOMException('No answer', 'TimeoutError')), ms); }; watch(first); // an alarm that comes late means that this process was busy calculating, and the answer may be waiting
  try { const r = await fetch(url, { ...options, signal: c.signal }), parts = []; if (r.ok && r.body) for await (const p of r.body) { take ? (take(p), options.bytes = (options.bytes || 0) + p.length) : parts.push(p); watch(20000); } else r.body?.cancel().catch(() => {}); return { status: r.status, ok: r.ok, length: +r.headers.get('content-length'), later: +r.headers.get('retry-after') || 0, body: Buffer.concat(parts) }; } finally { clearTimeout(timer); }
}

// One server that does not answer can be done without; no internet at all cannot. Asks two others to tell which it is.
const PROBE = ['https://tiles.openfreemap.org/planet', 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/0/0/0.png'];
const offline = async () => (await Promise.all(PROBE.map(u => read(u, { headers: { 'user-agent': AGENT } }, 8000).then(() => true, () => false)))).every(v => !v);
// For steps that have another way when a server fails: passes the error on when there is no internet at all
export const unlessOffline = f => e => { if (e.offline) throw e; return f(e); };

// part(): the same cache, counting its own downloads as well, for steps that run side by side
// patience: how long to keep trying when the connection is lost, in ms. One that comes back in time does no harm.
export function createNet(folder, parent = null, patience = 60000) {
  const count = { bytes: 0, files: 0, fromDisk: 0 }, add = (bytes, files, disk) => { count.bytes += bytes; count.files += files; count.fromDisk += disk; parent?.add(bytes, files, disk); }; let gone = false;
  // away(true): the connection was lost and is being tried again. away(false): it is back. Set onAway to hear it.
  const away = v => { if (v !== gone) { gone = v; N.onAway(v); } parent?.away(v); };
  // Runs a request again when it failed: for a minute while there is no connection, and a few times when the server answered something wrong
  async function again(url, tries, work) {
    const began = Date.now(); for (let t = 0; ; t++) try { const r = await work(); away(false); return r; } catch (e) {
      if (e.code === 'ENOSPC') throw new Error('The disk is full.'); if (lost(e) ? t && Date.now() - began > patience : t + 1 >= tries) throw lost(e) && await offline() ? Object.assign(new Error('The internet connection was lost. What was downloaded so far is kept, so a new try starts from there.'), { offline: true }) : new Error(reason(e, url)); if (lost(e)) away(true); await pause(e.later || Math.min(8000, 600 * 2 ** t)); // a server that is asked too often says how long to wait
    }
  }
  // key: path below the cache folder. Answers null when the server says there is no such file. days: how long a copy stays good.
  async function get(key, url, { days = 3650, tries = 5, wait = 30000, good = () => true, range = null } = {}) { // range: [from, to) when only a part of the file is wanted
    if (!HOSTS.includes(new URL(url).host)) throw new Error('Unknown data server: ' + new URL(url).host);
    const file = path.join(folder, key), old = await fs.stat(file).catch(() => null); if (old && Date.now() - old.mtimeMs < days * 864e5) { const b = await fs.readFile(file); if (good(b)) { add(0, 0, 1); return b; } }
    return again(url, tries, async () => {
        const r = await read(url, { headers: { 'user-agent': AGENT, ...(range ? { range: `bytes=${range[0]}-${range[1] - 1}` } : {}) } }, wait); if (r.status === 404 || r.status === 204) return null; if (!r.ok) throw Object.assign(new Error(`${new URL(url).host} answered ${r.status}`), { later: r.status === 429 ? Math.min(75, r.later || 20) * 1000 : 0 });
        if (range && r.status !== 206) throw new Error(`${new URL(url).host} does not send parts of files`); const b = r.body; if (!good(b)) throw new Error(`${new URL(url).host} sent something unexpected`); add(b.length, 1, 0);
        await fs.mkdir(path.dirname(file), { recursive: true }); const temp = `${file}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.part`; await fs.writeFile(temp, b); await fs.rename(temp, file); return b;
    });
  }
  const json = async (key, url, o) => { const b = await get(key, url, { ...o, good: b => b[0] === 123 || b[0] === 91 }); return b && JSON.parse(b); };
  // A large file of which only a short form is kept. reader() makes { take(part), end() }; what end() answers is saved instead of the file
  async function digest(key, url, reader) {
    if (!HOSTS.includes(new URL(url).host)) throw new Error('Unknown data server: ' + new URL(url).host); const file = path.join(folder, key), old = await fs.readFile(file, 'utf8').catch(() => null); if (old) { add(0, 0, 1); return JSON.parse(old); }
    return again(url, 4, async () => { const w = reader(), o = { headers: { 'user-agent': AGENT } }, r = await read(url, o, 60000, p => w.take(p)); if (r.status === 404) return null; if (!r.ok) throw Object.assign(new Error(`${new URL(url).host} answered ${r.status}`), { later: r.status === 429 ? 20000 : 0 }); add(o.bytes || 0, 1, 0); const v = await w.end(); await fs.mkdir(path.dirname(file), { recursive: true }); const temp = `${file}.${process.pid}.part`; await fs.writeFile(temp, JSON.stringify(v)); await fs.rename(temp, file); return v; });
  }
  const has = async key => !!(await fs.stat(path.join(folder, key)).catch(() => null));
  // How many bytes a file on a server has
  async function size(key, url) {
    if (!HOSTS.includes(new URL(url).host)) throw new Error('Unknown data server: ' + new URL(url).host); const file = path.join(folder, key), old = await fs.readFile(file, 'utf8').catch(() => null); if (+old > 0) return +old;
    return again(url, 4, async () => { const r = await read(url, { method: 'HEAD', headers: { 'user-agent': AGENT } }, 30000), n = r.length; if (!r.ok || !n) throw new Error(`${new URL(url).host} answered ${r.status}`); await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, String(n)); return n; });
  }
  // Runs work over a list, several at a time
  async function each(list, at, work) { let next = 0, stop = false; await Promise.all(Array.from({ length: Math.min(at, list.length) }, async () => { while (next < list.length && !stop) { const i = next++; try { await work(list[i], i); } catch (e) { stop = true; throw e; } } })); }
  const N = { get, digest, allow, has, json, size, each, count, folder, add, away, onAway() {}, part: () => createNet(folder, N, patience) }; return N;
}
