// Rivers and lakes inside a place from a laser scan, and the bridges over them. A laser takes the surface of a river for flat ground, at whatever the tide was that day.
// The outline on the map therefore wins: there the ground is the level of the water that the land around uses too, so that a river runs through without a seam.
const step = (p, each) => { const out = [p[0]]; for (let i = 1; i < p.length; i++) { const [a, b] = p[i - 1], [c, d] = p[i], n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / each)); for (let k = 1; k <= n; k++) out.push([a + (c - a) * k / n, b + (d - b) * k / n]); } return out; };

// The height of a deck along a bridge: from bank to bank, and high enough above the water for boats where the bridge is long. Over land it runs straight from one end to the other.
// null where nothing lies below: no water, and no ground that is clearly lower than both ends
// ground(x, y); level(x, y): of the water there, or -1e9 on dry land
// seen(x, y): the measured surface, NaN where nobody measured. A laser also hits the deck of a bridge, so where it draws one calm line along the bridge, that is how high the deck is.
function measuredDeck(p, run, seen, low) {
  const raw = p.map((q, i) => { const a = p[Math.max(0, i - 1)], c = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = -(c[1] - a[1]) / l, ny = (c[0] - a[0]) / l, v = [-1.5, 0, 1.5].map(d => seen(q[0] + nx * d, q[1] + ny * d)).filter(Number.isFinite).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : NaN; });
  if (p.length < 3) return null; const around = (l, i, r) => l.slice(Math.max(0, i - r), i + r + 1).filter(Number.isFinite), mid = l => l.sort((a, b) => a - b)[l.length >> 1], calm = raw.map((_, i) => { const l = around(raw, i, 4); return l.length > 2 ? mid(l) : NaN; });
  if (calm.some(v => !Number.isFinite(v)) || raw.filter((v, i) => Math.abs(v - calm[i]) < .7).length < raw.length * .7) return null; for (let i = 1; i < calm.length; i++) if (Math.abs(calm[i] - calm[i - 1]) > .12 * (run[i] - run[i - 1]) + .3) return null;
  const z = calm.map((_, i) => { const l = around(calm, i, 2); return l.reduce((s, v) => s + v, 0) / l.length; }); return z.some(v => v < low) ? null : z.map(v => v + .05);
}
export function deckOf(b0, ground, level, seen = null) {
  const p = step(b0.p, 8), run = [0]; for (let i = 1; i < p.length; i++) run.push(run[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); const len = run.at(-1) || 1; let wet = 0, top = -1e9; p.forEach((q, i) => { const l = level(...q); if (l > -1e8) { top = Math.max(top, l); if (i) wet += run[i] - run[i - 1]; } }); const told = seen && measuredDeck(p, run, seen, top + 1); if (told) { const under = p.filter((q, i) => told[i] - ground(...q) > 2.2).length; return wet >= 4 || under >= Math.max(1, p.length * .15) ? { p, z: told, w: b0.w, len, measured: true, dry: wet < 4 || undefined } : null; }
  if (wet < 4) { const a = ground(...p[0]), b = ground(...p.at(-1)), z = run.map(r => a + (b - a) * r / len + .2), under = p.filter((q, i) => z[i] - ground(...q) > 2.2).length; return under && under >= Math.max(1, p.length * .15) ? { p, z, w: b0.w, len, dry: true } : null; }
  const z0 = Math.max(ground(...p[0]), top + 1), z1 = Math.max(ground(...p.at(-1)), top + 1), low = top + Math.min(8.5, 2 + wet * .035), z = run.map(r => { const t = r / len, e = z0 + (z1 - z0) * t; return (low > e ? e + (low - e) * Math.min(1, 5 * t, 5 * (1 - t)) : e) + .2; });
  return { p, z, w: b0.w, len };
}
// The map draws one bridge as many lines: each carriageway, the cycle lane, the pavement. Where a narrower one lies within a wider one, or two run side by side, they are one deck at one height.
// Adds side: for every point and both sides, does the deck end there (true) or go on into its neighbour? Answers how many were joined
export function joinDecks(decks) {
  const on = (d, x, y, room) => { let best = null, m = d.w / 2 + room; for (let i = 1; i < d.p.length; i++) { const [a, b] = d.p[i - 1], u = d.p[i][0] - a, v = d.p[i][1] - b, l = u * u + v * v || 1, f = ((x - a) * u + (y - b) * v) / l, t = Math.max(0, Math.min(1, f)), e = Math.hypot(x - a - t * u, y - b - t * v); if (e < m && f > -.3 && f < 1.3) { m = e; best = d.z[i - 1] + (d.z[i] - d.z[i - 1]) * t; } } return best; };
  const order = [...decks].sort((a, b) => b.w * b.len - a.w * a.len); let joined = 0; order.forEach((d, k) => { const z = d.p.map(q => { for (const o of order.slice(0, k)) { const v = on(o, ...q, d.w / 2 + 2.5); if (v !== null) return v; } return null; }); if (z.filter(v => v !== null).length < d.p.length * .5) return; joined++; z.forEach((v, i) => { if (v !== null) d.z[i] = v; }); if (d.p.filter(q => order.slice(0, k).some(o => !o.gone && on(o, ...q, 2) !== null)).length > d.p.length * .6) d.gone = true; });
  for (let i = decks.length - 1; i >= 0; i--) if (decks[i].gone) decks.splice(i, 1); // a lane that lies on a wider deck needs none of its own
  for (const d of decks) d.side = d.p.map((q, i) => { const a = d.p[Math.max(0, i - 1)], c = d.p[Math.min(d.p.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = -(c[1] - a[1]) / l, ny = (c[0] - a[0]) / l; return [1, -1].map(s => !decks.some(o => { if (o === d) return false; const z = on(o, q[0] + nx * s * (d.w / 2 + 1.7), q[1] + ny * s * (d.w / 2 + 1.7), 1.5); return z !== null && Math.abs(z - d.z[i]) < 1.5; })); });
  return joined;
}

// Puts the water of the map into the heights of the place. Adds place.wet(x, y), place.level(x, y) and place.decks
export function layRiver(place) {
  const { D, G, N, C, HALF, town } = place, all = (D.bridges || town?.D.bridges || []); if (!town || !(D.water?.length || all.length)) return;
  // small holes in the water below a bridge are its piers: water runs round them, and the bridge stands on them
  const size = r => Math.abs(r.reduce((s, q, i) => { const p = r[(i + 1) % r.length]; return s + q[0] * p[1] - p[0] * q[1]; }, 0) / 2), by = (q, b) => b.p.some((p, i) => { if (!i) return false; const a = b.p[i - 1], u = p[0] - a[0], v = p[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * u + (q[1] - a[1]) * v) / (u * u + v * v || 1))); return Math.hypot(q[0] - a[0] - t * u, q[1] - a[1] - t * v) < b.w / 2 + 9; }), piers = [];
  const water = (D.water || []).map(rings => rings.filter(r => { const c = [r.reduce((s, q) => s + q[0], 0) / r.length, r.reduce((s, q) => s + q[1], 0) / r.length], pier = rings.length > 1 && size(r) < 900 && all.some(b => by(c, b)); if (pier) piers.push({ p: r, c }); return !pier; }));
  const wet = new Uint8Array(N * N), dry = G.slice(), inner = (x, y) => Math.abs(x) < HALF && Math.abs(y) < HALF;
  for (const rings of water) { // row by row: between the first and the second crossing of the outline is water, and so on
    let lo = 1e9, hi = -1e9; for (const r of rings) for (const q of r) { lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]); } for (let j = Math.max(0, (lo + HALF) / C | 0); j <= Math.min(N - 1, (hi + HALF) / C | 0); j++) {
      const y = (j + .5) * C - HALF, cut = []; for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) if ((r[i][1] > y) !== (r[k][1] > y)) cut.push(r[i][0] + (y - r[i][1]) * (r[k][0] - r[i][0]) / (r[k][1] - r[i][1])); cut.sort((a, b) => a - b);
      for (let m = 0; m + 1 < cut.length; m += 2) for (let i = Math.max(0, Math.ceil((cut[m] + HALF) / C - .5)); i <= Math.min(N - 1, Math.floor((cut[m + 1] + HALF) / C - .5)); i++) wet[j * N + i] = 1;
    }
  }
  const cell = (x, y) => Math.min(N - 1, Math.max(0, (y + HALF) / C | 0)) * N + Math.min(N - 1, Math.max(0, (x + HALF) / C | 0)), isWet = (x, y) => inner(x, y) ? wet[cell(x, y)] === 1 : !!town.land.wetAt(x, y), land = (x, y) => inner(x, y) ? dry[cell(x, y)] : town.ground(x, y), level = (x, y) => isWet(x, y) ? town.ground(x, y) : -1e9;
  const own = place.S.slice(), F = place.FM, top = (x, y) => { if (inner(x, y)) return own[cell(x, y)]; if (!F || !place.FZ) return NaN; const i = Math.floor((x - F.x0) / F.c), j = Math.floor((y - F.y0) / F.c); return i < 0 || j < 0 || i >= F.n || j >= F.n ? NaN : place.FZ[j * F.n + i] / 10 + F.base - place.SEA; };
  for (let o = 0; o < wet.length; o++) if (wet[o]) { const x = (o % N + .5) * C - HALF, y = ((o / N | 0) + .5) * C - HALF; G[o] = place.S[o] = town.ground(x, y); }
  // the laser also saw the mud below the bank at low tide: what is left of it beside the water comes up to just above the water
  const rim = Math.ceil(10 / C); for (let o = 0; o < wet.length; o++) if (!wet[o]) { const i = o % N, j = o / N | 0, x = (i + .5) * C - HALF, y = (j + .5) * C - HALF; if (G[o] > town.ground(x, y) + .9) continue; let shore = false; for (let k = 2; k <= rim && !shore; k += 2) for (const [a, b] of [[k, 0], [-k, 0], [0, k], [0, -k]]) if (i + a >= 0 && i + a < N && j + b >= 0 && j + b < N && wet[(j + b) * N + i + a]) { shore = true; break; } if (shore) G[o] = dry[o] = town.ground(x, y) + .9; }
  place.wet = isWet; place.level = (x, y) => town.ground(x, y); place.dry = land; place.decks = all.map(b => deckOf(b, land, level, top)).filter(Boolean); place.joined = joinDecks(place.decks); place.piers = piers.map(q => { let z = -1e9; for (const d of place.decks) d.p.forEach((a, i) => { if (Math.hypot(a[0] - q.c[0], a[1] - q.c[1]) < d.w / 2 + 14) z = Math.max(z, d.z[i]); }); return { p: q.p, low: town.ground(...q.c) - 2.5, top: z - 1 }; }).filter(q => q.top > q.low + 2); place.shores = water;
}

