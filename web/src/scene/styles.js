// What buildings look like where nobody has looked. The map sometimes knows the use, floors, material, colour and roof of a building: those always win.
// Everything else is a usual look for the region, and the app marks it as invented. Where no region fits, houses stay plain.
import { Color } from '../../three.module.js';

const hex = h => { const c = new Color(h); return [c.r, c.g, c.b]; }, list = s => s.split(' ').map(h => hex('#' + h));
const LOOKS = {
  // walls, roofs of pitched houses, frames, shutters (share of houses), wood above the ground floor (share), window width and height, chimneys (share)
  plain: { walls: 'd9d5cb cfcac0 e2dfd8 c4c0b8 d6cdbd', roofs: '6d6258 5a5552 7a6a5c 665f5a', frames: 'f0eee8', shutters: 0, wood: 0, w: 1.1, h: 1.3, chimney: .4 },
  brick: { walls: '8f5a43 9a6a50 7d4f3e a67b5f b08d72 d8d2c4 86594a', roofs: '8a4b35 9b5a3e 4b4a4c 5a4f4a 7c4636', frames: 'f4f2ec', shutters: 0, wood: 0, w: 1.35, h: 1.45, chimney: .8 },
  england: { walls: '85574a 7c4d40 936a54 a8936f 9c8868 8a5a4b ab977a', roofs: '4b4e55 54575d 5b4a44 474a50 6b4a3d', frames: 'f1efe8', shutters: 0, wood: 0, w: 1.1, h: 1.5, chimney: 1 },
  render: { walls: 'ebe8e0 f0ede6 e6dfce dfe3e4 ead9c4 d9dfd6 8f5a43 efe3c8', roofs: '555a60 4c5056 62656a 5a5552', frames: 'f4f2ec', shutters: 0, wood: 0, w: 1.15, h: 1.4, chimney: .8 },
  alpine: { walls: 'ece7da e3dccb d9d0bd efeae0', roofs: '5b4638 6a5446 4f4843 735a48', frames: 'f2eee2', shutters: .75, wood: .6, w: 1, h: 1.2, chimney: .8 },
  central: { walls: 'ebe5d6 dfd6c2 e6dcc0 d3cdc2 ead9c0 cfd3cf', roofs: '8c4a33 7b4434 9a5840 5b4f4a', frames: 'f2efe6', shutters: .25, wood: 0, w: 1.1, h: 1.35, chimney: .7 },
  french: { walls: 'e8dfcc ddd2bb d8ccb5 ece6d8 cfc3ac', roofs: '7a4a3a 8a5a45 565a60 4c5057', frames: 'f0ece0', shutters: .7, wood: 0, w: 1, h: 1.55, chimney: .85 },
  south: { walls: 'ead9b8 e0c49a f0e8d8 d9b48c e6cfae f3efe6 d8a887', roofs: 'a8623f b06c47 9b5a3c b87a54', frames: 'e9e2d2', shutters: .75, wood: 0, w: 1, h: 1.45, chimney: .35 },
  nordic: { walls: '8a3b2c d9b45a e9e6dc 7a8a8c c9c2b0 934434', roofs: '4a4644 5a504a 7a4536 3f4043', frames: 'f5f3ee', shutters: 0, wood: 0, w: 1.05, h: 1.25, chimney: .8 },
  america: { walls: 'dcd8cd cfd3d4 c9beac e6e3da b9b3a6 9a6a55 aab3b5 d8cdb6 8a5c4a', roofs: '5a5652 6b625a 4b4a4b 75695f', frames: 'f3f1ec', shutters: .15, wood: 0, w: 1.05, h: 1.4, chimney: .45 },
  dry: { walls: 'd9c7a4 e2d5ba cdb894 efe8da c8ab85', roofs: 'a8785a b08a68', frames: 'cfc2a8', shutters: 0, wood: 0, w: .9, h: 1.1, chimney: 0 },
};
for (const l of Object.values(LOOKS)) { l.walls = list(l.walls); l.roofs = list(l.roofs); l.frames = hex('#' + l.frames); }
const BRICKS = list('7c4a3e 83524a 74443a 8a5848 6f443b'), TOWERS = list('b9b2a4 a89f90 c9c3b6 8d8880 9c8a76 7f858a'), GLASS = list('5d7482 4b616f 6f8791 42525e 7b8f92'), SHEDS = list('b5b8b8 a3a9ab c6c5bd 8e979b b9b3a3'), STONE = list('b8ad98 a99d88 c4baa6');
export const MATERIAL = { brick: '8f5a43', bricks: '8f5a43', stone: 'b3a890', sandstone: 'c7ac7f', limestone: 'cfc6b0', concrete: 'b4b1aa', plaster: 'e4dfd2', stucco: 'e4dfd2', cement_block: 'a8a69f', wood: '8a6848', timber_framing: 'd9cfb8', metal: 'a9afb1', glass: '4b616f', mirror: '5d7482', adobe: 'c19a6b', granite: 'a7a19b', marble: 'e3e0da', vinyl: 'dedbd2' };
const ROOFED = { roof_tiles: '9a5840', tile: '9a5840', tiles: '9a5840', slate: '4a4e55', thatch: '9c8458', metal: '8c9294', copper: '6f9a86', tar_paper: '3f3f40', asphalt_shingle: '5a5652', asphalt: '48484a', concrete: '9b9892', gravel: 'a39d90', glass: '6f8791', grass: '6c7a45', wood: '7a5c42', eternit: '777a7a' };
const NEUTRAL = hex('#cbc5b8'); // the plain colour of a large building nobody knows anything about
const OFFICE = /^(office|commercial|bank|government|public|hotel|skyscraper|tower|data_center)$/, SHED = /^(industrial|warehouse|factory|hangar|manufacture|garages?|carport|shed|barn|farm_auxiliary|stable|sty|cowshed|greenhouse|storage_tank|silo|supermarket|sports_centre|sports_hall|parking|roof|hut|boathouse)$/, CHURCH = /^(church|cathedral|chapel|basilica|monastery|temple|synagogue)$/;

