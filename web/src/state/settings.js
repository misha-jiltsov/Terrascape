// Turns the saved settings into what is drawn. Every control and menu goes through here, so they can never disagree.
import { U } from '../render/materials.js';
import { setLook } from '../render/realistic.js';

export const LAYERS = { terrain: 'Ground', streets: 'Streets and courts', furniture: 'Street furniture', grass: 'Grass', buildings: 'Buildings', trees: 'Trees', cars: 'Cars', city: 'Far city', skyline: 'Skyline' };
export const OVERLAYS = { off: 'As built', shape: 'Where shapes come from', colour: 'Where colours come from', seen: 'What it recognised' };
export const NAMES = { detail: ['Plain shapes', 'Windows and doors', 'Full trimmings'], trees: ['Sparse', 'Medium', 'Full'] };
export const clock = v => { const q = Math.round(v * 60); return `${String(Math.floor(q / 60)).padStart(2, '0')}:${String(q % 60).padStart(2, '0')}`; };
const MONTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], NAMES12 = 'January February March April May June July August September October November December'.split(' ');
export const dateName = d => { let m = 0; while (d > MONTHS[m]) d -= MONTHS[m++]; return `${d} ${NAMES12[m]}`; };
export const hazeName = v => v < 15 ? 'Clear' : v < 55 ? 'Light' : 'Foggy';

// The light to start with
export const startLight = (store, query) => { const number = (k, lo, hi) => { const v = parseFloat(query.get(k)); return v >= lo && v <= hi ? v : store.get(k); }; return { day: Math.round(number('day', 1, 365)), hour: number('hour', 0, 24), haze: number('haze', 0, 100) }; };
// query: values from the address bar, used for this visit only
export function createSettings({ store, stage, viewer, secondary, buildings, trees, sky, query }) {
  const live = {}, listeners = new Set(), done = () => { viewer.refresh(); secondary.refresh(); for (const f of listeners) f(live); };
  const put = {
    detail: v => buildings.setDetail(v), trees: v => trees.setLeaves(v), hour: hour => sky.put({ hour }), day: day => sky.put({ day }), haze: haze => sky.put({ haze }), autumn: v => { U.season.value = v ? 1 : 0; },
    overlay: v => { U.prv.value = { shape: 1, colour: 2 }[v] || 0; U.seg.value = v === 'seen' ? 1 : 0; buildings.litMaterial.visible = v === 'off'; },
    real: v => setLook(v), // the realistic look, render/realistic.js
    layers: v => { for (const k in LAYERS) stage.layers[k].visible = v[k] !== false; },
  };
  const S = {
    live, onChange(f) { listeners.add(f); f(live); },
    set(k, v, save = true) { if (live[k] === v && k !== 'layers') return; live[k] = v; put[k](v); if (save) { if (k === 'detail' || k === 'trees') { store.data.byHand[k] = v; store.touch(); } else store.set(k, v); } done(); },
    showLayer(k, on) { S.set('layers', { ...live.layers, [k]: on }); }, isShown: k => live.layers[k] !== false,
    preset(q) { for (const k of ['detail', 'trees']) S.set(k, +(query.get(k) ?? store.data.byHand[k] ?? q[k]), false); },
  };
  const light = startLight(store, query); S.set('layers', store.get('layers'), false); for (const k in light) S.set(k, light[k], false); S.set('autumn', store.get('autumn'), false); S.set('overlay', store.get('overlay'), false); S.set('real', store.get('real'), false);
  return S;
}
