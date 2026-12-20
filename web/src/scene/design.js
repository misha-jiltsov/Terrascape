// How a front is divided: which style it has, where its bays, windows, doors, pillars, railings and balconies are. facade.js draws what comes out of here.
// The outline, the height and the roof are measured and never change. Windows and doors that street photos show keep their place. Everything this file adds is invented and marked so.
// The style follows, in this order, from photos of the building, photos of buildings close by (areaLook), facts on the map, and what is usual in the region. No street and no city is known here.
import { headRoom } from './fit.js';
import { rng } from './houseShapes.js';
import { seedOf } from './styles.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mid = l => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1]; }, lin = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
const STUCCO = lin('#e8e2d4'), STONES = lin('#c6beb6'), IRON = [.018, .019, .021], SLATE = lin('#3a3d41');
const HOMES = /^(residential|apartments|house|terrace|terraced|semidetached_house|detached|dormitory|bungalow|villa)$/, WORK = /^(office|commercial|retail|bank|hotel|supermarket|hospital|data_center|skyscraper|tower)$/, PUBLIC = /^(government|public|civic|townhall|courthouse|museum|library|theatre|university|college|school|train_station|entertainment)$/;

// ---------- what photos of the area say
// Buildings that no photo shows take the size, spacing and kind of their windows from photographed ones close by, whether or not those are next door. Runs once when a place opens
export function areaLook(houses, near = 260) {
  const at = h => { let x = 0, y = 0; for (const p of h.p) { x += p[0]; y += p[1]; } return [x / h.p.length, y / h.p.length]; }, known = [], done = new Set(); let count = 0;
  for (const h of houses) { if (!h.seen) continue; const id = h.of ?? h.id; if (done.has(id)) continue; done.add(id);
    const W = [], gaps = []; let rails = 0, pillars = 0, doors = 0; for (const s of h.seen) { if (s.vague || !s.parts) continue; const l = s.parts.filter(p => p.k === 'window').sort((a, b) => a.z[0] - b.z[0] || a.u[0] - b.u[0]); for (const p of s.parts) { rails += p.k === 'balcony'; pillars += p.k === 'column'; doors += p.k === 'door'; } l.forEach((p, i) => { W.push([p.u[1] - p.u[0], p.z[1] - p.z[0]]); const q = l.slice(i + 1).filter(q => Math.abs(q.z[0] - p.z[0]) < .5 && q.u[0] > p.u[0] + 1).sort((a, b) => a.u[0] - b.u[0])[0]; if (q) gaps.push((q.u[0] + q.u[1] - p.u[0] - p.u[1]) / 2); }); }
    if (W.length >= 4) known.push({ at: at(h), w: mid(W.map(q => q[0])), h: mid(W.map(q => q[1])), gap: gaps.length > 1 ? mid(gaps) : 0, rails: rails / W.length, pillars, tall: W.filter(q => q[1] > 2 * q[0] && q[1] > 1.8).length / W.length }); }
  if (known.length) for (const h of houses) { if (h.seen || h.photo) continue; const c = at(h), l = known.map(k => [Math.hypot(k.at[0] - c[0], k.at[1] - c[1]), k]).filter(q => q[0] < near * 4).sort((a, b) => a[0] - b[0]).slice(0, 5); if (!l.length) continue; const of = l.map(q => q[1]), g = of.map(k => k.gap).filter(Boolean); h.area = { n: of.length, far: Math.round(l.at(-1)[0]), w: mid(of.map(k => k.w)), h: mid(of.map(k => k.h)), gap: g.length ? mid(g) : 0, rails: mid(of.map(k => k.rails)), tall: mid(of.map(k => k.tall)) }; count++; }
  return count;
}

