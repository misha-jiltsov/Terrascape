// Roof models of whole countries (LoD2): every building with its real roof surfaces, made by others from laser scans and photos. Two are open:
//   3DBAG, the Netherlands: 3D geoinformation group of TU Delft and 3DGI, CC BY 4.0. Tiles of about 500 m as CityJSON, listed by a map service.
//   swissBUILDINGS3D 3.0, Switzerland and Liechtenstein: swisstopo, free to use with credit. One CityGML file in a zip for each map sheet of about 4 × 3 km, listed in a catalogue.
// Both answer the same short form as the 3D city model of Japan (plateau.mjs): { list: [{ id, p, mid, g, top, h, roofs: [{ p: [[x, y, z]], holes }], walls, floors, year }], find, has, cities, year },
// so that modelHouses() turns them into houses in pieces, one for each face of the roof. Nothing here knows a city: the services say which files cover a region.
import zlib from 'node:zlib';
import { inside } from './region.mjs';
import { inNetherlands, toRD } from './ahn.mjs';
import { inSwitzerland, toLV95 } from './swisslaser.mjs';
import { inNRW, nrwFiles, nrwModelUrl, squaresIn, toUTM } from './germany.mjs';

const round = v => Math.round(v * 100) / 100, size = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
export { inSwitzerland };

// National grid metres to local metres. Over a few kilometres the change is flat to well under a centimetre, so it is fitted once from the same formula that reads the laser grids.
function affine(G, half, forward) {
  const S = [], T = []; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const x = i * half / 2, y = j * half / 2, [lon, lat] = G.geo(x, y); S.push(forward(lat, lon)); T.push([x, y]); }
  const m = [0, 1].map(k => S.reduce((s, p) => s + p[k], 0) / S.length), A = [[0, 0], [0, 0]], B = [[0, 0], [0, 0]];
  S.forEach((p, n) => { const u = p[0] - m[0], v = p[1] - m[1]; A[0][0] += u * u; A[0][1] += u * v; A[1][1] += v * v; for (const k of [0, 1]) { B[k][0] += u * T[n][k]; B[k][1] += v * T[n][k]; } }); A[1][0] = A[0][1];
  const D = A[0][0] * A[1][1] - A[0][1] * A[1][0], c = [0, 1].map(k => [(B[k][0] * A[1][1] - B[k][1] * A[1][0]) / D, (B[k][1] * A[0][0] - B[k][0] * A[0][1]) / D]);
  const to = (X, Y) => [c[0][0] * (X - m[0]) + c[0][1] * (Y - m[1]), c[1][0] * (X - m[0]) + c[1][1] * (Y - m[1])];
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const [lon, lat] = G.geo(a * half, b * half); return forward(lat, lon); });
  return { to, box: [Math.min(...corners.map(q => q[0])), Math.min(...corners.map(q => q[1])), Math.max(...corners.map(q => q[0])), Math.max(...corners.map(q => q[1]))] };
}
const tidy = p => { const o = p.filter((q, i) => { const r = p[(i + 1) % p.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > .03; }); return size(o) < 0 ? o.reverse() : o; };
// The plane of some corners: [nx, ny, nz] not normed, and the area seen from above
const normal = p => { let nx = 0, ny = 0, nz = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }); return [nx, ny, nz]; };

