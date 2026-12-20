// Data that exists for the whole world: heights (Copernicus DEM), land cover (ESA WorldCover) and buildings (Overture Maps).
import { parquetMetadataAsync, parquetReadObjects } from 'hyparquet';
import { compressors } from 'hyparquet-compressors';
import { openTiff, windowOf } from './tiff.mjs';
import { signedArea } from './region.mjs';
import { joinParts } from './parts.mjs';

const name = (lat, lon) => `${lat < 0 ? 'S' : 'N'}${String(Math.abs(lat)).padStart(2, '0')}_00_${lon < 0 ? 'W' : 'E'}${String(Math.abs(lon)).padStart(3, '0')}_00`;
const boxOf = (G, half) => { const a = G.geo(-half, -half), b = G.geo(half, half); return [a[0], a[1], b[0], b[1]]; };
const files = (G, half, step) => { const [w, s, e, n] = boxOf(G, half + 150), out = []; for (let y = Math.floor(s / step) * step; y < n; y += step) for (let x = Math.floor(w / step) * step; x < e; x += step) out.push([y, x]); return out; };

// Heights of the surface above sea level, with trees and houses on it. Answers height(x, y) in local metres, plus which files were used. Sea has no file and counts as 0.
export async function copernicus(net, G, half, sizeOnly = false) {
  const box = boxOf(G, half + 150), parts = [], used = { 30: 0, 90: 0, sea: 0 };
  await net.each(files(G, half, 1), 3, async ([lat, lon]) => {
    for (const [m, a] of [[30, 10], [90, 30]]) { const n = `Copernicus_DSM_COG_${a}_${name(lat, lon)}_DEM`, t = await openTiff(net, `dem/${m}_${name(lat, lon)}`, `https://copernicus-dem-${m}m.s3.amazonaws.com/${n}/${n}.tif`); if (!t) continue; parts.push({ lat, lon, w: await windowOf(net, t, 0, box, 6, sizeOnly) }); used[m]++; return; } used.sea++;
  });
  if (sizeOnly) return parts.reduce((s, p) => s + (p.w || 0), 0);
  // The numbers stand for points at whole steps of a degree. A file has its north and west edge but not the south and east one, which the neighbour has.
  const of = (lat, lon) => parts.find(p => p.lat === Math.ceil(lat - 1e-7) - 1 && p.lon === Math.floor(lon + 1e-7)), one = (lon, lat) => { const p = of(lat, lon); if (!p?.w) return 0; const { l, x, y, value } = p.w, v = value(Math.min(l.w - 1, Math.floor((lon - x) / l.dx)), Math.min(l.h - 1, Math.floor((y - lat) / l.dy))); return isNaN(v) ? 0 : v; };
  const first = parts[0]?.w?.l, dx = first?.dx || 1 / 3600, dy = first?.dy || 1 / 3600, cubic = (a, b, c, d, t) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const height = (x, y) => { const [lon, lat] = G.geo(x, y), u = lon / dx, v = lat / dy, i = Math.floor(u), j = Math.floor(v), r = []; for (let b = -1; b < 3; b++) r.push(cubic(...[-1, 0, 1, 2].map(a => one((i + a) * dx, (j + b) * dy)), u - i)); return cubic(...r, v - j); };
  return { height, used, spacing: dy * 111000, source: used[30] || !used[90] ? 'copernicus-30' : 'copernicus-90' };
}

// Land cover in squares of 10 m, from satellite pictures of 2021. Answers a function of x and y that gives the class number, 0 where nothing is known.
// fine: the largest useful pixel in metres. The files also hold smaller versions of themselves, which are enough far away.
export async function landCover(net, G, half, fine = 10) {
  const box = boxOf(G, half + 60), parts = []; await net.each(files(G, half, 3), 3, async ([lat, lon]) => { const n = name(lat, lon).replaceAll('_00', '').replace('_', ''), t = await openTiff(net, `cover/${n}`, `https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_${n}_Map.tif`); if (!t) return; let level = 0; t.levels.forEach((l, i) => { if (l.dy * 111320 <= Math.max(fine, 10.5) && l.dy > t.levels[level].dy) level = i; }); parts.push({ lat, lon, w: await windowOf(net, t, level, box) }); });
  return Object.assign((x, y) => { const [lon, lat] = G.geo(x, y), p = parts.find(p => p.lat === Math.floor(lat / 3) * 3 && p.lon === Math.floor(lon / 3) * 3); if (!p?.w) return 0; const { l, x: X, y: Y, value } = p.w; return value(Math.floor((lon - X) / l.dx), Math.floor((Y - lat) / l.dy)) || 0; }, { files: parts.length });
}