// ---------- styles. win: how a window is divided (see glaze in fittings.js). rise: share of a storey that the window takes: ground floor, first floor, those between, top floor
// cols: which windows a bay has. head: what is over a window, by the same four floors. door, step: the entrance and how high it lies. unit: one front door for so many metres of a row of houses
const FAMILY = {
  georgian: { name: 'a town house of brick over a pale ground floor, as around 1800', win: 'sash6', w: 1.08, rise: [.6, .7, .58, .44], head: ['', '', '', ''], order: 'brick', base: STUCCO, baseSkin: 'plain', door: 'columns', step: .48, unit: 5.8, area: true, first: 'guard', string: .07, cornice: .28, above: 'voussoir' },
  victorian: { name: 'a brick house in a row, as around 1880', win: 'sash1', w: 1.1, rise: [.64, .6, .56, .5], head: ['stone', 'stone', 'stone', 'stone'], order: 'brick', door: 'pilasters', step: .32, unit: 5.6, cols: 'triple', string: .05, cornice: .22 },
  suburban: { name: 'a house of the years between the wars or later', win: 'casement', w: 1.7, rise: [.48, .46, .46, .44], head: ['', '', '', ''], door: 'hood', step: .16, unit: 6.6, cols: 'triple' },
  dutch: { name: 'a narrow brick house with tall windows', win: 'cross', w: 1.25, rise: [.68, .62, .56, .46], head: ['soldier', 'soldier', 'soldier', 'soldier'], order: 'brick', door: 'transom', step: .3, unit: 5.6, string: 0, cornice: .34, plinth: .5 },
  cottage: { name: 'a plastered house with sash windows', win: 'sash1', w: 1.05, rise: [.56, .52, .5, .46], head: ['band', 'band', 'band', 'band'], door: 'hood', step: .18, unit: 6.2, plinth: .4 },
  villa: { name: 'a plastered house with shutters', win: 'french', w: 1.05, rise: [.64, .6, .56, .46], head: ['', '', '', ''], door: 'frame', step: .3, unit: 7, shutters: true, string: .05 },
  chalet: { name: 'a house with shutters and deep eaves', win: 'casement', w: 1.1, rise: [.52, .5, .5, .44], head: ['', '', '', ''], door: 'hood', step: .18, unit: 9, shutters: true },
  timber: { name: 'a house of boards with a porch', win: 'sash1', w: 1.05, rise: [.58, .54, .5, .46], head: ['cap', 'cap', 'cap', 'cap'], door: 'posts', step: .5, unit: 9, cols: 'pair', corner: true },
  plain: { name: 'a plain house', win: 'casement', w: 1.2, rise: [.52, .5, .5, .46], head: ['', '', '', ''], door: 'hood', step: .16, unit: 7 },
  // larger buildings in streets
  stucco: { name: 'a terrace of pale plaster with pillars at its doors', win: 'sash6', w: 1.15, rise: [.6, .7, .58, .42], head: ['', 'cornice', 'band', ''], door: 'columns', step: .4, bay: 3, first: 'guard', rustic: true, pil: 'ends', string: .1, cornice: .5, unit: 12, area: true },
  mansion: { name: 'a block of flats in brick with bands of stone', win: 'sash1', w: 1.1, rise: [.6, .62, .58, .48], head: ['stone', 'stone', 'stone', 'stone'], order: 'brick', cols: 'mansion', door: 'pilasters', step: .3, bay: 3.2, pil: 'groups', string: .08, cornice: .4, unit: 18, base: STONES, baseSkin: 'stone', first: 'guard', area: true },
  paris: { name: 'a stone block with tall windows behind iron railings', win: 'french', w: 1.15, rise: [.66, .74, .7, .56], head: ['', 'cornice', 'band', ''], door: 'gate', step: .1, bay: 2.9, full: true, rustic: true, pil: 'ends', string: .12, cornice: .5, rows: true, unit: 16 },
  ringstreet: { name: 'a plastered block with gables over its main windows', win: 'casement', w: 1.15, rise: [.6, .66, .58, .46], head: ['', 'pediment', 'cornice', ''], door: 'gate', step: .16, bay: 3, rustic: true, pil: 'ends', string: .12, cornice: .5, unit: 18 },
  palazzo: { name: 'a plastered block with shutters', win: 'french', w: 1.05, rise: [.6, .68, .62, .42], head: ['', 'cornice', 'band', ''], door: 'gate', step: .1, bay: 3.2, string: .08, cornice: .6, shutters: true, unit: 18, first: 'balconies', rustic: true },
  loft: { name: 'a brick block with piers and wide windows', win: 'sash1', w: 1, rise: [.68, .6, .58, .54], head: ['steel', 'stone', 'steel', 'steel'], order: 'brick', cols: 'loft', door: 'recess', step: .1, bay: 4.6, pil: 'all', string: .05, cornice: .42, unit: 30 },
  // built after 1945
  flats: { name: 'a block of flats with balconies', win: 'tilt', w: 1.6, rise: [.5, .5, .5, .5], cols: 'flats', door: 'recess', step: .1, bay: 3.3, base: lin('#6b5a50'), baseSkin: 'brick', balcony: true, unit: 21, slab: true },
  punched: { name: 'a newer block with tall windows in groups', win: 'tilt', w: 1.1, rise: [.66, .72, .72, .72], cols: 'punched', door: 'recess', step: .08, bay: 3, full: true, unit: 24, reveal: true, slab: true, balcony: true },
  grid: { name: 'a frame of posts and floors filled with glass', win: 'fixed', rise: [.8, .66, .66, .66], fill: .84, door: 'recess', step: .05, bay: 4.2, frame: .3, spandrel: true, unit: 44, lobby: true },
  bands: { name: 'rows of windows between bands', win: 'fixed', rise: [.78, .54, .54, .54], fill: .95, door: 'recess', step: .05, bay: 3.6, ribbon: true, unit: 44, lobby: true },
  fins: { name: 'tall posts with windows between them', win: 'fixed', rise: [.8, .72, .72, .72], fill: .76, door: 'recess', step: .05, bay: 2.4, frame: .4, spandrel: true, slim: true, unit: 44, lobby: true },
};

