// Counts the mapped buildings around a spot, only when asked. There is no file that says where OpenStreetMap has buildings, so this looks at
// the one map tile (about 2 km wide) that holds the spot. Tiles come from OpenFreeMap, which needs no key and welcomes use by apps.
import { tileLat, toTile, DEG } from '../earth/geo.js';
const DIRECT = 'https://tiles.openfreemap.org/planet';

// A map tile is in Mapbox's vector tile format, which is a list of numbered fields (protocol buffers). Only the building layer is read.
function* fields(b, at, end) {
  const int = () => { let v = 0, k = 1, c; do { c = b[at++]; v += (c & 127) * k; k *= 128; } while (c > 127); return v; };
  while (at < end) { const t = int(), kind = t & 7, n = Math.floor(t / 8); if (kind === 0) yield [n, int()]; else if (kind === 2) { const l = int(); yield [n, at, at + l]; at += l; } else if (kind === 5) at += 4; else if (kind === 1) at += 8; else throw new Error('The map tile could not be read.'); }
}
export function countBuildings(bytes) {
  for (const [n, from, to] of fields(bytes, 0, bytes.length)) {
    if (n !== 3) continue; let name = '', count = 0, size = 4096; const items = [];
    for (const [k, a, z] of fields(bytes, from, to)) if (k === 1) name = new TextDecoder().decode(bytes.subarray(a, z)); else if (k === 2) items.push([a, z]); else if (k === 5) size = a;
    if (name !== 'building') continue;
    for (const [a, z] of items) for (const [k, f, t] of fields(bytes, a, z)) if (k === 4) count += outlines([...packed(bytes, f, t)], size); return count;
  }
  return 0;
}
function* packed(b, at, end) { while (at < end) { let v = 0, k = 1, c; do { c = b[at++]; v += (c & 127) * k; k *= 128; } while (c > 127); yield v; } }
// Outer rings whose middle lies inside the tile; the others belong to the neighbour. Holes turn the other way round.
function outlines(g, size) {
  const un = v => v % 2 ? -(v + 1) / 2 : v / 2; let i = 0, x = 0, y = 0, n = 0, ring = [];
  while (i < g.length) { const c = g[i] & 7, r = g[i++] >> 3; if (c === 7) { let s = 0; for (let k = 0; k < ring.length; k++) { const [a, b] = ring[k], [p, q] = ring[(k + 1) % ring.length]; s += a * q - p * b; } const mx = ring.reduce((t, p) => t + p[0], 0) / ring.length, my = ring.reduce((t, p) => t + p[1], 0) / ring.length; if (s > 0 && mx >= 0 && my >= 0 && mx < size && my < size) n++; } else for (let k = 0; k < r; k++) { x += un(g[i++]); y += un(g[i++]); if (c === 1) ring = []; ring.push([x, y]); } }
  return n;
}
let address = null;
export async function buildingsAt(latDeg, lonDeg) {
  const z = 14, [x, y] = toTile(latDeg * DEG, lonDeg * DEG, z).map(Math.floor), width = 40075017 * Math.cos(latDeg * DEG) / 2 ** z; let url = `/buildings/${z}/${x}/${y}`;
  if (location.protocol !== 'app:') { address ||= fetch(DIRECT).then(r => { if (!r.ok) throw new Error(`The map service answered ${r.status}.`); return r.json(); }).then(j => j.tiles[0]).catch(e => { address = null; throw e; }); url = (await address).replace('{z}', z).replace('{x}', x).replace('{y}', y); }
  const r = await fetch(url, { credentials: 'omit' }); if (r.status === 404 || r.status === 204) return { count: 0, width }; if (!r.ok) throw new Error((await r.text()).slice(0, 120) || `The map service answered ${r.status}.`); return { count: countBuildings(new Uint8Array(await r.arrayBuffer())), width, north: tileLat(y, z) / DEG, day: r.headers.get('x-made') };
}