export function lookOf({ lat, lon, where = '', sea = 0 }) {
  const is = r => r.test(where);
  if (is(/Ireland/) || (is(/United Kingdom|England|Scotland|Wales/) && lon < -2.9)) return 'render'; if (is(/United Kingdom|England|Scotland|Wales/)) return 'england'; if (is(/Netherlands|Belgium|Denmark/)) return 'brick'; if (is(/Switzerland|Austria|Liechtenstein|Slovenia/) || (is(/France|Italy|Germany/) && sea > 600 && lat > 43.5 && lat < 48)) return sea > 450 ? 'alpine' : 'central';
  if (is(/Germany|Luxembourg|Czech|Poland|Slovakia|Hungary/)) return 'central'; if (is(/France|Monaco/)) return lat < 44.6 ? 'south' : 'french'; if (is(/Italy|Spain|Portugal|Greece|Croatia|Malta|Cyprus|Montenegro|Albania/)) return 'south'; if (is(/Norway|Sweden|Finland|Iceland|Estonia|Latvia|Lithuania|Faroe|Greenland/)) return 'nordic'; if (is(/United States|Canada/)) return 'america'; if (Math.abs(lat) > 12 && Math.abs(lat) < 34 && is(/Egypt|Morocco|Algeria|Tunisia|Libya|Saudi|Emirates|Oman|Yemen|Jordan|Israel|Iraq|Iran|Pakistan|Afghanistan|Mali|Niger|Chad|Sudan|Mexico|Syria|Kuwait|Qatar|Bahrain/)) return 'dry'; return 'plain';
}
export const LOOK_NAMES = { brick: 'brick houses, as around the North Sea', england: 'English brick houses: terraces and mansion blocks of about 1840 to 1910', render: 'painted plaster and slate, as in the west of Britain and in Ireland', alpine: 'plaster and wood, as in the Alps', central: 'plaster and tiles, as in central Europe', french: 'pale plaster with shutters, as in France', south: 'warm plaster and tiles, as around the Mediterranean', nordic: 'painted wood, as in the north of Europe', america: 'siding and brick, as in North America', dry: 'sand-coloured houses, as in dry countries', plain: 'plain houses without a regional look' };