// zone: chance that is the same for buildings close together, so that a street looks like a street. own: chance of this building
// Houses of one row (data/level.js) are one design: they were built together
export function designOf({ h, told, look, kind, floors, fh, area }) {
  const same = h.row?.lead || h, own = rng(seedOf(same) ^ 4409), x = Math.floor(same.p[0][0] / 70), y = Math.floor(same.p[0][1] / 70), zone = rng(Math.imul(x, 7919) ^ Math.imul(y, 104729) ^ 31), z = zone(), use = h.use || '', year = h.year || 0, house = kind === 'house', homes = !use || HOMES.test(use); let k;
  if (house) k = year >= 1925 && !/america/.test(look) ? look === 'brick' ? 'dutch' : 'suburban' : { england: floors >= 3 && z < .5 ? 'georgian' : 'victorian', brick: 'dutch', render: 'cottage', french: 'villa', south: 'villa', alpine: 'chalet', central: 'chalet', america: told.order === 'brick' ? 'victorian' : 'timber', nordic: 'timber' }[look] || 'plain';
  else if (told.order === 'modern') k = homes && !(told.form === 'bands') ? floors < 3 ? 'punched' : z < .5 ? 'flats' : 'punched' : fh < 2.9 ? 'punched' : ['grid', 'bands', 'fins'][(z * .6 + own() * .4) * 3 | 0];
  else if (told.order === 'brick') k = look === 'england' ? (WORK.test(use) && z < .5 ? 'loft' : 'mansion') : look === 'america' ? 'loft' : look === 'brick' ? 'dutch' : 'mansion';
  else k = { england: 'stucco', render: 'stucco', french: 'paris', south: 'palazzo', central: 'ringstreet', alpine: 'ringstreet', brick: 'dutch', america: 'ringstreet' }[look] || 'ringstreet';
  const D = { key: k, ...FAMILY[k], own, z }; if (house && told.order !== 'brick' && D.order === 'brick') { D.base = null; if (k === 'georgian') D.rustic = false; } if (told.order !== 'brick' && /stone|soldier|voussoir/.test(D.head?.[0] + (D.above || ''))) { D.above = ''; D.head = D.head.map(q => q === 'soldier' ? '' : q); }
  if (!house && !D.bay) D.bay = Math.max(2.7, D.w + 1.4); // a style of houses on a larger building
  if (D.base && floors < 2) D.base = null; if (h.low) { D.base = null; D.rustic = false; }
  const a = h.area; if (a) { D.photos = a.n; if (!D.fill) { D.w = clamp(a.w, .75, house ? 1.8 : 2); if (a.gap) D.bay = clamp(a.gap, Math.max(1.7, D.w + .6), 5); const s = clamp(a.h / Math.max(2.6, fh), .4, .76) / D.rise[2]; D.rise = D.rise.map(r => clamp(r * clamp(s, .8, 1.25), .38, .78)); if (a.tall > .4) { D.full = true; if (/sash|casement/.test(D.win)) D.win = 'french'; } if (a.rails > .12 && D.first !== 'balconies') D.balcony = true; } }
  const trade = /^(retail|commercial|supermarket|shop)$/.test(use) || h.shops?.length > 0; D.busy = trade; if (trade && !(a?.rails > .12)) { D.balcony = false; D.loggia = /flats|punched/.test(k); if (D.first === 'balconies') D.first = 'guard'; } // no balconies over a shopping street, unless photos close by show them: recesses in the wall instead
  if (/^(school|college|university|kindergarten|hospital|clinic|office|library|townhall|civic|government|public|fire_station|police|train_station|transportation|museum)$/.test(use)) { D.civic = true; D.balcony = D.full = false; if (/balconies|guard/.test(D.first)) D.first = ''; D.w = Math.max(D.w, 1.3); } // nobody has a balcony at school, nor a window down to the floor with a railing. Photos of the homes beside it say nothing about that; photos of the building itself are drawn as they are
  // a grand front (0.9.41): a listed building of the two highest grades, or three columns or more in its own photos. It gets a portico where there is room for one, and tall half columns on its street walls and on the long walls of its courts
  const pillars = h.seen ? h.seen.reduce((s, f) => s + (f.vague ? 0 : (f.parts || []).filter(p => p.k === 'column').length), 0) : 0, grand = !house && !h.low && area > 220 && floors >= 2 && /classical|plaster/.test(told.order) && (/^(I|II\*|A|1)$/.test(h.listed || '') || pillars > 2); D.grand = grand ? pillars > 2 ? 'photo' : 'listed' : '';
  if (!house && !h.low && area > 220 && floors >= 2 && floors <= 6 && /classical|plaster/.test(told.order) && (PUBLIC.test(use) || grand)) { D.portico = true; D.area = false; } if (grand && (D.pil || told.order === 'classical')) D.pil = 'giant';
  if (h.homes?.n) D.homes = h.homes; // the path through its front garden leads to the door
  D.accent = [lin('#8a8f90'), lin('#5b6468'), lin('#a58a6c'), lin('#b9b4a8'), lin('#6e5a4c')][own() * 5 | 0]; D.iron = IRON; D.slate = SLATE; D.dark = /grid|bands|fins/.test(k) || /flats|punched/.test(k) && own() < .55; return D;
}

