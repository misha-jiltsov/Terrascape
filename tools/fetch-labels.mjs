// Makes web/earth/places.json (names and borders for the Earth view) from Natural Earth, which is in the public domain.
// Run: node tools/fetch-labels.mjs
import fs from 'node:fs';
const get = async f => { const r = await fetch(`https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/${f}.geojson`); if (!r.ok) throw new Error(`${f}: ${r.status}`); return (await r.json()).features; };
const round = v => Math.round(v * 1000) / 1000;
const [cities, countries, lines] = await Promise.all([get('ne_10m_populated_places_simple'), get('ne_110m_admin_0_countries'), get('ne_50m_admin_0_boundary_lines_land')]);
// [name, country, latitude, longitude, importance (0 is highest), people]
const places = cities.map(({ properties: p }) => [p.name, p.adm0name, round(p.latitude), round(p.longitude), p.scalerank, p.pop_max]).sort((a, b) => a[4] - b[4] || b[5] - a[5]);
const nations = countries.map(({ properties: p }) => [p.NAME_LONG || p.NAME, round(p.LABEL_Y), round(p.LABEL_X), p.LABELRANK]).sort((a, b) => a[3] - b[3]);
// each border as longitude and latitude in hundredths of a degree
const borders = lines.flatMap(({ geometry: g }) => g.type === 'LineString' ? [g.coordinates] : g.coordinates).map(l => l.flatMap(([x, y]) => [Math.round(x * 100), Math.round(y * 100)]));
fs.mkdirSync('web/earth', { recursive: true }); fs.writeFileSync('web/earth/places.json', JSON.stringify({ source: 'Natural Earth, public domain', places, nations, borders }));
console.log(`${places.length} towns, ${nations.length} countries, ${borders.length} borders, ${(fs.statSync('web/earth/places.json').size / 1024).toFixed(0)} KB`);