// kind: house, block (rows of equal windows), tower (windows drawn by the shader), glass, shed, church. wallFrom, roofFrom: 0 known, 2 invented
// r: random numbers of this house. tall: height to the eaves in metres
export function styleOf(h, look, r, tall, area) {
  h.look = look; const use = h.use || '', L = LOOKS[look], material = (h.material || '').toLowerCase(), any = a => a[r() * a.length | 0], pitched = h.roof.k !== 'flat' && !h.wing; if (h.wing) { area = h.all; tall = h.eaves; } else if (h.body) { area = h.body.area; tall = h.body.tall; } // a piece of a building looks like the building it belongs to
  const known = h.seenWall?.colour || h.colour || (h.front && h.front.colour), bluish = known && tall > 38 && !material && (c => c[2] > c[0] * 1.12)(hex(known)); // a tall building with blue walls on the map is glass
  // England: old houses in rows and blocks of flats get their usual design of brick. seen: the map gives a brick colour, or a name ending in Mansions
  const lives = /^(residential|apartments|house|terrace|terraced|semidetached_house|detached|dormitory)?$/.test(use), rows = h.walls.some(w => !w), old = look === 'england' && lives && !material && !h.low && !formed(h), named = /\bmansions?\b/i.test(h.name || ''), bricks = /^(brown|red|maroon|darkred)$/i.test(h.colourWord || '') || (known && (h.seenWall || !h.colourWord) && (c => c[0] > c[2] * 1.5)(hex(known)));
  const english = !old || (h.floors || 0) > 7 || tall > 25 || tall < 4.5 ? '' : named && tall > 9 ? 'mansion' : tall > 11.5 && area > 130 && (h.floors || 4) > 3 && (bricks || rows && area < 700) ? 'mansion' : area > 28 && area < 270 && tall < 18 && (rows || bricks || pitched) ? 'terrace' : '';
  // Only what is likely for such a house: brick walls. Bays, balconies, porches and gables need a photo, the map or the laser to say so.
  const kind = english && !CHURCH.test(use) ? (english === 'mansion' ? 'block' : 'house') : CHURCH.test(use) || (!use && /\b(church|cathedral|chapel|kirche|kerk|[ée]glise)\b/i.test(h.name || '')) ? 'church' : SHED.test(use) && tall < 25 ? 'shed' : /glass|mirror/.test(material) || bluish || (tall > 38 && !material && (OFFICE.test(use) || !/apartments|residential|dormitory/.test(use) && use)) ? 'glass' : tall > 30 || (h.floors || 0) > 9 ? 'tower' : !pitched && (area > 330 || tall > 11) ? 'block' : 'house';
  // never a colour by chance: what is known, then what walls.js found out from the rest of the complex and the buildings close by, then one usual colour. Only the lightness differs a little from building to building
  const as = h.wallAs, usual = kind === 'glass' ? GLASS[0] : kind === 'shed' ? SHEDS[0] : english ? BRICKS[0] : kind === 'church' ? STONE[0] : kind === 'tower' || kind === 'block' ? NEUTRAL : L.walls[0];
  const wall = known ? hex(known) : MATERIAL[material] ? hex('#' + MATERIAL[material]) : as?.colour && kind !== 'glass' && kind !== 'shed' ? hex(as.colour) : (k => usual.map(v => v * k))((r0 => .94 + .12 * (h.row ? (seedOf(h.row.lead) >>> 0) * .6180339 % 1 : r0))(r())); // one tint for a whole row
  const tag = (h.roofMaterial || '').toLowerCase(), roof = h.roofColour ? hex(h.roofColour) : ROOFED[tag] ? hex('#' + ROOFED[tag]) : null;
  return { kind, look, wall, brick: english && !(known && !bricks) ? (bricks ? 1 : 2) : 0, wallFrom: h.seenWall ? 0 : h.colourWord ? 1 : known ? 0 : MATERIAL[material] ? 1 : as?.colour && kind !== 'glass' && kind !== 'shed' ? 3 : 2, roof, roofUsual: h.roof.k === 'rings' ? wall.map(v => v * .92) : pitched || sloping(h) ? L.roofs[0].map(v => v * (.9 + .2 * r())) : (k => [.30, .29, .27].map(v => v * k))(.75 + .5 * (h.row ? (seedOf(h.row.lead) >>> 0) * .7548777 % 1 + 0 * r() : r())), frames: L.frames, shutters: false, wood: false, w: L.w, h: L.h, chimney: r() < L.chimney };
}

