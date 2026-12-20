// Finds scans in an index file of web/coverage. Their outlines are lists of differences in 1/10000 degree.
export function scansAt(index, G, half) {
  const [w, s] = G.geo(-half, -half), [e, n] = G.geo(half, half), out = new Map();
  for (const [c, ...packed] of index.shapes) {
    let a = 1e9, b = 1e9, p = -1e9, q = -1e9; const rings = packed.map(r => { let x = 0, y = 0; const o = []; for (let i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; const X = x / 1e4, Y = y / 1e4; o.push([X, Y]); if (X < a) a = X; if (X > p) p = X; if (Y < b) b = Y; if (Y > q) q = Y; } return o; });
    if (p < w || a > e || q < s || b > n) continue; const f = index.classes[c]; if (!out.has(f.id)) out.set(f.id, { ...f, rings: [] }); out.get(f.id).rings.push(...rings);
  }
  return [...out.values()];
}
