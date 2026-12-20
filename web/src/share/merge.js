// Puts two places together that overlap, so that they become one: no building twice, no step in the ground, no line in the picture, and streets that go on across the border.
import { between, boxOf, inside, regionOf, squareAround, squareRegion } from './frame.js';
import { countsOf, infoOf, picLevelFor } from './crop.js';
import { groupsOf, shared } from './lists.js';
import { corners, cornersOf, factsOf, planMerge } from './rules.js';
import { clamp, gentle, heightOn, sheet, writeLand } from './sheets.js';
import { cropLines, lay, listsOf, NONE, treeRow, viewsFor } from './sides.js';
import { openWorld } from './world.js';

const toJson = v => new TextEncoder().encode(JSON.stringify(v)), bytes = a => new Uint8Array(a.buffer, a.byteOffset, a.byteLength), r2 = v => Math.round(v * 100) / 100, SOFT = 12; // metres over which the ground and the picture change from one place to the other
const finestOf = w => w.wide ? w.main.json.pixel || w.main.res : w.about.imagery === 'satellite' ? 5.95 : w.main.res, outlinesOf = x => x.outlines?.length ? x.outlines : [x.outline || cornersOf(x)];

// The towns around both places become the town around the new one. Answers null when neither had one
const townLists = (w, to, lift) => listsOf({ ...w, wide: true, D: { houses: w.town.houses, trees: [], roads: w.town.roads, bridges: w.town.bridges, parks: [] }, details: null, air: null, fronts: null }, to, 'land', lift);
async function townAround(both, { to, half, toA, toB, up, L, under, b }, out, pics, tell) {
  const towns = both.filter(w => w.town?.land); if (!towns.length) return null; const last = towns.at(-1), j = last.town.land.json; if (j.half < half + 200) return null; const big = squareRegion(j.half), core = squareRegion(half); let T = NONE;
  for (const w of towns) { const t = w === b ? toB : toA, lift = w === b && up ? () => up : () => 0; T = lay(T, townLists(w, to, lift), squareRegion(j.half)); T = { ...T, details: null }; } const taken = groupsOf(L.houses).filter(g => core.far(...g.m) < 80), keep = groupsOf(T.houses).filter(g => big.has(...g.m) && !core.has(...g.m) && !taken.some(e => shared(e, g) > .2)).flatMap(g => g.list);
  await writeLand({ at: 'town/', half: j.half, level: j.level, picLevel: j.picLevel, hole: half, unit: j.unit, n: j.n, info: infoOf(last.town.land) }, under, out, pics, tell); out.set('town/place.json', toJson({ half: j.half, houses: keep, trees: [], roads: cropLines(T.roads, big), bridges: cropLines(T.bridges, big), parks: [], views: {} })); return { half: j.half, about: last.about.town };
}