// Where a river stands against a wall and not a beach: pieces { a, b, low, top } along the outline. The height of the bank is measured.
export function banksOf(place) {
  const out = []; if (!place.wet) return out; const { HALF } = place; for (const rings of place.shores || []) for (const r of rings) for (let i = 0; i < r.length; i++) { const run = step([r[i], r[(i + 1) % r.length]], 5); for (let k = 1; k < run.length; k++) {
    const a = run[k - 1], b = run[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; if (l < .3 || Math.abs(x) > HALF - 4 || Math.abs(y) > HALF - 4) continue; let nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; const p = place.wet(x + nx * 2, y + ny * 2), q = place.wet(x - nx * 2, y - ny * 2); if (p === q) continue; if (p) { nx = -nx; ny = -ny; } // n points to the land
    const high = [1.5, 3, 5].map(d => place.dry(x + nx * d, y + ny * d)).sort((u, v) => u - v)[1], low = place.level(x, y); if (!(high - low > .3 && high - low < 14)) continue;
    // a wall holds the water where people built up to it: a street, a path or paving within 6 m. Elsewhere a low shore is a bank of earth and grass that slopes into the water (0.9.40)
    const soft = high - low < 3.2 && !!place.streets && ![.5, 2, 4, 6].some(d => { const q = place.streets.at(x + nx * d, y + ny * d); return Math.min(q.R, q.P, q.V, q.F, q.A) < .3; }) && ![2, 6, 10].some(d => place.houseAt(x + nx * d, y + ny * d) >= 0); out.push({ a, b, n: [nx, ny], low, top: high, soft });
  } }
  // single pieces between two of the other kind go along with them, so that the shore does not change every 5 m
  for (let k = 0; k < 2; k++) for (let i = 1; i < out.length - 1; i++) { const p = out[i - 1], q = out[i + 1], o = out[i]; if (p.soft === q.soft && o.soft !== p.soft && p.b === o.a && o.b === q.a) o.soft = p.soft; } place.shore = { walls: out.filter(o => !o.soft).length, banks: out.filter(o => o.soft).length }; return out;
}
