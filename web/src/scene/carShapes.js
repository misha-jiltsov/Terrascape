// The car models: ten types, made in Blender by tools/cars/make_cars.py and kept in web/cars/models.bin. Each has a painted skin and its fittings (glass, lamps, wheels, trim), near by and far away.
import * as THREE from '../../three.module.js';

export const CAR_NAMES = { city: 'Small car', hatch: 'Hatchback', saloon: 'Saloon', estate: 'Estate car', suv: 'SUV', mpv: 'People carrier', smallvan: 'Small van', van: 'Van', bigvan: 'Large van', pickup: 'Pickup' };
// For cars that no scan shows (predicted under trees), and places without a scan: a type that fits the given size
export const carStyle = c => c.style || (c.h >= 1.92 && c.l > 4.5 ? 'van' : c.h >= 1.66 ? (c.l < 4.6 ? 'suv' : 'mpv') : c.l < 4.0 ? 'city' : c.l < 4.5 ? 'hatch' : c.l < 4.72 ? 'estate' : 'saloon');

// → { type: { l, h, near: { skin, parts }, far: { skin, parts } } }. The attribute "gloss" of the fittings says how much they shine
export async function loadCarShapes(path = 'cars/models.bin') {
  const r = await fetch(path); if (!r.ok) throw new Error(`The car models could not be loaded (${r.status})`); const b = await r.arrayBuffer(), size = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, size))), start = 4 + size, out = {};
  const shape = ({ at, v, i }, parts) => {
    let o = start + at; const P = new Int16Array(b.slice(o, o + v * 6)), p = new Float32Array(v * 3); for (let k = 0; k < p.length; k++) p[k] = P[k] / 8192; o += v * 6; const n = new Int8Array(b.slice(o, o + v * 3)); o += v * 3; const kind = new Uint8Array(b, o, v); o += v; o += -(o - start) & 3;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b.slice(o, o + i * 2)), 1));
    if (parts) { const c = new Float32Array(v * 3), s = new Float32Array(v); for (let k = 0; k < v; k++) { const L = head.looks[kind[k]]; c[k * 3] = L[0]; c[k * 3 + 1] = L[1]; c[k * 3 + 2] = L[2]; s[k] = L[3]; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('gloss', new THREE.BufferAttribute(s, 1)); }
    return g;
  };
  for (const m of head.models) (out[m.type] ||= { l: m.l, h: m.h })[m.level ? 'far' : 'near'] = { skin: shape(m.skin, false), parts: shape(m.parts, true) }; return out;
}
