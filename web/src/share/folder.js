// Reads the folder of a place into a Map from file name to bytes, the form in which places are packed, cut and put together.
// get(name) -> bytes, or null when there is no such file. finest: without the coarser tiles, which an exported file does not hold
export async function readFolder(get, { finest = false } = {}) {
  const files = new Map(), dec = new TextDecoder(), take = async (names, must = false) => { await Promise.all(names.map(async n => { const b = await get(n); if (b) files.set(n, b); else if (must) throw new Error(`${n} is missing`); })); }, json = n => JSON.parse(dec.decode(files.get(n)));
  await take(['about.json', 'place.json'], true); const a = json('about.json'); await take(['details.json', 'air-fronts.json', 'fronts.json']);
  const land = async at => { await take([at + 'land.json', at + 'ground.bin', at + 'cover.bin', at + 'wet.bin'], true); const l = json(at + 'land.json'), names = Object.entries(l.tiles).flatMap(([t, v]) => [...(v & 1 && (!finest || t.startsWith(l.level + '-')) ? [`${at}tiles/${t}.bin`] : []), ...(v & 2 && (!finest || t.startsWith(l.picLevel + '-')) ? [`${at}tiles/${t}.jpg`] : [])]); for (let i = 0; i < names.length; i += 24) await take(names.slice(i, i + 24), true); };
  if (a.kind === 'land') await land(''); else { await take(['ground.bin', 'surface.bin', 'aerial.jpg', 'cars.json', 'far.json', 'far.bin', 'far.jpg'], true); await take(['built.bin', 'skyline.json', ...(a.light ? ['light.jpg'] : [])]); } if (a.town) { await take(['town/place.json'], true); await land('town/'); } if (a.ring) await land('land/'); return files;
}
