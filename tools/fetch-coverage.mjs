// Makes web/coverage/*.json: where each kind of data exists, taken from the providers' own indexes. Nothing is drawn by hand or guessed.
// Run: node tools/fetch-coverage.mjs [source ...]     The raw indexes (about 150 MB) are kept in data/coverage; delete them there to fetch them again.
// Every output file is { made, from: [addresses], raw: bytes downloaded, classes: [{ facts }], shapes: [[class, ring, ring ...] ...] }.
// A ring is a list of longitude, latitude differences in steps of 1/10000 degree (about 11 m), and holes are rings inside rings.
import fs from 'node:fs';
import zlib from 'node:zlib';

const RAW = 'data/coverage', OUT = 'web/coverage', STEP = 1e4, AGENT = { 'user-agent': 'globe-viewer/0.9' }, want = process.argv.slice(2);
fs.mkdirSync(RAW, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
const pause = ms => new Promise(r => setTimeout(r, ms)); let bytes = 0, addresses = [];

async function get(name, url, check = () => true) {
  const f = `${RAW}/${name}`; if (!addresses.some(a => a === url.split('?')[0])) addresses.push(url.split('?')[0]);
  if (!fs.existsSync(f)) for (let n = 0; ; n++) { try { const r = await fetch(url, { headers: AGENT, signal: AbortSignal.timeout(180000) }); if (!r.ok) throw new Error(`answered ${r.status}`); const b = Buffer.from(await r.arrayBuffer()); if (!check(b)) throw new Error('unexpected answer'); fs.writeFileSync(f + '.part', b); fs.renameSync(f + '.part', f); break; } catch (e) { if (n === 4) throw new Error(`${name}: ${e.message}`); await pause(2000 * 2 ** n); } }
  const b = fs.readFileSync(f); bytes += b.length; return b;
}
const getJson = async (name, url) => JSON.parse(await get(name, url, b => b[0] === 123 && !b.subarray(0, 200).includes('"error"')));
const pages = async (name, url, size, total) => { const out = []; for (let i = 0; i < total; i += size) { const j = await getJson(`${name}-${i}.json`, url(i)); out.push(...j.features); process.stdout.write(`\r${name}: ${out.length} of ${total}   `); } console.log(); if (out.length !== total) throw new Error(`${name}: got ${out.length} of ${total}`); return out; };

// ---------- shapes
const polygons = g => g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
// Leaves out points that move the line by less than 'most' degrees (Douglas-Peucker)
function thin(ring, most) {
  const n = ring.length, keep = new Uint8Array(n), far = Math.floor(n / 2), jobs = [[0, far], [far, n - 1]]; keep[0] = keep[far] = keep[n - 1] = 1;
  while (jobs.length) { const [a, b] = jobs.pop(), [ax, ay] = ring[a], dx = ring[b][0] - ax, dy = ring[b][1] - ay, l = Math.hypot(dx, dy) || 1e-12; let at = -1, top = most; for (let i = a + 1; i < b; i++) { const d = Math.hypot(dx, dy) < 1e-12 ? Math.hypot(ring[i][0] - ax, ring[i][1] - ay) : Math.abs((ring[i][0] - ax) * dy - (ring[i][1] - ay) * dx) / l; if (d > top) { top = d; at = i; } } if (at > 0) { keep[at] = 1; jobs.push([a, at], [at, b]); } }
  return ring.filter((_, i) => keep[i]);
}
const pack = ring => { const out = []; let x = 0, y = 0; for (const p of ring) { const X = Math.round(p[0] * STEP), Y = Math.round(p[1] * STEP); if (out.length && X === x && Y === y) continue; out.push(X - x, Y - y); x = X; y = Y; } return out; };
const shape = (c, rings, most = 0) => { const r = rings.map(q => pack(most ? thin(q, most) : q)).filter(q => q.length >= 8); return r.length ? [c, ...r] : null; };
// The outline of a set of grid cells, as rings of corner points. Cells are 'column,row' numbers; rows count upwards. Cells that touch only at a corner stay apart.
function outline(cells) {
  const W = 1 << 22, has = (x, y) => cells.has(y * W + x), edges = new Map(), add = (x, y, X, Y) => { const k = y * W + x; if (edges.has(k)) edges.get(k).push([X, Y]); else edges.set(k, [[X, Y]]); };
  for (const k of cells) { const y = Math.floor(k / W), x = k - y * W; if (!has(x, y - 1)) add(x, y, x + 1, y); if (!has(x + 1, y)) add(x + 1, y, x + 1, y + 1); if (!has(x, y + 1)) add(x + 1, y + 1, x, y + 1); if (!has(x - 1, y)) add(x, y + 1, x, y); }
  const rings = []; for (const [k, list] of edges) while (list.length) {
    const sy = Math.floor(k / W), sx = k - sy * W, ring = [[sx, sy]]; let [x, y] = list.pop(), dx = x - sx, dy = y - sy;
    while (x !== sx || y !== sy) { const e = edges.get(y * W + x); let i = 0; if (e.length > 1) i = Math.max(0, e.findIndex(([X, Y]) => X - x === -dy && Y - y === dx)); const [X, Y] = e.splice(i, 1)[0]; if (X - x !== dx || Y - y !== dy) ring.push([x, y]); dx = X - x; dy = Y - y; x = X; y = Y; }
    ring.push([sx, sy]); rings.push(ring);
  }
  return rings;
}
const cell = (x, y) => y * (1 << 22) + x;
// Lines along a national grid are curves on the globe: put a point at least every 'n' cells
const bend = (ring, n) => ring.flatMap(([x, y], i) => { if (!i) return [[x, y]]; const [a, b] = ring[i - 1], m = Math.max(1, Math.ceil(Math.max(Math.abs(x - a), Math.abs(y - b)) / n)); return Array.from({ length: m }, (_, k) => [a + (x - a) * (k + 1) / m, b + (y - b) * (k + 1) / m]); });
const area = rings => { let s = 0; for (const [i, r] of rings.entries()) { let a = 0, m = 0; for (let k = 1; k < r.length; k++) { a += r[k - 1][0] * r[k][1] - r[k][0] * r[k - 1][1]; m += r[k][1]; } s += (i ? -1 : 1) * Math.abs(a) / 2 * 111320 ** 2 * Math.cos(m / r.length * Math.PI / 180); } return s; };
function write(name, classes, shapes) {
  const text = JSON.stringify({ made: new Date().toISOString().slice(0, 10), from: addresses, raw: bytes, classes, shapes: shapes.filter(Boolean) }); fs.writeFileSync(`${OUT}/${name}.json`, text);
  let n = 0; for (const s of shapes) if (s) for (const r of s.slice(1)) n += r.length / 2; console.log(`${name}: ${classes.length} classes, ${shapes.length} shapes, ${n} points, ${(text.length / 1024).toFixed(0)} KB, ${(zlib.gzipSync(text).length / 1024).toFixed(0)} KB zipped, from ${(bytes / 1e6).toFixed(1)} MB`);
}

// ---------- national grids back to degrees
function lambert93(x, y) { const n = .7256077650532670, C = 11754255.4261, xs = 700000, ys = 12655612.0499, e = .08181919104281579, dx = x - xs, dy = y - ys, g = Math.atan(-dx / dy), L = -Math.log(Math.hypot(dx, dy) / C) / n; let p = 2 * Math.atan(Math.exp(L)) - Math.PI / 2; for (let i = 0; i < 8; i++) { const s = e * Math.sin(p); p = 2 * Math.atan(((1 + s) / (1 - s)) ** (e / 2) * Math.exp(L)) - Math.PI / 2; } return [(g / n) * 180 / Math.PI + 3, p * 180 / Math.PI]; }
function dutch(x, y) { // the usual series for the Dutch grid, good to about a metre
  const a = (x - 155000) / 1e5, b = (y - 463000) / 1e5, K = [[0, 1, 3235.65389], [2, 0, -32.58297], [0, 2, -.2475], [2, 1, -.84978], [0, 3, -.0655], [2, 2, -.01709], [1, 0, -.00738], [4, 0, .0053], [2, 3, -.00039], [4, 1, .00033], [1, 1, -.00012]], L = [[1, 0, 5260.52916], [1, 1, 105.94684], [1, 2, 2.45656], [3, 0, -.81885], [1, 3, .05594], [3, 1, -.05607], [0, 1, .01199], [3, 2, -.00256], [1, 4, .00128], [0, 2, .00022], [2, 0, -.00022], [5, 0, .00026]], f = t => t.reduce((s, [p, q, k]) => s + k * a ** p * b ** q, 0) / 3600;
  return [5.38720621 + f(L), 52.1551744 + f(K)];
}

const USGS = 'https://index.nationalmap.gov/arcgis/rest/services';
const make = {
  async lidar() {
    const F = (await getJson('usgs-lidar.geojson', 'https://raw.githubusercontent.com/hobu/usgs-lidar/master/boundaries/resources.geojson')).features;
    const U = new Map(); for (let i = 0; ; i += 2000) { const j = await getJson(`usgs-workunits-${i}.json`, `${USGS}/3DEPElevationIndex/MapServer/24/query?where=1%3D1&outFields=workunit,project,ql,collect_start,collect_end,lpc_category&returnGeometry=false&orderByFields=OBJECTID&resultRecordCount=2000&resultOffset=${i}&f=json`); for (const { attributes: a } of j.features) { const k = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, ''); U.set(k(a.workunit), a); if (!U.has(k(a.project))) U.set(k(a.project), a); } if (j.features.length < 2000) break; }
    let matched = 0; const classes = [], shapes = [];
    for (const { properties: p, geometry } of F) {
      const P = polygons(geometry), m2 = P.reduce((s, r) => s + area(r), 0); if (!m2) continue; const u = U.get(p.name.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^usgslpc/, '').replace(/las20\d\d$/, '')), year = u?.collect_end ? new Date(u.collect_end).getUTCFullYear() : +(p.name.match(/(?:19|20)\d\d/g) || []).at(-1) || (+(p.name.match(/_[A-D](\d\d)$/) || [])[1] + 2000) || null; if (u) matched++;
      classes.push({ name: p.name.replace(/^USGS_LPC_/, '').replace(/_LAS_20\d\d$/, ''), id: p.name, points: p.count, density: +(p.count / m2).toPrecision(2), year, ...(u?.ql && /^QL/.test(u.ql) ? { ql: u.ql } : {}) }); for (const r of P) shapes.push(shape(classes.length - 1, r, .0003));
    }
    console.log(`lidar: ${matched} of ${F.length} found in the USGS project list`); write('us-lidar', classes, shapes);
  },
  async naip() {
    const q = `${USGS}/USGSNAIPImageryIndex/MapServer/0/query?where=1%3D1`, total = (await getJson('naip-count.json', `${q}&returnCountOnly=true&f=json`)).count;
    const F = await pages('naip', i => `${q}&outFields=Name,State,Year,resolution_value&returnGeometry=false&orderByFields=OBJECTID&resultRecordCount=2000&resultOffset=${i}&f=json`, 2000, total);
    // A photo covers a quarter of a 1:24,000 map sheet. Its name says which: m_3712230_sw is latitude 37, longitude 122, sheet 30 of 64, south-west quarter.
    const best = new Map(); let odd = 0; for (const { attributes: a } of F) { const m = a.Name.match(/^[a-z]_(\d\d)(\d\d\d)(\d\d)_(ne|nw|se|sw)_/i); if (!m) { odd++; continue; } const k = +m[3] - 1, x = (180 - m[2] - 1) * 16 + (k % 8) * 2 + (m[4][1] === 'e' ? 1 : 0), y = (+m[1] + 1) * 16 - Math.floor(k / 8) * 2 - (m[4][0] === 'n' ? 1 : 2), c = cell(x, y), old = best.get(c), res = a.resolution_value || null; if (!old || (res || 9) < (old.res || 9) || (res === old.res && a.Year > old.year)) best.set(c, { res, year: a.Year }); }
    const groups = new Map(); for (const [c, v] of best) { const k = `${v.res}/${v.year}`; if (!groups.has(k)) groups.set(k, { v, cells: new Set() }); groups.get(k).cells.add(c); } console.log(`naip: ${best.size} quarter sheets, ${odd} names not understood`);
    const classes = [], shapes = []; for (const { v, cells } of groups.values()) { classes.push({ ...v, photos: cells.size }); shapes.push(shape(classes.length - 1, outline(cells).map(r => r.map(([x, y]) => [x / 16 - 180, y / 16])))); } write('us-aerial', classes, shapes);
  },
  async copernicus() {
    const read = async (n, u) => new Set((await get(n, u)).toString().split(/\s+/).map(s => s.match(/_([NS])(\d\d)_00_([EW])(\d\d\d)_00_DEM/)).filter(Boolean).map(m => cell((m[3] === 'E' ? +m[4] : -m[4]) + 180, (m[1] === 'N' ? +m[2] : -m[2]) + 90))), a = await read('glo30.txt', 'https://copernicus-dem-30m.s3.amazonaws.com/tileList.txt'), b = await read('glo90.txt', 'https://copernicus-dem-90m.s3.amazonaws.com/tileList.txt');
    const coarse = new Set([...b].filter(c => !a.has(c))); console.log(`copernicus: ${a.size} squares at 30 m, ${coarse.size} only at 90 m`); write('copernicus', [{ res: 30, squares: a.size }, { res: 90, squares: coarse.size }], [a, coarse].map((s, i) => shape(i, outline(s).map(r => r.map(([x, y]) => [x - 180, y - 90])))));
  },
  async worldcover() {
    const F = (await getJson('worldcover.geojson', 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/esa_worldcover_grid.geojson')).features, cells = new Set(F.map(f => { const m = f.properties.ll_tile.match(/([NS])(\d\d)([EW])(\d\d\d)/); return cell(((m[3] === 'E' ? +m[4] : -m[4]) + 180) / 3, ((m[1] === 'N' ? +m[2] : -m[2]) + 90) / 3); })); write('worldcover', [{ res: 10, squares: cells.size }], [shape(0, outline(cells).map(r => r.map(([x, y]) => [x * 3 - 180, y * 3 - 90])))]);
  },
  async terrain() {
    // 38,000 outlines with a million points. Only the kind of survey matters here, so they are merged on a grid of 1/20 degree (about 5 km).
    const F = JSON.parse(zlib.gunzipSync(await get('terrain-footprints.geojson.gz', 'https://s3.amazonaws.com/elevation-tiles-prod/docs/footprints.geojson.gz'))).features, N = 20, at = new Map();
    for (const { properties: p, geometry } of F) {
      if (p.source === 'etopo1') continue; const res = +p.resolution.toPrecision(2), k = `${p.source}/${res}`; if (!at.has(k)) at.set(k, { facts: { source: p.source, res, files: 0 }, cells: new Set() }); const { facts, cells } = at.get(k); facts.files++;
      for (const rings of polygons(geometry)) { let low = 90, high = -90; for (const [, y] of rings[0]) { low = Math.min(low, y); high = Math.max(high, y); } for (let r = Math.ceil((low + 90) * N - .5); r <= (high + 90) * N - .5; r++) { const y = (r + .5) / N - 90, hits = []; for (const q of rings) for (let i = 1; i < q.length; i++) { const [a, b] = q[i - 1], [c, d] = q[i]; if ((b > y) !== (d > y)) hits.push(a + (y - b) / (d - b) * (c - a)); } hits.sort((a, b) => a - b); for (let i = 0; i + 1 < hits.length; i += 2) for (let c = Math.ceil((hits[i] + 180) * N - .5); c <= (hits[i + 1] + 180) * N - .5; c++) cells.add(cell(c, r)); } }
    }
    const all = [...at.values()].filter(v => v.cells.size); write('terrain', all.map(v => v.facts), all.map((v, i) => shape(i, outline(v.cells).map(r => r.map(([x, y]) => [x / N - 180, y / N - 90])))));
  },
  async france() {
    const q = 'https://data.geopf.fr/wfs/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=IGNF_LIDAR-HD_METADONNEE:metadata&CQL_FILTER=' + encodeURIComponent("url_npl LIKE '%LHD_FXX%'"), total = +(await get('france-count.xml', q + '&resultType=hits')).toString().match(/numberMatched="(\d+)"/)[1];
    const F = await pages('france', i => `${q}&outputFormat=application/json&propertyName=coordonnees_nw,date_fin_acquisition,nombre_points&sortBy=coordonnees_nw&count=5000&startIndex=${i}`, 5000, total), best = new Map(), counts = [], per = {}, middle = a => a.sort((x, y) => x - y)[a.length >> 1];
    for (const { properties: p } of F) { const m = p.coordonnees_nw.match(/^(\d{4})-(\d{4})$/); if (!m) continue; counts.push(p.nombre_points); const c = cell(+m[1], m[2] - 1), y = +(p.date_fin_acquisition || '').slice(0, 4) || null; if (!best.has(c) || y > best.get(c)) best.set(c, y); (per[y] ||= []).push(p.nombre_points); }
    counts.sort((a, b) => a - b); console.log('france: squares', best.size, 'points per square, middle value', counts[counts.length >> 1]); const years = [...new Set(best.values())].sort(); write('fr-lidar', years.map(year => ({ year, density: Math.round(middle(per[year]) / 1e6), squares: [...best.values()].filter(v => v === year).length })), years.map((year, i) => shape(i, outline(new Set([...best].filter(([, v]) => v === year).map(([c]) => c))).map(r => bend(r, 10).map(([x, y]) => lambert93(x * 1000, y * 1000))))));
  },
  async netherlands() {
    const F = (await getJson('ahn.json', 'https://service.pdok.nl/rws/actueel-hoogtebestand-nederland/atom/downloads/dsm_05m/kaartbladindex.json')).features, cells = new Set(F.map(f => { const c = f.geometry.coordinates[0]; return cell(Math.min(...c.map(p => p[0])) / 5000, Math.min(...c.map(p => p[1])) / 6250); })); write('nl-lidar', [{ sheets: F.length }], [shape(0, outline(cells).map(r => bend(r, 2).map(([x, y]) => dutch(x * 5000, y * 6250))))]);
  },
  async switzerland() { // swissSURFACE3D covers the whole country and Liechtenstein; its catalogue lists some 60,000 files, so the border stands in for them
    const F = (await getJson('countries.geojson', 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson')).features.filter(f => ['CHE', 'LIE'].includes(f.properties.ADM0_A3)); if (F.length !== 2) throw new Error('switzerland: border not found');
    write('ch-lidar', [{ countries: 2 }], F.flatMap(f => polygons(f.geometry).map(r => shape(0, r, .001))));
  },
  async borders() { // pipeline/borders.json: the countries and states whose own data the builder reads, so it can tell which applies at a spot (Natural Earth, public domain)
    const C = (await getJson('countries.geojson', 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson')).features, S = (await getJson('states.geojson', 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson')).features, areas = {}, put = (k, f) => (areas[k] ||= []).push(...polygons(f.geometry).map(r => r.map(q => thin(q, .002).map(([x, y]) => [+x.toFixed(4), +y.toFixed(4)]))));
    for (const f of C) { const a = { NLD: 'NL', CHE: 'CH', LIE: 'CH', BEL: 'BE', LUX: 'LU', FRA: 'FR', DEU: 'DE', GBR: 'GB' }[f.properties.ADM0_A3]; if (a) put(a, f); }
    for (const f of S) { const p = f.properties; if (p.adm0_a3 === 'DEU') put(p.iso_3166_2, f); if (p.adm0_a3 === 'BEL') put(p.region === 'Flemish' ? 'BE-VLG' : p.region === 'Walloon' ? 'BE-WAL' : 'BE-BRU', f); }
    fs.writeFileSync('pipeline/borders.json', JSON.stringify({ made: new Date().toISOString().slice(0, 10), from: 'Natural Earth 1:10m countries and states, public domain', areas })); console.log('borders:', Object.keys(areas).join(' '), (fs.statSync('pipeline/borders.json').size / 1e3).toFixed(0), 'KB');
  },
  async nrw() { // the state's laser grids cover all of it: its border, from Natural Earth
    const F = (await getJson('states.geojson', 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson')).features.filter(f => f.properties.iso_3166_2 === 'DE-NW'); if (F.length !== 1) throw new Error('nrw: border not found');
    write('de-nw-lidar', [{ states: 1 }], F.flatMap(f => polygons(f.geometry).map(r => shape(0, r, .001))));
  },
  async flanders() { // DHMV II covers Flanders and Brussels: their borders, from Natural Earth
    const F = (await getJson('states.geojson', 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson')).features.filter(f => f.properties.adm0_a3 === 'BEL' && /Flemish|Capital/.test(f.properties.region)); if (!F.length) throw new Error('flanders: border not found');
    write('vl-lidar', [{ provinces: F.length }], F.flatMap(f => polygons(f.geometry).map(r => shape(0, r, .001))));
  },
  async england() { // sheets of 5 km, cut to the surveyed part
    const q = 'https://environment.data.gov.uk/spatialdata/survey-index-files/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=dataset-9f0fa3fc-a860-4729-adc9-47fe53f658d0:National_LIDAR_Programme_Index_Catalogue', total = +(await get('england-count.xml', q + '&resultType=hits')).toString().match(/numberMatched="(\d+)"/)[1];
    const F = await pages('england', i => `${q}&outputFormat=application/json&srsName=EPSG:4326&count=1000&startIndex=${i}`, 1000, total), yearOf = p => +(String(p.year || p.ed_flown || p.sd_flown).match(/20\d\d/) || [])[0] || null, years = [...new Set(F.map(f => yearOf(f.properties)))].sort(); console.log('england fields', F[0].properties);
    write('en-lidar', years.map(year => ({ year, sheets: F.filter(f => yearOf(f.properties) === year).length })), F.flatMap(f => polygons(f.geometry).map(r => shape(years.indexOf(yearOf(f.properties)), r.filter((q, i) => !i || q.length > 8), .001))));
  },
  async land() { // the coast, to keep one-degree squares from colouring the open sea
    const F = (await getJson('land.geojson', 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_land.geojson')).features, small = r => Math.max(...r[0].map(v => v[0])) - Math.min(...r[0].map(v => v[0])) < .03; write('land', [{}], F.flatMap(f => polygons(f.geometry)).filter(r => !small(r)).map(r => shape(0, r.filter((q, i) => !i || !small([q])), .012)));
  },
};
for (const [k, f] of Object.entries(make)) if (!want.length || want.includes(k)) { bytes = 0; addresses = []; await f(); }