// Buildings: outlines from OpenStreetMap and, where that has gaps, from others, joined and published every month by the Overture Maps Foundation. h: height in metres with how it is known ('map', 'laser', 'picture').
// what: 'building' or 'building_part'
const WANT = ['bbox', 'geometry', 'height', 'min_height', 'num_floors', 'roof_shape', 'roof_height', 'roof_color', 'roof_material', 'facade_material', 'facade_color', 'class', 'subtype', 'names', 'sources', 'is_underground'], ONLY = { building: ['id'], building_part: ['id', 'building_id', 'roof_direction'] };
// sizeOnly: answers how many bytes the buildings take to download, without downloading them
export async function overture(net, G, half, say = () => {}, sizeOnly = false, what = 'building') {
  const json = { days: 1 }, root = await net.json('overture/catalog.json', 'https://stac.overturemaps.org/catalog.json', json), release = root.latest; if (!/^[\w.-]+$/.test(release)) throw new Error('The building service gave an unexpected answer.');
  const list = await net.json(`overture/${release}/${what === 'building' ? '' : what + '_'}collection.json`, `https://stac.overturemaps.org/${release}/buildings/${what}/collection.json`), items = list.links.filter(l => l.rel === 'item'), boxes = list.extent.spatial.bbox.slice(1), [w, s, e, n] = boxOf(G, half), touches = (a, b, c, d) => a < e && c > w && b < n && d > s, out = [], mark = what === 'building' ? '' : 'part_', size1 = { bytes: 0, rows: 0, all: 0 };
  for (const it of items.filter((_, i) => !boxes[i] || touches(...boxes[i]))) {
    const id = it.href.match(/(\d+)\.json$/)[1], info = await net.json(`overture/${release}/${mark}${id}.json`, it.href), url = info.assets.aws.href, key = `overture/${release}/${mark}${id}`, tail = await net.get(`${key}_end`, url, { range: [await sizeOf(net, key, url) - 8, await sizeOf(net, key, url)] }), size = await sizeOf(net, key, url);
    const part = async (a, b) => { const r = await net.get(`${key}_${a}_${b}`, url, { range: [a, b] }); return r.buffer.slice(r.byteOffset, r.byteOffset + r.length); }, foot = tail.readUInt32LE(0) + 8, end = await part(size - foot, size);
    const meta = await parquetMetadataAsync({ byteLength: size, slice: async (a, b = size) => end.slice(a - (size - foot), b - (size - foot)) }, { initialFetchSize: foot }), groups = []; let row = 0;
    for (const g of meta.row_groups) { const st = {}, rows = Number(g.num_rows); let a = 1e15, b = 0; for (const c of g.columns) { const m = c.meta_data, p = m.path_in_schema; if (p[0] === 'bbox') st[p[1]] = m.statistics; const f = Number(m.dictionary_page_offset || m.data_page_offset); a = Math.min(a, f); b = Math.max(b, f + Number(m.total_compressed_size)); } if (touches(st.xmin.min_value, st.ymin.min_value, st.xmax.max_value, st.ymax.max_value)) groups.push([row, row + rows, a, b]); row += rows; }
    if (sizeOnly) { for (const [p, q, a, b] of groups) { size1.rows += q - p; size1.all += b - a; if (!await net.has(`${key}_${a}_${b}`)) size1.bytes += b - a; } continue; }
    await net.each(groups, 4, async ([from, to, a, b]) => {
      const all = await part(a, b), file = { byteLength: size, slice: async (p, q = size) => p >= a && q <= b ? all.slice(p - a, q - a) : part(p, q) };
      for (const r of await parquetReadObjects({ file, metadata: meta, compressors, rowStart: from, rowEnd: to, columns: [...WANT.filter(c => what === 'building' || !['class', 'subtype'].includes(c)), ...ONLY[what]] })) {
        const bb = r.bbox; if (!touches(bb.xmin, bb.ymin, bb.xmax, bb.ymax) || r.is_underground || !r.geometry) continue; const by = r.sources?.find(q => q.property?.includes('height')), base = r.sources?.find(q => !q.property), how = !by ? 'map' : /lidar/i.test(by.dataset) ? 'laser' : 'picture', osm = /^([wr])(\d+)/.exec(base?.record_id || '');
        for (const poly of r.geometry.type === 'Polygon' ? [r.geometry.coordinates] : r.geometry.type === 'MultiPolygon' ? r.geometry.coordinates : []) { const p = poly[0].slice(0, -1).map(G.local); if (p.length < 3) continue; if (signedArea(p) < 0) p.reverse(); out.push({ p, gid: r.id, owner: r.building_id || '', turn: r.roof_direction ?? null, h: r.height > 1.8 ? r.height : 0, how, low: r.min_height || 0, floors: r.num_floors || 0, roof: r.roof_shape || '', roofHeight: r.roof_height || 0, roofColour: hex(r.roof_color), colour: hex(r.facade_color), material: r.facade_material || '', roofMaterial: r.roof_material || '', use: r.class || '', kind: r.subtype || '', name: r.names?.primary || '', osm: osm ? osm[1] + osm[2] : '', from: base?.dataset || '', size: Math.abs(signedArea(p)), mid: [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length] }); }
      }
    });
  }
  if (sizeOnly) return size1;
  if (what === 'building') say(`${out.length.toLocaleString('en')} mapped buildings (Overture Maps, ${release})`); return { list: out, release };
}
// Buildings and their parts, joined. A place can do without the parts.
export async function buildingsOf(net, G, half, say) {
  const [all, parts] = await Promise.all([overture(net, G, half, say), overture(net, G, half, say, false, 'building_part').catch(e => { if (e.offline) throw e; say(`The parts of large buildings could not be had. ${e.message}`, 'warning'); return { list: [] }; })]), j = joinParts(all.list, parts.list); if (j.count) say(`${j.count.toLocaleString('en')} buildings are mapped in parts (${parts.list.length.toLocaleString('en')} parts)`); return { ...all, ...j };
}
const hex = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c.toLowerCase() : undefined;
// A download of the first byte tells how long the file is
const sizes = new Map(); async function sizeOf(net, key, url) { if (!sizes.has(key)) sizes.set(key, net.size(`${key}_size`, url)); return sizes.get(key); }
