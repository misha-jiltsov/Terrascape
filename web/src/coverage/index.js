// Coverage on the globe: which layers are on, the painted tiles for the pieces of ground in view, and what is known about a spot.
import * as THREE from '../../three.module.js';
import { log, startTask } from '../core/log.js';
import { PROVIDERS, byId } from './providers/index.js';

const DEEPEST = 13, AT_ONCE = 3, MOST = 260;
export const LAYERS = ['tiers', ...PROVIDERS.map(p => p.id)];

export function createCoverage({ gl, opts, changed }) {
  let worker = null, id = 0, version = 0, now = 0, wishes = [], painted = 0, worked = 0, slowest = 0; const waiting = new Map(), tiles = new Map(), flats = new Map(), fresh = [], status = {}, tasks = {};
  opts.coverage = (Array.isArray(opts.coverage) ? opts.coverage : []).filter(k => LAYERS.includes(k));
  const files = k => k === 'tiers' ? [...PROVIDERS.map(p => p.id), 'land'] : [k], begin = list => { for (const k of list) if (!status[k] || status[k].state === 'failed') { status[k] = { state: 'loading' }; tasks[k] = startTask(`Coverage: ${k === 'land' ? 'coastlines' : byId[k].name}`); } };
  const flat = c => { const k = c.join(); if (!flats.has(k)) { const t = new THREE.DataTexture(new Uint8Array(c), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; flats.set(k, t); } return flats.get(k); };
  function start() {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); worker.onerror = e => { throw new Error('The coverage loader stopped: ' + e.message); };
    worker.onmessage = ({ data: m }) => {
      if (m.loaded) { const s = status[m.loaded] ||= {}; if (m.error) { status[m.loaded] = { state: 'failed', error: m.error }; tasks[m.loaded]?.fail(m.error); } else { Object.assign(s, m, { state: 'ready' }); tasks[m.loaded]?.done(`${(m.bytes / 1e6).toFixed(2)} MB, ${m.footprints.toLocaleString('en')} outlines, fetched from the provider on ${m.made}`); } changed(); return; }
      const w = waiting.get(m.id); if (!w) return; waiting.delete(m.id); if (w.done) { m.error ? w.fail(new Error(m.error)) : w.done(m); return; }
      const t = w.tile; if (t.version !== version) return; if (m.error) { t.state = 'failed'; return; } painted++; worked += m.took; slowest = Math.max(slowest, m.took); if (m.flat) { t.texture = flat(m.flat); t.state = 'ready'; } else { t.pixels = m.pixels; t.state = 'painted'; fresh.push(t); }
    };
  }
  const ask = m => { if (!worker) start(); begin(m.layers.flatMap(files)); worker.postMessage(m); };
  const free = t => { if (t.own) { t.texture.dispose(); } t.texture = null; };
  const C = {
    get on() { return opts.coverage; }, get active() { return opts.coverage.length > 0; }, status, stats: () => ({ painted, average: painted ? worked / painted : 0, slowest, tiles: tiles.size }),
    state(k) { const s = files(k).map(f => status[f]?.state); return s.includes('failed') ? 'failed' : s.includes('loading') ? 'loading' : s.every(v => v === 'ready') ? 'ready' : 'idle'; },
    // The combined view and the single sources answer different questions, so switching one on switches the other off
    set(k, v) { const rest = opts.coverage.filter(q => q !== k); opts.coverage = !v ? rest : k === 'tiers' ? ['tiers'] : [...rest.filter(q => q !== 'tiers'), k]; version++; for (const t of tiles.values()) free(t); tiles.clear(); fresh.length = 0; changed(); },
    // half: also how much of the square of this half width each footprint covers
    // layers: which sources to look in; everything, with the tier, unless told otherwise
    async at(lat, lon, half = 0, layers = ['tiers']) { return new Promise((done, fail) => { const n = ++id; waiting.set(n, { done, fail }); ask({ id: n, kind: 'spot', lat, lon, half, layers }); }); },

    // ---------- for the globe
    begin(time) { now = time; wishes = []; },
    // The painted tile for a piece of ground, or the best coarser one while it is being painted: { texture, z }
    find(n) {
      if (!opts.coverage.length) return null; const z = Math.min(n.z, DEEPEST), d = n.z - z, key = `${z}/${n.x >> d}/${n.y >> d}`; let t = tiles.get(key); if (!t) tiles.set(key, t = { key, z, x: n.x >> d, y: n.y >> d, version, state: 'empty', texture: null, used: now }); t.used = now; if (t.state === 'ready') return t; if (t.state === 'empty') wishes.push(t);
      for (let q = z - 1; q >= 0; q--) { const p = tiles.get(`${q}/${n.x >> (n.z - q)}/${n.y >> (n.z - q)}`); if (p?.state === 'ready') { p.used = now; return p; } } return null;
    },
    end() {
      wishes.sort((a, b) => a.z - b.z); let busy = 0; for (const w of waiting.values()) if (w.tile) busy++; for (const t of wishes) { if (busy >= AT_ONCE) break; t.state = 'asked'; busy++; waiting.set(++id, { tile: t }); ask({ id, kind: 'tile', layers: opts.coverage, z: t.z, x: t.x, y: t.y }); }
      for (let i = 0; i < 2 && fresh.length; i++) { const t = fresh.shift(), x = new THREE.DataTexture(t.pixels, 256, 256); x.colorSpace = THREE.SRGBColorSpace; x.magFilter = THREE.LinearFilter; x.minFilter = THREE.LinearMipmapLinearFilter; x.generateMipmaps = true; x.anisotropy = 4; x.needsUpdate = true; gl.initTexture(x); x.image.data = null; t.pixels = null; t.texture = x; t.own = true; t.state = 'ready'; }
      if (tiles.size > MOST) for (const t of [...tiles.values()].sort((a, b) => a.used - b.used)) { if (tiles.size <= MOST * .8 || now - t.used < 2000) break; if (t.state === 'ready' || t.state === 'empty') { free(t); tiles.delete(t.key); } }
    },
    memory: () => { let n = 0; for (const t of tiles.values()) if (t.own && t.texture) n++; return n * 256 * 256 * 4 * 4 / 3; },
    retry() { for (const t of tiles.values()) if (t.state === 'failed') t.state = 'empty'; log('Trying the coverage files again', 'info', 'Coverage'); },
  };
  return C;
}
