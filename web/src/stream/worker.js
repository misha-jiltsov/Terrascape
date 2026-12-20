// Background worker: reads, unpacks and shapes pieces of a place, so that the page only has to hand them to the graphics chip.
// Two kinds run from this file. 'land' workers know the heights; the 'things' worker also knows the houses, roads and land cover of a wide place.
import { encodeAll } from './bc1.js';
import { pack } from './pack.js';
import { shape, sunlight } from './tile.js';
import { hardSpots, plantCell, trunksOf } from './plant.js';
import { createStreetShaper } from './street.js';
import { fetchOk, loadHeights, loadLandPlace, unpack } from '../data/land.js';
import { readStreets } from '../data/streets.js';
import { roomBefore } from '../data/forecourt.js';
import { buildHouses } from '../scene/houseShapes.js';
import { buildShells } from '../scene/plainHouses.js';

const lands = {}; let place = null, look = null, canvas = null, paved = null;
const pixels = (picture, flip) => { const { width: w, height: h } = picture; canvas ||= new OffscreenCanvas(w, h); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } const g = canvas.getContext('2d', { willReadFrequently: true }); g.setTransform(1, 0, 0, flip ? -1 : 1, 0, flip ? h : 0); g.drawImage(picture, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); return g.getImageData(0, 0, w, h); };
const picture = (bitmap, small, flip, hand) => { const p = pixels(bitmap, flip); bitmap.close(); if (!small) { hand.push(p.data.buffer); return { width: p.width, height: p.height, data: p.data }; } const mips = encodeAll(p.data, p.width, p.height); for (const m of mips) hand.push(m.data.buffer); return { width: p.width, height: p.height, mips }; };

const WORK = {
  async land({ lands: list }) { await Promise.all(list.map(async l => { lands[l.path] = await loadHeights(l.path, l.sea, l.bed); })); },
  async place({ bed, id, about, lands: list, paved: laid, hard = [], sides = [], shops = [] }) { place = await loadLandPlace(id, about, true); if (bed) { const { land } = place, lift = land.base - land.sea; bed.at.forEach((o, i) => { land.G[o] = bed.even[i] * land.unit + lift; }); } /* houses and trees stand on the same levelled ground as the streets */ place.hard = hardSpots(hard); if (laid) { place.paved = readStreets(laid); place.roadAt.room = roomBefore(place.paved); } for (const [i, s] of sides) place.D.houses[i].homes = s; /* the garden path leads to the door */ for (const [i, s, w] of shops) Object.assign(place.D.houses[i], { shops: s, walls: w }); /* the streets as they are drawn, so that trees stand beside them */ if (place.about.hole) place.land.hole = place.about.hole; look = list; },
  // One tile: its shape, the drawing of water, roads and paths, and its picture from above. small: make the picture small for the graphics chip
  async tile({ path, l, x, y, has, small }, hand) {
    const u = `${path}tiles/${l}-${x}-${y}`, t = performance.now(), [ink, bitmap] = await Promise.all([has & 1 ? unpack(u + '.bin') : null, has & 2 ? fetchOk(u + '.jpg').then(r => r.blob()).then(b => createImageBitmap(b, { premultiplyAlpha: 'none' })) : null]), read = performance.now() - t, s = shape(lands[path], l, x, y); hand.push(s.P.buffer, s.Q.buffer); if (ink) hand.push(ink.buffer);
    return { ...s, ink, pic: bitmap && picture(bitmap, small, false, hand), read };
  },
  async sun({ path, around, dir }, hand) { const b = sunlight(lands[path], around && lands[around], dir); hand.push(b.buffer); return b; },
  async picture({ bitmap, small }, hand) { return picture(bitmap, small, true, hand); },
  async shells({ cells, sharp }, hand) { const { geo, ranges } = buildShells(cells.map(c => Array.from(c, i => place.D.houses[i])), look, sharp); return { geo: pack(geo, hand), ranges }; },
  async houses({ list }, hand) { const G = buildHouses({ houses: Array.from(list, i => place.D.houses[i]), around: place.D.houses }, place.ground, place.roadAt, place.roadType, place.about), out = {}; for (const k of ['wall', 'roof', 'plain', 'face', 'glass', 'trim', 'lit']) if (G[k].attributes.position.count) out[k] = pack(G[k], hand); const give = p => { for (const k in p) hand.push(p[k].m.buffer, p[k].c.buffer, p[k].v.buffer); return p; }; for (const k in G.pieces) give(G.pieces[k]); return { told: Array.from(list, i => { const { drawn, seenWall, wallAs, signs } = place.D.houses[i]; return { drawn, seenWall, wallAs, signs }; }), parts: out, pieces: G.pieces, blocks: G.blocks.map(b => ({ geo: b.geo.attributes.position.count ? pack(b.geo, hand) : null, pieces: give(b.pieces), stain: give(b.stain) })) }; },
  async streets({ given }) { paved = createStreetShaper(given); },
  async street({ tx, ty }, hand) { return paved(tx, ty, hand); },
  async trunks() { return trunksOf(place); },
  async plant({ cx, cy }, hand) { const r = plantCell(place, cx, cy); if (r) hand.push(r.spot.buffer, r.look.buffer, r.near.buffer); return r; },
};
onmessage = async ({ data: m }) => { const hand = [], t = performance.now(); try { const r = await WORK[m.do](m, hand); postMessage({ id: m.ticket, r, took: performance.now() - t }, hand); } catch (e) { postMessage({ id: m.ticket, error: e.message }); } };
