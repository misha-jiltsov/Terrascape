// A name for a place from what stands in its middle, so that two places in one city can be told apart. OpenStreetMap's Nominatim is asked twice for each spot (see desktop/tiles.js).
const KNOWN = { leisure: /./, tourism: /^(museum|attraction|gallery|zoo|theme_park|viewpoint|artwork)$/, historic: /./, railway: /^(station|halt)$/, natural: /./, place: /^(square|island)$/, amenity: /^(university|hospital|college|school|place_of_worship|theatre|townhall|marketplace|library|arts_centre|courthouse)$/ };
// Names that nobody typed: the ones the app gives on its own
export const isPlain = name => /^(Place near |New place)/.test(name);
// a: { name, category, type, address }. taken: names that other places have
export function nameOf(a, taken = []) {
  const d = a.address || {}, area = d.neighbourhood || d.quarter || d.suburb || d.village || d.hamlet || d.town || d.city_district || d.city || d.municipality || d.county || '', wide = [d.suburb, d.city_district, d.borough, d.town, d.city].filter(v => v && v !== area), mark = a.name && KNOWN[a.category]?.test(a.type) ? a.name : '', road = d.road || d.pedestrian || d.footway || '';
  const tries = [mark && area && mark !== area && `${mark}, ${area}`, mark, area && road && `${area}, ${road}`, area && wide[0] && `${area}, ${wide[0]}`, area, road].filter(Boolean), used = new Set(taken.map(t => t.toLowerCase())), free = tries.find(t => !used.has(t.toLowerCase())); if (free) return free.slice(0, 60);
  if (!tries.length) return ''; for (let n = 2; ; n++) if (!used.has(`${tries[0]} ${n}`.toLowerCase())) return `${tries[0]} ${n}`.slice(0, 60);
}
const ask = async (lat, lon, zoom) => { const r = await fetch(`/where?zoom=${zoom}&lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`), a = await r.json(); if (!r.ok) throw new Error(a.error || 'The search service did not answer.'); return a; };
// Two questions: what stands there, and in which part of town. The address of a street alone often names the district next door.
export async function nameAt(lat, lon, taken) { const a = await ask(lat, lon, 17), b = await ask(lat, lon, 14), part = b.name && b.name.length < 32 ? b.name : ''; return nameOf({ ...a, address: { ...a.address, ...(part ? { neighbourhood: part } : {}) } }, taken); }