// ---------- roofs. Height of the roof above a point: one rule for drawing, choosing and measuring
// The same numbers for all parts of one building, so that they look alike
export const seedOf = h => h.of === undefined ? h.id : typeof h.of === 'number' ? h.of : [...h.of].reduce((s, c) => Math.imul(s, 31) + c.charCodeAt(0) | 0, 7);
// How far out a point lies, 1 at the corners of the outline: for roofs made of shrinking outlines
// how far out a spot lies on a roof of rings, 0 in the middle and 1 on the outline: the outline shrunk by this factor passes through it, as the rings are drawn
const outness = (h, p) => { const c = h.roof.c, o = h.p; let t = 0; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length], nx = b[1] - a[1], ny = a[0] - b[0], den = (a[0] - c[0]) * nx + (a[1] - c[1]) * ny; if (Math.abs(den) > 1e-9) t = Math.max(t, ((p[0] - c[0]) * nx + (p[1] - c[1]) * ny) / den); } return t; };
// A mansard along a front (h.band, see mansardBands in web/src/data/fronts.js): from the top of the wall the roof follows b.prof, [metres in from the wall, height] at each bend,
// a steep band and then a gentler slope up to the top. Answers the height of the bands over p, or Infinity where p is not over any band
// Distances in are measured to the nearest of the walls of the front (b.segs), so a curved or broken front keeps its band
const toSeg = (p, s) => { const dx = s[2] - s[0], dy = s[3] - s[1], l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - s[0]) * dx + (p[1] - s[1]) * dy) / l)); return Math.hypot(p[0] - s[0] - dx * t, p[1] - s[1] - dy * t); };
const off = (p, s) => (p[0] - s[0]) * s[4] + (p[1] - s[1]) * s[5], meet = (s, t) => [[0, 2], [2, 0], [0, 0], [2, 2]].find(([i, j]) => Math.hypot(s[i] - t[j], s[i + 1] - t[j + 1]) < .05); // off: metres in from the line of a wall. meet: where two walls share a corner
// Behind a corner that points inwards the nearest spot of both walls is the corner itself: there the larger of the two distances counts, which makes a straight valley instead of a round one (0.9.41)
const inFrom = (b, p) => { let d = Infinity, at = null; const l = b.segs.map(s => toSeg(p, s)); l.forEach((v, i) => { if (v < d) { d = v; at = i; } }); if (!b.even) return d; b.segs.forEach((s, i) => { if (i !== at && Math.abs(l[i] - d) < 1e-6 && meet(s, b.segs[at])) d = Math.max(Math.abs(off(p, s)), Math.abs(off(p, b.segs[at]))); }); return d; };
export function bandAt(h, p) { let z = Infinity; for (const b of h.band || []) { const d = inFrom(b, p), P = b.prof; if (d >= P.at(-1)[0]) continue; let i = 1; while (P[i][0] < d) i++; z = Math.min(z, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * (d - P[i - 1][0]) / (P[i][0] - P[i - 1][0] || 1)); } return z; }
// the lines where a band starts, ends and creases, each as a function that is 0 on the line
const hips = b => b.even ? b.segs.flatMap((s, i) => b.segs.slice(i + 1).filter(t => meet(s, t) && Math.abs(s[4] * t[5] - s[5] * t[4]) > .05).map(t => p => off(p, s) - off(p, t))) : []; // where two slopes meet
const bandLines = h => (h.band || []).flatMap(b => [...hips(b), ...b.segs.flatMap(s => { if (s.length > 4) return b.prof.slice(1).map(([e]) => p => off(p, s) - e); const l = Math.hypot(s[2] - s[0], s[3] - s[1]) || 1, o = (s[3] - s[1]) * b.uy - (s[2] - s[0]) * b.ux < 0 ? -1 : 1, nx = o * (s[3] - s[1]) / l, ny = o * (s[0] - s[2]) / l; return b.prof.slice(1).map(([e]) => p => (p[0] - s[0]) * nx + (p[1] - s[1]) * ny - e); })]); /* each wall's line moved in, turned to face into the house */
export function roofAt(h, p) { const z = plainRoofAt(h, p); return h.band ? Math.min(z, bandAt(h, p)) : z; }
function plainRoofAt(h, p) {
  const r = h.roof; if (r.k === 'flat') return r.z; if (r.k === 'plane') return r.z + r.gx * p[0] + r.gy * p[1]; if (r.k === 'slope') return Math.max(h.g + (h.low || 0), r.r - r.s * Math.max(0, p[0] * r.nx + p[1] * r.ny - r.v0));
  if (r.k === 'rings') { const t = outness(h, p); for (let i = 1; i < r.rings.length; i++) { const [z0, a] = r.rings[i - 1], [z1, b] = r.rings[i]; if (t > b) return t >= a ? z0 : z0 + (z1 - z0) * (a - t) / (a - b || 1); } return r.r; } const v = p[0] * r.nx + p[1] * r.ny - r.v0; if (r.k === 'gable') return Math.max(h.g + 2.4, r.r - r.s * Math.abs(v));
  const u = p[0] * r.ny - p[1] * r.nx - r.u0; return Math.max(h.g + 2, r.r - Math.max(0, r.s * Math.abs(v), r.su * (Math.abs(u) - r.hl)));
}
// Shapes that only parts of buildings have. steep: a roof so steep that it is a leaning wall
export const formed = h => h.roof.k === 'slope' || h.roof.k === 'rings', steep = h => h.roof.k === 'slope' && h.roof.s > 1.2, baseOf = (h, z) => h.low ? h.g + h.low : z;
// a piece of roof that is clearly no terrace
export const sloping = h => h.roof.k !== 'flat' && !(h.roof.k === 'plane' && Math.hypot(h.roof.gx, h.roof.gy) < .2);
export const topOf = h => h.roof.k === 'flat' ? h.roof.z : h.roof.r;
export const clip = (P, f) => { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], x = f(a), y = f(b); if (x >= 0) o.push(a); if ((x > 0 && y < 0) || (x < 0 && y > 0)) { const t = x / (x - y); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; };
// The flat pieces a roof is made of, as outlines seen from above
export function roofParts(h, outline = h.p) { let o = plainParts(h, outline); for (const f of bandLines(h)) o = o.flatMap(P => [clip(P, f), clip(P, p => -f(p))]).filter(P => P.length > 2); return o; }
function plainParts(h, outline) {
  const r = h.roof; if (r.k === 'flat' || r.k === 'plane' || r.k === 'slope' || r.k === 'rings') return [outline]; const v = p => p[0] * r.nx + p[1] * r.ny - r.v0; if (r.k === 'gable') return [clip(outline, v), clip(outline, p => -v(p))].filter(p => p.length > 2);
  const u = p => p[0] * r.ny - p[1] * r.nx - r.u0, east = p => r.su * (u(p) - r.hl), west = p => r.su * (-u(p) - r.hl), o = [];
  for (const s of [1, -1]) { o.push(clip(clip(clip(outline, p => s * v(p)), p => r.s * s * v(p) - east(p)), p => r.s * s * v(p) - west(p))); const e = s > 0 ? east : west; o.push(clip(clip(clip(outline, p => s * u(p)), p => e(p) - r.s * v(p)), p => e(p) + r.s * v(p))); } return o.filter(p => p.length > 2);
}
// Where the top of a wall from a to b bends, as [share of the way, height]
export function wallTop(h, a, b) { const T = plainTop(h, a, b); if (!h.band) return T; const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], ts = new Set(T.map(q => q[0])); for (const f of bandLines(h)) { const x = f(a), y = f(b); if (x * y < 0) ts.add(x / (x - y)); } return [...ts].sort((p, q) => p - q).map(t => [t, roofAt(h, at(t))]); }
function plainTop(h, a, b) {
  if (h.roof.k === 'slope' || h.roof.k === 'plane') return [[0, roofAt(h, a)], [1, roofAt(h, b)]]; if (h.roof.k === 'rings') return [[0, h.roof.rings[0][0]], [1, h.roof.rings[0][0]]];
  const r = h.roof, at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], o = [[0, roofAt(h, a)]]; if (r.k !== 'flat') { const v = p => p[0] * r.nx + p[1] * r.ny - r.v0, u = p => p[0] * r.ny - p[1] * r.nx - r.u0, lines = r.k === 'gable' ? [v] : [v, p => r.s * v(p) - r.su * (u(p) - r.hl), p => r.s * v(p) + r.su * (u(p) - r.hl), p => r.s * v(p) - r.su * (-u(p) - r.hl), p => r.s * v(p) + r.su * (-u(p) - r.hl)], cut = []; for (const f of lines) { const x = f(a), y = f(b); if (x * y < 0) cut.push(x / (x - y)); } for (const t of cut.sort((p, q) => p - q)) if (t > .01 && t < .99) o.push([t, roofAt(h, at(t))]); } o.push([1, roofAt(h, b)]); return o;
}
