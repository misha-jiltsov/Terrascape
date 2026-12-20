// Loads the coverage indexes and paints them into map tiles, away from the main thread. Also answers "what is there at this spot".
import { PROVIDERS, byId } from './providers/index.js';
import { TIERS, tierOf, DENSE, SHARP } from './rules.js';

const S = 256, P = S + 2, STEP = 1e4, sets = new Map(); // one extra pixel on each side, so that edge lines continue from tile to tile
const pad = new OffscreenCanvas(P, P), g = pad.getContext('2d', { willReadFrequently: true });
const mercY = lat => { const s = Math.sin(Math.max(-85.06, Math.min(85.06, lat)) * Math.PI / 180); return .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };

// ---------- loading
// Each ring becomes a list of x, y on the square world map (0 to 1) with the box around it
function unpack(j) {
  return { made: j.made, raw: j.raw, classes: j.classes, shapes: j.shapes.map(([c, ...rings]) => {
    let box = null; const list = rings.map(r => { const a = new Float64Array(r.length); let x = 0, y = 0, b = [9, 9, -9, -9]; for (let i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; const X = a[i] = (x / STEP + 180) / 360, Y = a[i + 1] = mercY(y / STEP); if (X < b[0]) b[0] = X; if (X > b[2]) b[2] = X; if (Y < b[1]) b[1] = Y; if (Y > b[3]) b[3] = Y; } box ||= b; box = [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])]; a.box = b; return a; });
    return { c, rings: list, box };
  }) };
}
function load(id, file) {
  if (!sets.has(id)) sets.set(id, (async () => {
    const t = performance.now(), r = await fetch(new URL(`../../coverage/${file}`, import.meta.url)); if (!r.ok) throw new Error(`coverage/${file} could not be loaded (${r.status})`); const text = await r.text(), fetched = performance.now(), set = unpack(JSON.parse(text));
    postMessage({ loaded: id, bytes: text.length, made: set.made, raw: set.raw, footprints: set.shapes.length, fetch: fetched - t, read: performance.now() - fetched }); return set;
  })().catch(e => { sets.delete(id); postMessage({ loaded: id, error: e.message }); throw e; }));
  return sets.get(id);
}

// ---------- painting
// Adds a ring to the path. Points closer than half a pixel are left out, and so are stretches that run along outside the tile.
function trace(a, k, ox, oy) {
  let px = 1e9, py = 1e9, side = 0, held = null;
  for (let i = 0; i < a.length; i += 2) {
    const x = a[i] * k - ox, y = a[i + 1] * k - oy, s = (x < -4 ? 1 : x > P + 4 ? 2 : 0) | (y < -4 ? 4 : y > P + 4 ? 8 : 0);
    if (i && s & side) { held = [x, y]; side = s & side; continue; }
    if (held) { g.lineTo(held[0], held[1]); px = held[0]; py = held[1]; held = null; } side = s;
    if (!i) g.moveTo(x, y); else if (Math.abs(x - px) < .5 && Math.abs(y - py) < .5) continue; else g.lineTo(x, y); px = x; py = y;
  }
  g.closePath();
}
// Which pixels of a tile are inside the footprints that pass the test. swell: widens them by so many pixels.
function mask(set, z, x, y, test, swell = 0) {
  const n = 2 ** z, k = n * S, ox = x * S - 1, oy = y * S - 1, b = [(ox - 2 - swell) / k, (oy - 2 - swell) / k, (ox + P + 2 + swell) / k, (oy + P + 2 + swell) / k]; g.clearRect(0, 0, P, P); let any = false;
  for (const s of set.shapes) { if (s.box[0] > b[2] || s.box[2] < b[0] || s.box[1] > b[3] || s.box[3] < b[1] || (test && !test(set.classes[s.c]))) continue; g.beginPath(); for (const r of s.rings) if (r.box[0] <= b[2] && r.box[2] >= b[0] && r.box[1] <= b[3] && r.box[3] >= b[1]) trace(r, k, ox, oy); g.fill('evenodd'); if (swell) { g.lineWidth = swell * 2; g.lineJoin = 'round'; g.stroke(); } any = true; }
  const out = new Uint8Array(P * P); if (any) { const d = g.getImageData(0, 0, P, P).data; for (let i = 0; i < out.length; i++) out[i] = d[i * 4 + 3] > 127 ? 1 : 0; } return out;
}
// The world's coastlines are drawn generously, 1.5 km too wide, because they are less exact than the scans
const coast = (z, x, y) => mask(sets.land.ready, z, x, y, null, Math.max(.7, 1500 / (40075017 / 2 ** z / S)));

// The tier of every pixel. 255 is open sea.
function tiers(z, x, y) {
  const of = {}, at = (key, ids, test) => { const m = new Uint8Array(P * P); for (const p of ids) { const q = mask(sets[p.id].ready, z, x, y, f => test(p.gives(f))); for (let i = 0; i < m.length; i++) m[i] |= q[i]; } of[key] = m; }, gives = k => PROVIDERS.filter(p => p.gives(sets[p.id].ready.classes[0])[k] !== undefined);
  const scans = gives('scan'); at('dense', scans, v => v.scan >= DENSE); at('scan', scans, v => v.scan > 0); at('photo', gives('photo'), v => v.photo > 0 && v.photo <= SHARP); at('fine', gives('heights'), v => v.heights > 0 && v.heights <= 30); at('heights', gives('heights'), v => v.heights > 0); at('picture', gives('picture'), v => v.picture);
  const land = coast(z, x, y), out = new Uint8Array(P * P);
  for (let i = 0; i < out.length; i++) out[i] = land[i] || of.scan[i] ? tierOf({ scan: of.dense[i] ? DENSE : of.scan[i] ? .1 : 0, photo: of.photo[i] ? SHARP : 0, heights: of.fine[i] ? 30 : of.heights[i] ? 90 : 0, picture: !!of.picture[i] }) : 255;
  return out;
}