// Faces that are cut into triangles become whole again: triangles that share an edge and lie in one plane are joined, and their outer edges followed round.
// polys: [[[x, y, z]...]] Answers [{ p, holes }] of faces that look up; walls and the undersides of eaves are left out
export function joinFaces(polys) {
  const F = []; for (const p of polys) { if (p.length < 3) continue; const [nx, ny, nz] = normal(p), l = Math.hypot(nx, ny, nz); if (!l || nz / l < .2 || Math.abs(nz) / 2 < .01) continue; const g = [-nx / nz, -ny / nz], m = [0, 1, 2].map(k => p.reduce((s, q) => s + q[k], 0) / p.length); F.push({ p, g, c: m[2] - g[0] * m[0] - g[1] * m[1] }); }
  const key = q => `${Math.round(q[0] * 50)},${Math.round(q[1] * 50)}`, up = F.map((_, i) => i), root = i => up[i] === i ? i : (up[i] = root(up[i])), edges = new Map();
  F.forEach((f, i) => f.p.forEach((a, k) => { const b = f.p[(k + 1) % f.p.length], e = [key(a), key(b)].sort().join('|'); (edges.get(e) || edges.set(e, []).get(e)).push(i); }));
  for (const [, l] of edges) for (let n = 1; n < l.length; n++) { const a = F[l[0]], b = F[l[n]]; if (Math.abs(a.g[0] - b.g[0]) < .06 && Math.abs(a.g[1] - b.g[1]) < .06) { const p = a.p[0]; if (Math.abs(b.g[0] * p[0] + b.g[1] * p[1] + b.c - p[2]) < .15) up[root(l[n])] = root(l[0]); } }
  const groups = new Map(); F.forEach((f, i) => (groups.get(root(i)) || groups.set(root(i), []).get(root(i))).push(f)); const out = [];
  for (const list of groups.values()) {
    if (list.length === 1) { out.push({ p: list[0].p }); continue; }
    const count = new Map(), at = new Map(); for (const f of list) f.p.forEach((a, k) => { const b = f.p[(k + 1) % f.p.length], e = [key(a), key(b)].sort().join('|'); count.set(e, (count.get(e) || 0) + 1); at.set(key(a), a); at.set(key(b), b); });
    const next = new Map(); for (const f of list) f.p.forEach((a, k) => { const b = f.p[(k + 1) % f.p.length]; if (count.get([key(a), key(b)].sort().join('|')) !== 1) return; (next.get(key(a)) || next.set(key(a), []).get(key(a))).push(key(b)); (next.get(key(b)) || next.set(key(b), []).get(key(b))).push(key(a)); });
    const loops = [], used = new Set(); let broken = false;
    for (const [s] of next) { if (used.has(s)) continue; const loop = [s]; used.add(s); let prev = null, cur = s; for (let go = 0; go < 100000; go++) { const n = (next.get(cur) || []).find(v => v !== prev && (!used.has(v) || v === s && loop.length > 2)); if (!n) { broken = true; break; } if (n === s) break; loop.push(n); used.add(n); prev = cur; cur = n; } if (loop.length > 2) loops.push(loop.map(k => at.get(k))); }
    if (broken || !loops.length) { for (const f of list) out.push({ p: f.p }); continue; } // the edges do not close (one corner lies on the side of another face): each piece stays on its own
    loops.sort((a, b) => Math.abs(size(b)) - Math.abs(size(a))); const outer = loops[0], holes = loops.slice(1).filter(h => inside(h[0][0], h[0][1], outer)); out.push(holes.length ? { p: outer, holes } : { p: outer });
  }
  return out;
}

// One building in local metres, or null. foot: [[X, Y]] in the national grid; roofs: [{ p: [[X, Y, Z]], holes }]
function local(T, id, foot, roofs, g, extra, half) {
  const p = tidy(foot.map(q => T.to(q[0], q[1]))), mid = [0, 1].map(k => p.reduce((s, q) => s + q[k], 0) / p.length); if (p.length < 3 || Math.abs(mid[0]) > half - 2 || Math.abs(mid[1]) > half - 2 || size(p) < 6) return null;
  const lie = q => [...T.to(q[0], q[1]).map(round), round(q[2])], r = roofs.map(f => ({ p: f.p.map(lie), ...(f.holes?.length ? { holes: f.holes.map(h => h.map(lie)) } : {}) })), zs = r.flatMap(f => f.p.map(q => q[2])); if (!zs.length) return null;
  const top = Math.max(...zs); return { id, p: p.map(q => q.map(round)), mid, g: round(g), top, h: round(top - g), roofs: r, walls: [], ...extra };
}
function finish(list, cities, year, say, what) {
  if (!list.length) return null; const cells = new Map(), S = 40, key = (x, y) => Math.floor(x / S) * 100003 + Math.floor(y / S);
  for (const b of list) { const xs = b.p.map(q => q[0]), ys = b.p.map(q => q[1]); for (let i = Math.floor(Math.min(...xs) / S); i <= Math.max(...xs) / S; i++) for (let j = Math.floor(Math.min(...ys) / S); j <= Math.max(...ys) / S; j++) { const k = i * 100003 + j; (cells.get(k) || cells.set(k, []).get(k)).push(b); } }
  const find = (x, y) => cells.get(key(x, y))?.find(b => inside(x, y, b.p)); say(`${what} covers this place: ${list.length.toLocaleString('en')} buildings with the real shapes of their roofs`); return { list, find, has: (x, y) => !!find(x, y), cities, year };
}