// ---------- where things are along one wall
// Answers { cols: [{ u, w, role, n }], edges: [where bays meet], doors: [indexes] }. role: win, pair, triple, door, balcony, stair, small
export function divide(D, L, { house, main, street, entry, round, rear, back }) {
  const cols = [], edges = [0], add = (from, to, role, w) => { cols.push({ u: (from + to) / 2, w: Math.min(w, to - from - .3), b: to - from, role }); edges.push(to); }, w = D.fill ? 0 : D.w;
  if (round) { add(0, L, entry ? 'door' : 'win', D.fill ? L * D.fill : w); return { cols, edges }; }
  // The back of a building is plainer than its front but as regular: the same floors, one window over the other, and a narrow column for the stairs, half a storey off. back: is there a door to the yard?
  // A side wall has a few windows in one column, or none
  if (!street && !main && rear !== undefined) {
    if (!rear && house) { if (L > 4.4) { const n = L > 11 ? 2 : 1; for (let i = 0; i < n; i++) add(L * i / n, L * (i + 1) / n, 'win', Math.min(w, 1)); } return { cols, edges }; }
    const each = house ? 5.4 : Math.max(9, D.bay * 3.4), units = Math.max(1, Math.round(L / each)), s = L / units, plain = Math.min(D.fill ? 1.5 : w, 1.5);
    for (let i = 0; i < units; i++) { const o = i * s, narrow = s > 3.4 ? Math.min(2, s * .36) : 0, n = Math.max(1, Math.round((s - narrow) / (house ? 3.2 : D.bay))), b = (s - narrow) / n, left = i % 2 === 1, put = () => { for (let j = 0; j < n; j++) { const a = o + (left ? narrow : 0) + j * b; add(a, a + b, 'win', Math.min(plain, b * .62)); } }, stairs = () => { if (!narrow) return; const a = o + (left ? 0 : s - narrow); add(a, a + narrow, 'landing', .8); if (back) cols.at(-1).back = true; }; if (left) { stairs(); put(); } else { put(); stairs(); } } // in pairs, as terraces are: the stairs of two houses side by side
    return { cols, edges };
  }
  if (!house) { // a larger building: bays of equal width, a door for each stretch, and a middle or two ends that differ
    const n = Math.max(1, Math.round(L / D.bay)), b = L / n, far = Math.max(1, Math.round(L / D.unit)), doors = new Set(); if (entry) for (let i = 0; i < far; i++) doors.add(clamp(Math.floor((i + .5) * n / far), 0, n - 1)); if (D.portico && entry) { doors.clear(); doors.add(n >> 1); }
    for (let i = 0; i < n; i++) { const m = Math.min(i, n - 1 - i), door = doors.has(i), wide = D.fill ? b * D.fill : w; let role = 'win', ww = wide, accent = false;
      if (D.cols === 'flats') { const p = (i + (n % 3 === 0 ? 0 : 1)) % 3; role = door && n > 2 ? 'stair' : p === 1 && n > 2 && b > 2.4 && !D.civic ? 'balcony' : p === 0 || n < 3 ? 'win' : 'small'; ww = role === 'balcony' ? Math.min(2.5, b * .8) : role === 'small' ? .8 : role === 'stair' ? 1.2 : wide; }
      else if (D.cols === 'punched') { role = door && n > 2 ? 'stair' : i % 3 === 1 && n > 4 && !D.civic ? 'balcony' : i % 2 && b > 2.6 ? 'pair' : 'win'; ww = role === 'pair' ? 1.9 : role === 'balcony' ? Math.min(2.2, b * .76) : role === 'stair' ? 1.1 : wide; }
      else if (D.cols === 'mansion') { role = m % 2 ? 'win' : b > 2.7 ? 'triple' : 'win'; ww = role === 'triple' ? Math.min(2.1, b * .68) : wide; }
      else if (D.cols === 'loft') { role = b > 3.6 ? 'triple' : 'pair'; ww = Math.min(3.4, b * .7); }
      else if (n > 6 && b > 2.5) { accent = m === 0 || Math.abs(i - (n - 1) / 2) < 1 || n > 16 && m % 6 === 0; if (accent) { role = b > 2.9 ? 'triple' : 'pair'; ww = Math.min(2.2, b * .68); } } // the ends and the middle of a long front differ from the rest
      add(i * b, (i + 1) * b, role, ww); cols.at(-1).accent = accent; if (door) cols.at(-1).door = true; } return { cols, edges };
  }
  if (!main) { const n = Math.max(1, Math.round(L / (street ? 2.9 : 3.8))), b = L / n; for (let i = 0; i < n; i++) add(i * b, (i + 1) * b, street || i % 2 === 0 ? 'win' : 'small', street ? w : i % 2 ? .7 : w * .9); return { cols, edges }; }
  // houses: one or several front doors. The door stands at the side of a narrow house and in the middle of a wide one, and in a row the houses mirror each other
  const units = entry && D.homes ? D.homes.n : L > D.unit * 1.6 ? Math.round(L / D.unit) : 1, s = L / units, chance = D.own() < .5, flip = entry && D.homes ? D.homes.flip : chance; D.units = units;
  for (let i = 0; i < units; i++) { const o = i * s, side = (i % 2 === 1) !== flip, wide = D.cols === 'triple' ? 'triple' : D.cols === 'pair' ? 'pair' : 'win', big = r => wide === 'win' ? w : Math.min(r * .68, wide === 'triple' ? 2.3 : 2);
    if (s < 3) { if (entry) { add(o, o + s, 'door', Math.min(1, s - .5)); } else add(o, o + s, 'win', w); cols.at(-1).party = i; continue; }
    if (s >= 8.4) { const n = Math.max(3, Math.round(s / 3) | 1), b = s / n; for (let j = 0; j < n; j++) add(o + j * b, o + (j + 1) * b, j === n >> 1 && entry ? 'door' : b > 2.8 && j !== n >> 1 ? wide : 'win', j === n >> 1 ? w : big(b)); }
    else { const d = clamp(s * .34, 1.45, 2), r = s - d, n = r > 4.4 ? 2 : 1, put = () => { for (let j = 0; j < n; j++) { const a = o + (side ? 0 : d) + j * r / n; add(a, a + r / n, n === 1 && r > 2.5 ? wide : 'win', n === 1 ? big(r) : w); } }, door = () => add(o + (side ? r : 0), o + (side ? r : 0) + d, entry ? 'door' : 'win', Math.min(w, d - .4)); if (side) { put(); door(); } else { door(); put(); } }
  }
  return { cols, edges };
}

