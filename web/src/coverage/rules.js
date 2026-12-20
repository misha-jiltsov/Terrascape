// What can be built where, from what the indexes say exists there. These rules are the only place where a tier is decided; docs/data-sources.md explains them.
//   scan    points per square metre of the best laser scan here (0: none, .1: there is one, but its density is not listed)
//   photo   metres per pixel of the best aerial photo listed here (0: none, or the index does not say how sharp)
//   heights metres per point of the best world-wide height model here (0: none)
//   picture true when 10 m satellite pictures of this land exist
export const DENSE = 2, SHARP = 1;
export const TIERS = [
  { id: 'none', name: 'Nothing listed', text: 'None of these indexes lists data here', color: [120, 120, 130] },
  { id: 'low', name: 'Low', text: 'Coarse heights only, or no satellite picture', color: [226, 92, 120] },
  { id: 'medium', name: 'Medium', text: '30 m heights and 10 m pictures: terrain, with buildings only from a street map', color: [150, 205, 255] },
  { id: 'good', name: 'Good', text: 'Laser scan, but thin, of unlisted density, or without a listed sharp photo', color: [226, 178, 60] },
  { id: 'high', name: 'High', text: 'Laser scan (2 or more points per m²) and sharp aerial photos, as for Alamo Square', color: [66, 196, 122] },
];
export function tierOf({ scan = 0, photo = 0, heights = 0, picture = false }) {
  if (scan >= DENSE && photo > 0 && photo <= SHARP) return 4; if (scan > 0) return 3; if (heights > 0 && heights <= 30 && picture) return 2; return heights > 0 || picture ? 1 : 0;
}