// ---------- 3DBAG
const BAG_TILES = 'https://data.3dbag.nl/api/BAG3D/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=BAG3D:tiles&outputFormat=application/json&srsName=EPSG:28992&bbox=';
// A tile in the short form that is kept: for each building its footprint, its ground, the faces of its roof (LoD 2.2) and a few facts, in national metres
function bagReader() {
  const parts = []; return { take(p) { parts.push(Buffer.from(p)); }, end() { // the server may have unpacked it on the way already
    const all = Buffer.concat(parts), j = JSON.parse((all[0] === 0x1f && all[1] === 0x8b ? zlib.gunzipSync(all) : all).toString()), [sx, sy, sz] = j.transform.scale, [tx, ty, tz] = j.transform.translate, V = j.vertices, at = i => [+(V[i][0] * sx + tx).toFixed(3), +(V[i][1] * sy + ty).toFixed(3), +(V[i][2] * sz + tz).toFixed(3)], out = [];
    for (const [id, o] of Object.entries(j.CityObjects)) {
      if (o.type !== 'Building') continue; const a = o.attributes || {}, foot = o.geometry?.find(g => g.lod === '0')?.boundaries?.[0]?.[0]; if (!foot || a.b3_pw_onvoldoende || a.b3_kwaliteitsindicator === false) continue; const roofs = [];
      for (const c of o.children || []) { const g = j.CityObjects[c]?.geometry?.find(g => g.lod === '2.2'); if (!g) continue; const shells = g.type === 'Solid' ? g.boundaries : g.type === 'MultiSolid' ? g.boundaries.flat() : []; const vals = g.type === 'Solid' ? g.semantics?.values : g.semantics?.values?.flat();
        shells.forEach((shell, s) => shell.forEach((face, f) => { const k = vals?.[s]?.[f]; if (g.semantics?.surfaces?.[k]?.type !== 'RoofSurface') return; roofs.push({ p: face[0].map(at), ...(face.length > 1 ? { holes: face.slice(1).map(r => r.map(at)) } : {}) }); })); }
      if (roofs.length) out.push({ id: id.replace(/^NL\.IMBAG\.Pand\./, ''), foot: foot.map(i => at(i).slice(0, 2)), g: +(a.b3_h_maaiveld ?? Math.min(...foot.map(i => at(i)[2]))).toFixed(2), roofs, floors: a.b3_bouwlagen || 0, year: a.oorspronkelijkbouwjaar || 0, laser: a.b3_pw_datum || 0, error: +(a.b3_rmse_lod22 || 0).toFixed(2) });
    }
    return { version: j.metadata?.version, list: out };
  } };
}
export async function bag3d(net, G, half, say, at = () => {}) {
  if (!inNetherlands(G.lat, G.lon) || half > 2500) return null; const T = affine(G, half, toRD), b = T.box.map(v => Math.round(v)), d = await net.json(`bag3d/tiles_${b.join('_')}.json`, `${BAG_TILES}${b.join(',')},EPSG:28992`, { days: 30 }); const tiles = (d?.features || []).map(f => f.properties).filter(p => p.cj_download && p.cj_zip_ok !== false);
  if (!tiles.length) return null; const list = [], seen = new Set(); let done = 0, version = '', laser = 0;
  await net.each(tiles, 2, async t => { net.allow?.(t.cj_download); const v = t.cj_download.match(/\/(v\d{8})\//)?.[1] || 'v', r = await net.digest(`bag3d/${v}_${t.tile_id.replaceAll('/', '-')}.json`, t.cj_download, bagReader); done++; at(done / tiles.length, `${done} of ${tiles.length} tiles`); if (!r) return; version = r.version || version;
    for (const o of r.list) { if (seen.has(o.id)) continue; const q = local(T, o.id, o.foot, o.roofs, o.g, { floors: o.floors, year: o.year, error: o.error }, half); if (q && G.built(...q.mid)) { seen.add(o.id); list.push(q); laser = Math.max(laser, o.laser); } } });
  return finish(list, [], +(version.match(/v(\d{4})/)?.[1] || 0) || laser, say, `3DBAG ${version}`);
}

// ---------- swissBUILDINGS3D 3.0
const SWISS_ITEMS = 'https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swissbuildings3d_3_0/items?limit=100&bbox=';
const posList = s => [...s.matchAll(/<gml:posList[^>]*>([^<]*)</g)].map(m => { const v = m[1].trim().split(/\s+/).map(Number), o = []; for (let i = 0; i + 2 < v.length; i += 3) o.push([v[i], v[i + 1], v[i + 2]]); if (o.length > 1 && o[0][0] === o.at(-1)[0] && o[0][1] === o.at(-1)[1] && o[0][2] === o.at(-1)[2]) o.pop(); return o; });
const surfaces = (s, kind) => [...s.matchAll(new RegExp(`<bldg:${kind}\\b[\\s\\S]*?</bldg:${kind}>`, 'g'))].map(m => m[0]);
// Reads the zip while it arrives: the one file in it is unpacked on the way, and only the buildings inside box (national metres) are kept, in the short form
// One building of a CityGML file in the AdV or swisstopo form, if it lies in box: its ground outline, ground height and roof faces, put in list
function readMember(s, box, list) { const i = s.indexOf('<gml:posList'); if (i < 0) return; const v = s.slice(s.indexOf('>', i) + 1, s.indexOf('<', i + 12)).trim().split(/\s+/, 2).map(Number); if (!(v[0] > box[0] - 60 && v[0] < box[2] + 60 && v[1] > box[1] - 60 && v[1] < box[3] + 60)) return;
    const id = (s.match(/<bldg:Building gml:id="([^"]*)/) || [])[1]; if (!id) return; const ground = surfaces(s, 'GroundSurface').flatMap(posList), roofs = joinFaces(surfaces(s, 'RoofSurface').flatMap(posList)); if (!ground.length || !roofs.length) return;
    const foot = ground.length === 1 ? ground[0] : joinFaces(ground.map(p => { const q = p.map(v => [v[0], v[1], 0]); return size(q) < 0 ? q.reverse() : q; }))[0]?.p; if (!foot) return; const r = q => [+q[0].toFixed(2), +q[1].toFixed(2), +q[2].toFixed(2)];
    list.push({ id: Buffer.from(id).toString(), foot: foot.map(q => [+q[0].toFixed(2), +q[1].toFixed(2)]), g: +Math.min(...ground.flat().map(q => q[2])).toFixed(2), roofs: roofs.map(f => ({ p: f.p.map(r), ...(f.holes ? { holes: f.holes.map(h => h.map(r)) } : {}) })) });
}
// Splits CityGML text as it arrives into its buildings
const members = (box, list) => { let rest = ''; const text = new TextDecoder(), END = '</core:cityObjectMember>'; return c => { rest += text.decode(c, { stream: true }); for (;;) { const i = rest.indexOf(END); if (i < 0) break; readMember(rest.slice(0, i), box, list); rest = rest.slice(i + END.length); } if (rest.length > 5e7) rest = ''; }; };
// A plain CityGML file
export function gmlReader(box) { const list = [], eat = members(box, list); return { take: eat, async end() { return { list }; } }; }
function swissReader(box) {
  let head = Buffer.alloc(0), inflate = null, ended = null; const list = [], eat = members(box, list);
  return { take(p) {
    if (inflate) { inflate.write(p); return; } head = Buffer.concat([head, p]); if (head.length < 30 + 512) return; if (head.readUInt32LE(0) !== 0x04034b50) throw new Error('swisstopo sent something that is not a zip file');
    const method = head.readUInt16LE(8), skip = 30 + head.readUInt16LE(26) + head.readUInt16LE(28); if (method !== 8) throw new Error('The zip file of swisstopo is packed in an unknown way');
    inflate = zlib.createInflateRaw(); inflate.on('data', eat); ended = new Promise((ok, no) => { inflate.on('end', ok); inflate.on('error', e => /unexpected end|incorrect header/i.test(e.message) ? ok() : no(e)); }); inflate.write(head.subarray(skip)); head = null;
  }, async end() { if (!inflate) throw new Error('swisstopo sent an empty file'); inflate.end(); await ended; return { list }; } };
}
async function swissSheets(net, G, half) {
  const [w, s] = G.geo(-half, -half), [e, n] = G.geo(half, half), files = new Map(); let url = SWISS_ITEMS + [w, s, e, n].map(v => v.toFixed(5)).join(',');
  for (let page = 0; url && page < 6; page++) { const r = await net.json(`swissbuildings/list_${[w, s, e, n].map(v => v.toFixed(5)).join('_')}_${page}.json`, url, { days: 60 }); for (const f of r?.features || []) { const [, year, sheet] = f.id.match(/_(\d{4})_(\d{4}-\d{2})$/) || []; const a = Object.values(f.assets || {}).find(a => /\.citygml\.zip$/.test(a.href)); if (!sheet || !a || files.get(sheet)?.year >= year) continue; files.set(sheet, { year: +year, href: a.href }); } url = r?.links?.find(l => l.rel === 'next')?.href; }
  return files;
}
const swissBox = (G, half) => affine(G, half, toLV95).box.map(v => Math.round(v / 50) * 50);
// The bytes that reading the roof model of a region would download: 0 where it was read before
export async function swissBuildingsSize(net, G, half) {
  if (!inSwitzerland(G.lat, G.lon) || half > 1500) return 0; const files = await swissSheets(net, G, half), box = swissBox(G, half); let bytes = 0;
  for (const [sheet, f] of files) if (!await net.has(`swissbuildings/${f.year}_${sheet}_${box.join('_')}.json`)) bytes += await net.size(`swissbuildings/size_${f.year}_${sheet}`, f.href).catch(() => 0);
  return bytes;
}
export async function swissBuildings(net, G, half, say, at = () => {}) {
  if (!inSwitzerland(G.lat, G.lon) || half > 1500) return null; const files = await swissSheets(net, G, half);
  if (!files.size) return null; const T = affine(G, half, toLV95), box = swissBox(G, half), list = [], seen = new Set(); let done = 0;
  // A sheet holds a whole town, up to 170 MB packed. Only the buildings of this region are kept on disk; another region on the same sheet reads it again.
  await net.each([...files], 1, async ([sheet, f]) => { const r = await net.digest(`swissbuildings/${f.year}_${sheet}_${box.join('_')}.json`, f.href, () => swissReader(box)); done++; at(done / files.size, `${done} of ${files.size} map sheets`); for (const o of r?.list || []) { if (seen.has(o.id)) continue; const q = local(T, o.id, o.foot, o.roofs, o.g, {}, half); if (q && G.built(...q.mid)) { seen.add(o.id); list.push(q); } } });
  return finish(list, [], Math.max(...[...files.values()].map(f => f.year)), say, 'swissBUILDINGS3D 3.0');
}

