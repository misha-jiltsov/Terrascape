// Where the user's places are kept: in a folder of this computer when the desktop app runs, and in the storage of the browser on the website. The website only shows places; it never builds any.
const STORE = 'terrascape-places', plainError = e => new Error(e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
export const slug = (name, used) => { const word = name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '') || 'place'; let id = word, n = 2; while (used.has(id) || id === 'alamo') id = `${word}-${n++}`; return id; };
// The facts the globe needs about a place; the desktop app does the same in desktop/builder.js
const brief = a => ({ pipeline: a.pipeline || 1, latest: a.pipeline || 1, news: [], settings: a.settings || {}, id: a.id, name: a.name, where: a.where, lat: a.lat, lon: a.lon, half: a.half, sea: a.sea, entry: a.entry, made: a.made, counts: a.counts, outline: a.outline, outlines: a.outlines, laser: a.laser && { sections: a.laser.sections.length, bare: a.laser.bare }, square: a.square, kind: a.kind, missing: a.missing, model: !!a.model, only: a.only, from: a.from, parts: a.parts?.map(({ made, lat, lon, from }) => ({ made, lat, lon, from })) });

function browserShelf() {
  const at = (id, n) => new URL(`places/${id}/${n}`, document.baseURI).href, TYPE = { json: 'application/json', jpg: 'image/jpeg', bin: 'application/octet-stream' }, can = 'serviceWorker' in navigator && 'caches' in window;
  let ready = null; const start = () => ready ||= (async () => { if (!can) throw new Error('This browser cannot keep places. A private window, or an address without https, may be the reason.'); await navigator.serviceWorker.register(new URL('sw.js', document.baseURI)); await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise(ok => { navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true }); setTimeout(ok, 3000); }); return caches.open(STORE); })();
  const abouts = async c => Promise.all((await c.keys()).filter(q => q.url.endsWith('/about.json')).map(async q => (await c.match(q)).json())), wipe = async (c, id, keep = new Set()) => { const base = at(id, ''); for (const q of await c.keys()) if (q.url.startsWith(base) && !keep.has(q.url)) await c.delete(q); };
  return {
    desktop: false, async list() { if (!can || !await caches.has(STORE)) return []; const c = await start(); return (await abouts(c)).map(brief).sort((a, b) => a.made < b.made ? -1 : 1); },
    // The facts are written last, so a place that was only half stored is never listed
    async put(id, files, name) { const c = await start(), a = JSON.parse(new TextDecoder().decode(files.get('about.json'))); id ||= slug(name || a.name, new Set((await abouts(c)).map(q => q.id))); a.id = id; const keep = new Set([...files.keys()].map(n => at(id, n))), put = (n, b) => c.put(at(id, n), new Response(b, { headers: { 'Content-Type': TYPE[n.split('.').pop()] } })); navigator.storage?.persist?.().catch(() => {});
      try { const list = [...files].filter(([n]) => n !== 'about.json'); for (let i = 0; i < list.length; i += 30) await Promise.all(list.slice(i, i + 30).map(([n, b]) => put(n, b))); await put('about.json', JSON.stringify(a)); } catch (e) { if (e.name === 'QuotaExceededError') throw new Error('The storage of this browser is full. Remove a place you no longer need.'); throw e; } await wipe(c, id, keep); return brief(a); },
    async remove(id) { const c = await start(); await c.delete(at(id, 'about.json')); await wipe(c, id); },
  };
}
// Where the desktop app can be downloaded; tools/make-site.mjs fills it in
export const appLink = () => document.querySelector('meta[name=get-app]')?.content || '';
export const createShelf = () => window.desktop?.putPlace ? { desktop: true, list: () => desktop.places(), put: (id, files, name) => desktop.putPlace({ id, name, files: [...files] }).catch(e => { throw plainError(e); }), remove: id => desktop.removePlace(id) } : browserShelf();