// a: the folder that is there. b: the imported one. choice: see planMerge. Answers the plan, and the files of the new folder unless there is nothing to do
export async function mergePlaces(oldFiles, newFiles, pics, { choice = 'best', tell = async () => {} } = {}) {
  const a = await openWorld(oldFiles, pics), b = await openWorld(newFiles, pics), plan = planMerge(a.about, b.about, choice), only = !!b.about.only, patch = plan.how === 'patch'; if (plan.how === 'have' || plan.how === 'apart') return { plan };
  const parts = [...(a.about.parts || []), ...(b.about.parts || []), factsOf(b.about)].filter((p, i, l) => l.findIndex(q => q.made === p.made && q.lat === p.lat && q.lon === p.lon) === i), merged = new Date().toISOString();
  if (plan.how === 'replace') { const out = new Map(newFiles); out.set('about.json', toJson({ ...b.about, id: a.about.id, name: a.about.name, where: a.about.where || b.about.where, merged })); return { plan, files: out, count: { added: b.D.houses.length, replaced: a.D.houses.length, kept: 0 } }; }

  const to = patch ? a.frame : squareAround([...corners(a.frame), ...corners(b.frame)]), { half } = to, kind = patch && !a.wide ? 'laser' : 'land', toA = between(to, a.frame), toB = between(to, b.frame), square = f => regionOf([corners(f).map(to.local)]), RA = square(a.frame), RB = only ? regionOf(b.D.houses.map(h => h.p.map(p => between(b.frame, to).to(...p)))) : square(b.frame), soft = (R, m) => (x, y) => clamp(R.far(x, y) / m, 0, 1), box = RB.box.map((v, i) => i < 2 ? v - 2 : v + 2);
  const zA = (x, y) => a.main.z(x * toA.s + toA.tx, y * toA.s + toA.ty), zB = (x, y) => b.main.z(x * toB.s + toB.tx, y * toB.s + toB.ty);
  // Two surveys seldom agree on the height of the sea. The new place is moved as a whole by what they differ along its border, and what is left is smoothed over SOFT metres
  const diff = [], [x0, y0, x1, y1] = RB.box; for (let i = 0; i <= 64; i++) for (const [x, y] of [[x0 + (x1 - x0) * i / 64, y0 + 1], [x0 + (x1 - x0) * i / 64, y1 - 1], [x0 + 1, y0 + (y1 - y0) * i / 64], [x1 - 1, y0 + (y1 - y0) * i / 64]]) { const d = zA(x, y) - zB(x, y); if (d === d) diff.push(d); } diff.sort((p, q) => p - q); const mid = diff[diff.length >> 1], up = diff.length > 8 && Math.abs(mid) > .15 ? mid : 0;
  const sA = sheet(a.main, toA, patch ? null : soft(RA, plan.on === 'old' ? SOFT : 2)), sB = sheet(b.main, toB, only ? () => 0 : soft(RB, plan.on === 'new' ? SOFT : 2), up), under = patch ? [] : [b.ring && sheet(b.ring, toB, null, up), a.ring && sheet(a.ring, toA), b.town?.land && sheet(b.town.land, toB, null, up), a.town?.land && sheet(a.town.land, toA)].filter(Boolean), sheets = [...under, ...(plan.on === 'new' ? [sA, sB] : [sB, sA])];
  if (!patch) { let low = 1e9; for (let j = 0; j <= 80; j++) for (let i = 0; i <= 80; i++) { const z = heightOn(sheets, (i / 40 - 1) * half, (j / 40 - 1) * half); if (z < low) low = z; } to.sea = Math.floor(low) - 2; }
  const ground = (x, y) => { const z = heightOn(sheets, clamp(x, -half, half), clamp(y, -half, half)); return (z === z ? z : to.sea) - to.sea; }, lift = (src, u) => (x, y) => { const z = heightOn(sheets, x, y), q = src(x, y); return z === z && q === q ? z - q : u; };

  // ---------- what stands there
  const A = listsOf(a, to, kind, patch ? (x, y) => !only && RB.far(x, y) > -30 ? lift(zA, 0)(x, y) : 0 : lift(zA, 0)), B = listsOf(b, to, kind, lift(zB, up)); let L; await tell('lists', 0);
  // Pavements and crossings are only drawn when the whole place has them. A patch without them leaves the old ones; otherwise the app asks the map for them again
  const streets = !only && !!A.details !== !!B.details && patch && A.details ? A.details : null; if (!only && !!A.details !== !!B.details) A.details = B.details = null;
  if (patch) L = lay(A, B, RB, only); else {
    L = NONE; for (const w of [b, a]) if (w.town) { const t = w === a ? toA : toB, town = townLists(w, to, lift((x, y) => w.town.land.z(x * t.s + t.tx, y * t.s + t.ty), w === a ? 0 : up)); L = lay(L, town, squareRegion(half)); } // the gaps between the two are filled from the towns around them
    for (const [x, R] of plan.on === 'new' ? [[A, RA], [B, RB]] : [[B, RB], [A, RA]]) L = lay(L, x, R);
  } if (streets) L.details = streets; await tell('lists', 1);
  const out = patch ? new Map(oldFiles) : new Map(), D = { ...(patch ? a.D : {}), half, lat: to.lat, lon: to.lon, sea: to.sea, id: a.about.id, name: a.about.name, where: a.about.where, houses: L.houses, roads: L.roads, parks: L.parks }; let pic = null, town = null;

  if (kind === 'land') {
    const scan = L.scanned.length > 0; Object.assign(D, { trees: scan ? L.trees.map(treeRow) : [], cars: scan ? L.cars : undefined, scanned: scan ? L.scanned : undefined, bridges: L.bridges, rivers: L.rivers }); const j = patch && a.main.json;
    if (patch && !only) await writeLand({ at: '', half, level: j.level, picLevel: j.picLevel, base: j.base, unit: j.unit, n: j.n, info: infoOf(a.main), old: a.main, box }, sheets, out, pics, tell);
    if (!patch) {
      Object.assign(D, { square: true, shape: null, views: viewsFor(a.D.views, between(a.frame, to), half, ground, L) }); const wide = [a, b].filter(w => w.wide), lasers = [a, b].some(w => !w.wide || w.about.laser), scans = [...(a.about.scans || []), ...(b.about.scans || [])], level = Math.min(7, Math.max(Math.max(lasers ? 2 : 1, Math.round(Math.log2(half / 64))), ...wide.map(w => Math.round(w.main.json.level + Math.log2(half / w.frame.half))))), finest = Math.min(finestOf(a), finestOf(b)), R = a.ring || b.ring; pic = [a, b].sort((p, q) => finestOf(p) - finestOf(q))[0].about.imagery;
      town = await townAround([b, a], { to, half, toA, toB, up, L, under: under.map(s => ({ ...s, src: gentle(s.src, s.src.res / 3) })), b }, out, pics, tell);
      const heights = lasers && scans.length ? 'laser-scan' : (wide.find(w => !/copernicus|tiles/.test(w.about.heights)) || wide[0]).about.heights; if (R) { const r = R.json; await writeLand({ at: 'land/', half: r.half, level: r.level, picLevel: r.picLevel, hole: town ? town.half - 10 : half, unit: r.unit, n: r.n, info: infoOf(R) }, under, out, pics, tell); }
      await writeLand({ at: '', half, level, picLevel: picLevelFor(half, level, finest), base: to.sea, info: { heights, spacing: 1, picture: pic, pixel: finest, levels: {}, rivers: L.rivers, edition: a.about.map } }, sheets, out, pics, tell); plan.heights = heights;
    }
  } else {
    const N = a.D.n, C = a.D.cell, G = a.main.G.slice(), S = a.main.S.slice(), from = v => clamp(Math.floor((v + half) / C), 0, N), w = soft(RB, SOFT), o = [0, 0, 0]; if (!only) await tell('ground', 0);
    if (!only) for (let j = from(box[1]); j < from(box[3]); j++) for (let i = from(box[0]); i < from(box[2]); i++) { const x = (i + .5) * C - half, y = (j + .5) * C - half, f = w(x, y); if (f <= 0) continue; const k = j * N + i, z = heightOn(sheets, x, y) - to.sea, p = f < .5 ? NaN : b.main.top ? b.main.top(x * toB.s + toB.tx, y * toB.s + toB.ty) - zB(x, y) : 0, was = S[k] - G[k]; if (z !== z) continue; G[k] = z; S[k] = z + (p === p ? p : was); } // what stands on the ground is not blended: a roof is there or it is not
    for (const h of only ? groupsOf(L.houses).filter(g => RB.has(...g.m) || g.list.some(h => h.p.some(p => RB.far(...p) > -.1))).flatMap(g => g.list) : b.wide ? L.houses.filter(h => h.p.some(p => RB.has(...p))) : []) { const q = boxOf(h.p); for (let j = from(q[1]); j <= Math.min(N - 1, from(q[3])); j++) for (let i = from(q[0]); i <= Math.min(N - 1, from(q[2])); i++) if (inside((i + .5) * C - half, (j + .5) * C - half, h.p)) S[j * N + i] = h.roof.z ?? h.roof.r; } // the scan never saw these roofs
    out.set('ground.bin', bytes(G)); out.set('surface.bin', bytes(S)); out.delete('ai.bin'); out.set('cars.json', toJson(L.cars)); Object.assign(D, { trees: L.trees.map(t => ({ ...t, b: t.b ?? r2(t.h * .25), c: t.c || [96, 112, 70] })), water: a.D.water || L.water.length ? L.water : undefined });
    if (!only) { await a.main.load(); await b.main.load([-b.frame.half, -b.frame.half, b.frame.half, b.frame.half]); for (const [n0, im, ask] of [['aerial.jpg', a.main.photo(), 'rgb'], ['light.jpg', a.main.shade(), b.main.dark ? 'dark' : 'rgb']]) { if (!im) continue; for (let j = 0; j < im.h; j++) for (let i = 0; i < im.w; i++) { const x = (i + .5) / im.w * 2 * half - half, y = half - (j + .5) / im.h * 2 * half; if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) continue; const f = w(x, y); if (f <= 0 || !b.main[ask](x * toB.s + toB.tx, y * toB.s + toB.ty, o)) continue; const s = (j * im.w + i) * 4; for (let e = 0; e < 3; e++) im.d[s + e] = im.d[s + e] * (1 - f) + o[e] * f; } out.set(n0, await pics.encode(im.d, im.w, im.h, .9)); await tell('picture', .5); } }
  }

  // ---------- the facts about the new place
  out.set('place.json', toJson(D)); const put = (n, v) => v ? out.set(n, toJson(v)) : out.delete(n); put('details.json', L.details && { ...L.details, half }); put('air-fronts.json', L.air); put('fronts.json', L.fronts);
  const about = { ...a.about, parts, merged, counts: { ...a.about.counts, ...countsOf(D, L.cars) }, treeList: a.about.treeList || b.about.treeList, averages: a.about.averages || b.about.averages, model: a.about.model || b.about.model };
  if (!patch) { const scans = [...(a.about.scans || []), ...(b.about.scans || [])].filter((s, i, l) => l.findIndex(q => q.id === s.id) === i), size = L.scanned.reduce((s, q) => s + (q[2] - q[0]) * (q[3] - q[1]), 0); Object.assign(about, { kind: 'land', lat: to.lat, lon: to.lon, half, sea: to.sea, square: false, only: undefined, outline: corners(to), outlines: [...outlinesOf(a.about), ...outlinesOf(b.about)], entry: D.views.entry, imagery: pic, heights: plan.heights, scans, laser: L.scanned.length ? { sections: L.scanned.map(q => q.join(' ')), bare: size < 3.9 * half * half ? 1 : 0 } : undefined, ring: (a.ring || b.ring)?.half || 0, town: town?.about, light: undefined, from: undefined, settings: { ...(a.about.settings || {}), kind: scans.length ? 'laser' : 'land' } }); }
  out.set('about.json', toJson(about)); return { plan, files: out, count: L.count };
}