// ---------- LoD2 of North Rhine-Westphalia (Geobasis NRW, Data licence Germany – zero – 2.0): one CityGML file per square kilometre, 1 to 20 MB
export async function nrwBuildings(net, G, half, say, at = () => {}) {
  if (!inNRW(G.lat, G.lon) || half > 1500) return null; const T = affine(G, half, (lat, lon) => toUTM(lat, lon)), box = T.box.map(v => Math.round(v / 50) * 50), files = await nrwFiles(net, 'lod2'), want = squaresIn(box).filter(k => files.has(k)), list = [], seen = new Set(); let done = 0;
  if (!want.length) return null;
  await net.each(want, 2, async k => { const f = files.get(k), r = await net.digest(`nrw/lod2_${f.name}_${box.join('_')}.json`, nrwModelUrl(f.name), () => gmlReader(box)); done++; at(done / want.length, `${done} of ${want.length} squares`); for (const o of r?.list || []) { if (seen.has(o.id)) continue; const q = local(T, o.id, o.foot, o.roofs, o.g, {}, half); if (q && G.built(...q.mid)) { seen.add(o.id); list.push(q); } } });
  return finish(list, [], +(files.get(want[0])?.year || 0) || null, say, 'The LoD2 building model of North Rhine-Westphalia');
}
// The bytes reading it would download: 0 where it was read before
export async function nrwBuildingsSize(net, G, half) {
  if (!inNRW(G.lat, G.lon) || half > 1500) return 0; const box = affine(G, half, (lat, lon) => toUTM(lat, lon)).box.map(v => Math.round(v / 50) * 50), files = await nrwFiles(net, 'lod2'); let bytes = 0;
  for (const k of squaresIn(box)) { const f = files.get(k); if (f && !await net.has(`nrw/lod2_${f.name}_${box.join('_')}.json`)) bytes += f.size; } return bytes;
}