// The window or door of one bay on one floor, or null for plain wall. k: floor, v and t: where the storey starts and how high it is
export function opening(D, c, k, { v, t, floors, loc, house, top, street, main, room }) {
  const part = k === 0 ? 0 : k === floors - 1 && floors > 2 ? 3 : k === 1 ? 1 : 2, up = k > 0; let w = c.w, role = c.role, rise = D.rise[part], o = { u0: 0, u1: 0, v0: 0, v1: 0, k: 'window', floor: k, win: D.win, head: street ? D.head?.[part] || '' : '', part };
  if (role === 'door') { w = Math.min(D.w || 1, 1.1, c.b - .5); role = 'win'; } // over the front door stands an ordinary, narrow window
  if (c.accent && street && up && part !== 3 && !o.n) o.head = part === 1 && /cornice|pediment/.test(D.head?.[1] || '') ? 'pediment' : k % 2 ? 'cornice' : 'band';
  if (role === 'small') { rise = Math.min(rise, .34); o.win = 'single'; o.head = o.head && 'band'; }
  if (role === 'triple') o.parts = [.26, .48, .26]; if (role === 'pair') o.parts = [.5, .5]; if (part === 3 && house && w > 1.5) { w = Math.min(w, 1.5); if (o.parts?.length === 3) o.parts = [.5, .5]; }
  if (role === 'landing') { o.win = D.win === 'sash' || D.win === 'casement' ? D.win : 'single'; rise = Math.min(.46, rise); if (!up) { if (t < 2.5) return null; role = 'small'; } }
  if (role === 'stair' && up) { o.win = 'stair'; rise = .62; } // the stairs of a block of flats: narrow windows half a storey lower, over the door
  const full = !D.civic && (up && !house && part !== 3 && (D.full || role === 'balcony') || up && D.first === 'guard' && part === 1 && main && (role === 'win' || c.accent) && street || c.accent && D.rustic && part === 2 && k % 2 === 1);
  let e = Math.min(full ? 2.65 : house ? 1.95 : D.fill ? 2.7 : 2.3, t * rise), at = full ? v + .12 : D.fill ? v + (k ? Math.min(.85, (t - e) * .72) : .25) : v + Math.min(house ? .95 : 1, (t - e) * .56); if (role === 'small') at = v + t * .84 - e; if (role === 'stair' && up) at = v - t * .18; if (role === 'landing') at = v - e * .42; if (full && role === 'balcony') e = Math.min(2.3, t - .55); if (e > t - .4 && role !== 'stair' && role !== 'landing') e = t - .4;
  if (at < loc + (D.fill && !k ? .12 : .35) && !(D.fill && !k)) at = loc + .4; if (D.fill && !k) at = Math.max(at, loc + .2); if (at + e > top - (D.fill ? .3 : .22)) e = top - .22 - at; if (!k) e = Math.min(e, v + t - .32 - at); if (e < .5 || w < .35) return null;
  if (full) { if (role === 'balcony') o.guard = D.loggia ? 'loggia' : D.balcony ? 'balcony' : 'rail'; else o.guard = D.first === 'balconies' && part === 1 ? 'balcony' : 'rail'; if (o.guard === 'loggia') o.deep = 1.1; o.win = role === 'balcony' ? 'slide' : D.win; }
  // the window keeps to the room between the bands and ledges of its floor, with its sill below it and, if there is room, what its style puts over it
  if (room) { const [lo, hi] = room(at + e / 2), sill = full || D.dark ? .07 : .14; at = Math.max(at, lo + sill); let end = Math.min(at + e, hi - .03); const up = headRoom(o.head || D.above || (street && !house ? 'band' : ''), w)[0]; if (up && end > hi - up - .02 && hi - up - .02 - at > Math.max(.9, e * .78)) end = hi - up - .02; e = end - at; if (e < .5) return null; }
  return Object.assign(o, { u0: c.u - w / 2, u1: c.u + w / 2, v0: at, v1: at + e });
}
