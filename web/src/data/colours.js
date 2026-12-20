// The map often gives a building's colour as a plain word: "red" walls, a "black" roof. Map tools turn that word into the purest red or black there is.
// A person who writes "red" about a house in London means brick, and "black" means slate, so a word becomes the colour such buildings usually have.
// Colours that somebody measured or picked by eye, such as #d4ceb0, are left as they are.
const WORDS = { // word: [what map tools make of it, walls, roofs]
  black: ['000000', '3b3c40', '4a4c50'], white: ['ffffff', 'e9e5da', 'c8c6bf'], red: ['ff0000', '94583f', '95533c'], maroon: ['800000 b03060', '7d4a3a', '7a4637'], brown: ['a52a2a 8b4513', '8a6650', '76574a'],
  yellow: ['ffff00', 'bda577', 'b39c72'], gold: ['ffd700', 'c4a76c', 'b39a66'], orange: ['ffa500', 'b5805a', 'ab6b48'], 'dark grey': ['a9a9a9 696969', '8b8984', '67686a'], grey: ['808080 bebebe', '9d9a93', '717273'], 'light grey': ['d3d3d3', 'c6c3bb', 'a3a29d'],
  'slate grey': ['778899 708090 2f4f4f', '8e9192', '5f656b'], silver: ['c0c0c0', 'b4b3ae', '9c9d9c'], green: ['008000 00ff00', '74866c', '66785f'], 'dark green': ['006400', '50604d', '4d5c4a'], blue: ['0000ff', '70869c', '5f7183'], 'light blue': ['add8e6 87ceeb', 'b4c4cb', '93a3aa'], navy: ['000080', '444f63', '454d5a'],
  beige: ['f5f5dc', 'e0d7c0', 'c9bea5'], tan: ['d2b48c', 'c8b08c', 'b09a7a'], cream: ['fffdd0', 'e8dfc6', 'cfc6ad'], pink: ['ffc0cb', 'd7b6ac', 'b8958a'], purple: ['800080', '7a6475', '655864'],
};
const BY = new Map(); for (const [word, [pure, wall, roof]] of Object.entries(WORDS)) for (const p of pure.split(' ')) BY.set(p, { word, wall, roof });
const NAMES = { gray: 'grey', darkgray: 'dark grey', darkgrey: 'dark grey', lightgray: 'light grey', lightgrey: 'light grey', slategray: 'slate grey', slategrey: 'slate grey', darkgreen: 'dark green', lightblue: 'light blue', brick: 'red', darkred: 'maroon', lightbrown: 'tan', 'light brown': 'tan', darkbrown: 'brown', 'dark brown': 'brown', sand: 'tan', ivory: 'cream', creme: 'cream', 'dark gray': 'dark grey', 'light gray': 'light grey' };
const rgb = t => [0, 2, 4].map(i => parseInt(t.slice(i, i + 2), 16)), text = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

// Answers { colour, word }. word is missing when the map holds a real colour. turn: 0 to 1, differs from house to house, so that a street is not one flat colour
export function readColour(t, part, turn = .5) {
  const said = String(t || '').trim().toLowerCase().replace(/_/g, ' '), by = WORDS[said] ? said : NAMES[said], vary = c => text(rgb(c).map(v => v * (.93 + .14 * turn)));
  if (by) return { colour: vary(WORDS[by][part === 'wall' ? 1 : 2]), word: said };
  const m = /^#?([0-9a-f]{6})$/i.exec(t || ''); if (!m) return { colour: t }; const key = m[1].toLowerCase(), known = BY.get(key); if (known) return { colour: vary(known[part]), word: known.word };
  const c = rgb(key), hi = Math.max(...c), lo = Math.min(...c); if (hi < 90 || (hi - lo) / hi < .8) return { colour: '#' + key }; const mid = c.reduce((a, b) => a + b) / 3; return { colour: text(c.map(v => (mid + (v - mid) * .45) * .85)), word: 'a bright colour' }; // no wall is as bright as paint on a screen
}
// Reads the colour words of all houses of a place once
export function readColours(houses) {
  for (const h of houses) { const turn = Math.abs(Math.sin(h.id * 12.9898) * 43758.5453) % 1, w = readColour(h.colour, 'wall', turn), r = readColour(h.roofColour, 'roof', 1 - turn); if (w.word) { h.colour = w.colour; h.colourWord = w.word; } if (r.word) { h.roofColour = r.colour; h.roofColourWord = r.word; } }
}
// One pixel of a satellite picture is 10 m wide: it mixes a roof with the trees and the street beside it. Such a colour says nothing about one house, so the usual roof of the region is drawn and marked as invented.
// A tree keeps a little of it, because a whole clump can be lighter or darker.
export function blurred(D) {
  for (const h of D.houses) delete h.rc; for (const t of D.trees) { const sum = t.c[0] + t.c[1] + t.c[2] || 1, bright = Math.max(.85, Math.min(1.15, sum / 255)); t.c = [112, 128, 88].map((v, i) => Math.round(v * bright * .75 + t.c[i] / sum * 328 * .25)); }
}
// A sharp picture from above shows every roof, but with the tint of the haze that day. Haze makes things blue: where the middle colour of all roofs is bluish, that one is taken as grey, and what is left is toned down, because a little of the trees and walls beside a roof is always mixed in.
// Where the map gives a roof a clear colour and the picture clearly shows a grey one, the picture is right.
export function balanceRoofs(houses) {
  const seen = houses.filter(h => h.rc && !h.part); if (seen.length < 12) return 0; const mid = a => a.sort((p, q) => p - q)[a.length >> 1], r = mid(seen.map(h => h.rc[0] / (h.rc[1] || 1))), b = mid(seen.map(h => h.rc[2] / (h.rc[1] || 1))); let n = 0;
  if (r > .99 || b < 1.01) return 0; // a town of red tiles has a warm middle colour, and that is real
  for (const h of seen) { const c = [h.rc[0] / r, h.rc[1], h.rc[2] / b], m = (c[0] + c[1] + c[2]) / 3, far = (Math.max(...c) - Math.min(...c)) / (m || 1); h.rc = c.map(v => Math.round(Math.max(0, Math.min(255, m + (v - m) * .5)))); if (/^#/.test(h.roofColour || '') && far < .12) { const t = rgb(h.roofColour.slice(1)), hi = Math.max(...t); if (hi && (hi - Math.min(...t)) / hi > .2) { h.roofTold = h.roofColour; h.roofColour = h.roofColourWord = undefined; n++; } } }
  return n;
}
