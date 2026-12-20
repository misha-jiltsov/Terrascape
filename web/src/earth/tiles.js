// Keeps map tiles in memory and asks for new ones, the most useful first. One store for pictures (on the graphics chip), one for heights.
import * as THREE from '../../three.module.js';
import { log } from '../core/log.js';

const MANY = 16, GIVE_UP = 400, LINGER = 130; // LINGER: ms a tile must stay in view before it is fetched, so that a flight does not ask for everything it passes
const RATE = 60; // requests a second to one server, unless its entry in sources.json says otherwise. Other limits: // tiles on their way at once; ms after which an unwanted one is stopped
// The same as in pipeline/address.mjs
const direct = (url, z, x, y, date) => { const E = 20037508.342789244, s = 2 * E / 2 ** z; return url.replace('{z}', z).replace('{x}', x).replace('{-y}', 2 ** z - 1 - y).replace('{y}', y).replace('{date}', date).replace('{bbox}', [x * s - E, E - (y + 1) * s, (x + 1) * s - E, E - y * s].map(v => v.toFixed(3)).join()); };
export const isDesktop = () => location.protocol === 'app:';

export function createTiles({ sources, gl, date }) {
  const worker = new Worker(new URL('./tile-worker.js', import.meta.url), { type: 'module' }), all = new Map(), flying = new Map(), fresh = [];
  const count = { asked: 0, loaded: 0, bytes: 0, failed: 0 }; let wanted = [], id = 0, now = 0, pictures = 0, budget = 300, failing = 0, resting = 0; const servers = new Map(), server = name => { let s = servers.get(name); if (!s) servers.set(name, s = { tokens: 40, time: 0, until: 0, wait: 10000 }); return s; };
  const address = (s, name, z, x, y) => { const day = s.daysAgo ? date(s) : ''; return isDesktop() ? `/tiles/${name}/${z}/${x}/${y}${day && '?date=' + day}` : direct(s.url, z, x, y, day); };

  worker.onmessage = ({ data }) => {
    const t = flying.get(data.id); if (!t) return; flying.delete(data.id); t.job = 0; count.bytes += data.bytes || 0;
    if (data.stopped) { t.state = 'empty'; return; }
    if (data.missing) { t.state = 'missing'; failing = 0; return; }
    if (data.error) { t.state = 'failed'; t.tries++; t.again = performance.now() + Math.min(60000, 1500 * 2 ** t.tries); count.failed++; failing++; return; }
    if (data.refused) { const s = server(t.name); if (s.until < performance.now()) { s.until = performance.now() + s.wait; s.wait = Math.min(240000, s.wait * 2); log(`The server of "${sources[t.name].name}" asked for a pause (${data.refused}). Trying again in ${Math.round((s.until - performance.now()) / 1000)} seconds.`, 'warning', 'Earth'); } t.state = 'empty'; return; }
    count.loaded++; failing = 0; if (servers.has(t.name)) server(t.name).wait = 10000; if (data.heights) { t.heights = data.heights; t.state = 'ready'; } else { t.bitmap = data.bitmap; t.state = 'fetched'; fresh.push(t); }
  };
  worker.onerror = e => { throw new Error('The map loader stopped: ' + e.message); };

  // A tile, without asking for it
  const get = (name, z, x, y) => { const key = `${name}/${z}/${x}/${y}`; let t = all.get(key); if (!t) all.set(key, t = { key, name, z, x, y, kind: sources[name].url.includes('terrarium') ? 'height' : 'picture', state: 'empty', tries: 0, again: 0, since: 0, used: 0, need: 0, score: 0, job: 0, texture: null, heights: null }); t.used = now; return t; };
  const T = {
    get, count, peek: (name, z, x, y) => all.get(`${name}/${z}/${x}/${y}`), date, get failing() { return failing > 3; }, get refused() { return [...servers].find(([, s]) => s.until > now)?.[0]; }, get waiting() { return flying.size + fresh.length + wanted.length; }, set budget(v) { budget = v; }, get pictures() { return pictures; },
    begin(time) { now = time; wanted = []; },
    // Wants this tile soon. A lower score is more urgent.
    want(t, score) { t.used = now; if (t.state === 'failed' && now > t.again) t.state = 'empty'; if (t.need === now) { t.score = Math.min(t.score, score); return; } if (now - t.need > 60) t.since = now; t.need = now; t.score = score; if (t.state === 'empty') wanted.push(t); },
    // Called once per frame after all wishes are known: sends requests, hands a few finished pictures to the graphics chip and forgets old ones.
    end(uploads) {
      for (const t of flying.values()) if (now - t.need > GIVE_UP && !t.stopping) { t.stopping = true; worker.postMessage({ id: t.job, stop: true }); }
      if (wanted.length && flying.size < MANY && !(failing > 8 && now < resting)) { wanted.sort((a, b) => a.score - b.score); for (const t of wanted) { if (flying.size >= MANY) break; const s = sources[t.name], v = server(t.name), rate = s.perSecond || RATE; v.tokens = Math.min(rate * 1.5, v.tokens + (now - v.time) / 1000 * rate); v.time = now; if (v.until > now || v.tokens < 1 || (now - t.since < LINGER && t.z > 3)) continue; v.tokens--; t.state = 'loading'; t.stopping = false; t.job = ++id; flying.set(id, t); count.asked++; worker.postMessage({ id, url: new URL(address(s, t.name, t.z, t.x, t.y), location.href).href, kind: t.kind, holes: !!s.holes }); } if (failing > 8) resting = now + 4000; }
      fresh.sort((a, b) => b.need - a.need || a.score - b.score);
      for (let i = 0; i < uploads && fresh.length; i++) {
        const t = fresh.shift(), x = new THREE.Texture(t.bitmap); x.colorSpace = THREE.SRGBColorSpace; x.flipY = false; x.anisotropy = 8; x.wrapS = x.wrapT = THREE.ClampToEdgeWrapping; x.needsUpdate = true;
        gl.initTexture(x); t.bitmap.close(); t.bitmap = null; t.texture = x; t.state = 'ready'; pictures++;
      }
      if (pictures > budget || all.size > 6000) T.forget();
    },
    forget() { // the longest unused go first; whatever was used in the last two seconds stays
      const old = [...all.values()].filter(t => now - t.used > 2000 && !t.job && !t.bitmap).sort((a, b) => a.used - b.used);
      for (const t of old) { if (pictures <= budget * .9 && all.size <= 5000) break; if (t.kind === 'picture' && !t.texture && all.size <= 5000) continue; if (t.kind === 'height' && t.z < 4) continue; if (t.texture) { t.texture.dispose(); pictures--; } t.state = 'gone'; t.texture = t.heights = null; all.delete(t.key); }
    },
    memory() { let heights = 0; for (const t of all.values()) if (t.heights) heights += t.heights.byteLength; return { textures: pictures * 256 * 256 * 4 * 4 / 3, count: pictures, heights }; },
    retry() { failing = 0; for (const t of all.values()) if (t.state === 'failed') { t.state = 'empty'; t.tries = 0; } },
  };
  return T;
}