// values: a number per pixel; look(value) gives [red, green, blue] or null. Writes a see-through fill and a line where the value changes.
function colour(values, look, out) {
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const q = (j + 1) * P + i + 1, v = values[q], o = (j * S + i) * 4, edge = v !== values[q + 1] || v !== values[q + P] || v !== values[q - 1] || v !== values[q - P]; let c = look(v), a = c ? (edge ? 235 : 92) : 0;
    if (!c && edge) continue; if (v === 0 && c) a = (i + j) % 16 < 3 ? 120 : 0; if (!a) continue;
    const b = out[o + 3], t = a + b * (1 - a / 255); for (let e = 0; e < 3; e++) out[o + e] = (c[e] * a + out[o + e] * b * (1 - a / 255)) / t; out[o + 3] = t;
  }
}
function paint(layers, z, x, y) {
  const out = new Uint8ClampedArray(S * S * 4);
  for (const id of layers) {
    if (id === 'tiers') { colour(tiers(z, x, y), v => v === 255 ? null : TIERS[v].color, out); continue; }
    const p = byId[id], set = sets[id].ready;
    if (!p.ramp) { const m = mask(set, z, x, y); for (let i = 0; i < m.length; i++) m[i] = m[i] ? 1 : 2; colour(m, v => v === 1 ? p.color : null, out); continue; }
    const order = set.classes.map((f, i) => i).sort((a, b) => p.finest(set.classes[a]) - p.finest(set.classes[b])), v = new Uint8Array(P * P).fill(255), colors = set.classes.map(p.ramp); for (const i of order) { const m = mask(set, z, x, y, f => f === set.classes[i]), first = colors.findIndex(c => c.join() === colors[i].join()) + 1; for (let q = 0; q < m.length; q++) if (m[q]) v[q] = first; } colour(v, q => q === 255 ? null : colors[q - 1], out);
  }
  const w = new Uint32Array(out.buffer), one = w[0]; for (let i = 1; i < w.length; i++) if (w[i] !== one) return { pixels: out }; return { flat: [...out.subarray(0, 4)] };
}

// ---------- one spot
const inside = (s, x, y) => { if (x < s.box[0] || x > s.box[2] || y < s.box[1] || y > s.box[3]) return false; let odd = false; for (const a of s.rings) { if (y < a.box[1] || y > a.box[3]) continue; for (let i = 2; i < a.length; i += 2) { const y0 = a[i - 1], y1 = a[i + 1]; if ((y0 > y) !== (y1 > y) && x < a[i - 2] + (y - y0) / (y1 - y0) * (a[i] - a[i - 2])) odd = !odd; } } return odd; };
let last = null;
function spot(lat, lon, half, layers) {
  const all = layers.includes('tiers');
  const X = (lon + 180) / 360, Y = mercY(lat), z = 13, n = 2 ** z, x = Math.min(n - 1, Math.floor(X * n)), y = Math.min(n - 1, Math.max(0, Math.floor(Y * n))), key = `${x}/${y}`; if (all && last?.key !== key) last = { key, v: tiers(z, x, y) };
  const tier = !all ? null : last.v[(Math.floor((Y * n - y) * S) + 1) * P + Math.floor((X * n - x) * S) + 1], found = [], k = half / 40075017 / Math.cos(lat * Math.PI / 180), grid = half ? Array.from({ length: 121 }, (_, i) => [X + (i % 11 / 5 - 1) * k, Y + ((i / 11 | 0) / 5 - 1) * k]) : [];
  for (const p of all ? PROVIDERS : PROVIDERS.filter(q => layers.includes(q.id))) { const set = sets[p.id].ready, hits = new Map(); for (const s of set.shapes) { const near = half && s.box[0] < X + k && s.box[2] > X - k && s.box[1] < Y + k && s.box[3] > Y - k, here = inside(s, X, Y); if (!here && !near) continue; const share = half ? grid.filter(([a, b]) => inside(s, a, b)).length / grid.length : 1; if (here || share) { const h = hits.get(s.c); hits.set(s.c, { here: here || !!h?.here, share: Math.min(1, share + (h?.share || 0)) }); } } for (const [c, h] of hits) found.push({ id: p.id, facts: set.classes[c], ...h }); }
  return { tier: tier === 255 ? null : tier, found };
}

// ---------- requests
const need = async layers => { const all = layers.includes('tiers') ? [...PROVIDERS.map(p => p.id), 'land'] : layers; await Promise.all(all.map(async id => { const set = await load(id, id === 'land' ? 'land.json' : byId[id].file); (sets[id] ||= {}).ready = set; })); };
onmessage = async ({ data: m }) => {
  try {
    await need(m.layers);
    if (m.kind === 'tile') { const t = performance.now(), r = paint(m.layers, m.z, m.x, m.y); postMessage({ id: m.id, ...r, took: performance.now() - t }, r.pixels ? [r.pixels.buffer] : []); }
    else postMessage({ id: m.id, ...spot(m.lat, m.lon, m.half || 0, m.layers) });
  } catch (e) { postMessage({ id: m.id, error: e.message }); }
};
