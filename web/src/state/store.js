// Everything that is remembered between visits: settings, layout, camera and bookmarks. One object, saved shortly after each change.
import { MANUAL } from '../perf/quality.js';

const KEY = 'terrascape-state', OLD = 'terrascape-settings';

const DEFAULTS = { version: 1, quality: 'auto', byHand: {}, manual: {}, memory: 0, hour: 16.2, day: 106, haze: 10, autumn: false, overlay: 'off', real: { look: 'off' }, split: 0, layers: {}, camera: null, bookmarks: [], place: 'alamo', secondCamera: 'follow', heightMode: 'surface', workspace: 'inspect', layouts: {}, welcomed: false, walking: { mouse: 1, invert: false, fov: 70, bob: true },
  earth: { view: null, layer: 'auto', terrain: true, lift: 1, names: true, borders: true } };

// Only known names with the right kind of value are taken over, so a damaged or foreign file cannot break the app.
const num = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi, plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
export const isView = v => plain(v) && ['x', 'y', 'yaw', 'pitch', 'fov'].every(k => Number.isFinite(v[k])) && (Number.isFinite(v.z) || Number.isFinite(v.up));
const isEarthView = v => plain(v) && num(v.lat, -90, 90) && num(v.lon, -180, 180) && num(v.range, 20, 1e8) && Number.isFinite(v.heading) && num(v.tilt, 0, 90);
const CHECK = {
  place: v => typeof v === 'string' && /^[a-z0-9-]{1,50}$/.test(v),
  earth: v => plain(v) && (v.view === null || isEarthView(v.view)) && typeof v.layer === 'string' && num(v.lift, 0, 10) && ['terrain', 'names', 'borders'].every(k => typeof v[k] === 'boolean'),
  quality: v => ['auto', 'low', 'medium', 'high', 'ultra', 'max'].includes(v), manual: v => plain(v) && Object.entries(v).every(([k, q]) => MANUAL[k]?.values.includes(q)), memory: v => v === 0 || num(v, 256, 65536), byHand: v => plain(v) && Object.values(v).every(q => [0, 1, 2].includes(q)), hour: v => num(v, 0, 24), day: v => num(v, 1, 365) && Number.isInteger(v), haze: v => num(v, 0, 100), autumn: v => typeof v === 'boolean',
  overlay: v => ['off', 'shape', 'colour', 'seen'].includes(v), real: v => plain(v) && ['off', 'balanced', 'high', 'hyper'].includes(v.look) && ['leaves', 'relief', 'shadows', 'shine', 'textures'].every(k => v[k] === undefined || [0, 1, 2].includes(v[k])), split: v => num(v, 0, 1), layers: v => plain(v) && Object.values(v).every(q => typeof q === 'boolean'), camera: isView, bookmarks: v => Array.isArray(v) && v.length <= 200 && v.every(b => typeof b?.name === 'string' && isView(b.view)),
  secondCamera: v => typeof v === 'string' || isView(v), heightMode: v => ['surface', 'ground', 'above'].includes(v), workspace: v => typeof v === 'string', welcomed: v => typeof v === 'boolean', walking: v => plain(v) && num(v.mouse, .2, 3) && num(v.fov, 40, 110) && typeof v.invert === 'boolean' && typeof v.bob === 'boolean', layouts: plain,
};
export const clean = data => Object.fromEntries(Object.entries(plain(data) ? data : {}).filter(([k, v]) => CHECK[k]?.(v)));

const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

export function createStore() {
  const old = read(KEY) ? null : read(OLD); // settings from before the studio
  const data = { ...structuredClone(DEFAULTS), ...clean(read(KEY) || old), ...(old && 'grass' in old ? { layers: { grass: !!old.grass } } : {}) }, listeners = new Map();
  let timer = 0, off = false;
  const write = () => { clearTimeout(timer); timer = 0; if (off) return; try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage can be blocked; the app still works */ } };
  const later = () => { timer ||= setTimeout(write, 400); };
  addEventListener('pagehide', write); document.addEventListener('visibilitychange', () => { if (document.hidden) write(); });
  return {
    data, get: k => data[k], save: write,
    // apply: false when the caller has already put the change into effect
    set(k, v) { data[k] = v; later(); for (const f of listeners.get(k) || []) f(v); },
    touch: later,
    // Bookmarks belong to a place. Those from before there were several belong to Alamo Square.
    marks: () => data.bookmarks.filter(b => (b.place || 'alamo') === data.place),
    on(k, f, now = false) { if (!listeners.has(k)) listeners.set(k, new Set()); listeners.get(k).add(f); if (now) f(data[k]); },
    reset() { off = true; try { localStorage.removeItem(KEY); localStorage.removeItem(OLD); } catch { /* nothing to clear */ } location.reload(); },
    replace(next) { off = true; try { localStorage.setItem(KEY, JSON.stringify({ ...structuredClone(DEFAULTS), ...clean(next) })); } catch { off = false; throw new Error('This browser does not allow saving.'); } location.reload(); },
  };
}
