// The maths of a region: its own flat map in metres around the middle, web map coordinates, map tiles, and polygons.
export const R = 6378137, DEG = Math.PI / 180;
export const mercX = lon => lon * DEG * R, mercY = lat => Math.log(Math.tan((90 + lat) * Math.PI / 360)) * R, latOfMerc = y => (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) / DEG;
export const tileX = (lon, z) => (lon + 180) / 360 * 2 ** z, tileY = (lat, z) => (1 - Math.asinh(Math.tan(lat * DEG)) / Math.PI) / 2 * 2 ** z;
export const tileLon = (x, z) => x / 2 ** z * 360 - 180, tileLat = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) / DEG;
export const inside = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
export const signedArea = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };

// outline: [[lon, lat] ...] in degrees. The ground that is built is the smallest square around it, in whole steps of 12 m, which every later grid divides evenly.
// outlines: several shapes that make one place together
export function regionOf(outline, half = 0, outlines = null) {
  if (outlines?.length > 1) { const G = regionOf(outlines.flat(), half); G.shapes = outlines.map(p => p.map(G.local)); G.outlines = outlines; G.square = false; G.contains = (x, y) => G.shapes.some(p => inside(x, y, p)); return G; }
  const lons = outline.map(p => p[0]), lats = outline.map(p => p[1]), lon = (Math.min(...lons) + Math.max(...lons)) / 2, yy = [Math.min(...lats), Math.max(...lats)].map(mercY), lat = latOfMerc((yy[0] + yy[1]) / 2), k = Math.cos(lat * DEG), cx = mercX(lon), cy = mercY(lat);
  // Scans and photos come in web map metres, which are longer than real ones by 1/k. x runs east and y north, in real metres from the middle.
  const local = p => [(mercX(p[0]) - cx) * k, (mercY(p[1]) - cy) * k], shape = outline.map(local), want = Math.max(...shape.flat().map(Math.abs)), HALF = half || Math.max(30, Math.ceil(want / 6 - .01) * 6);
  const G = { lat, lon, k, cx, cy, HALF, shape, outline, local, box: (h = HALF) => [cx - h / k, cy - h / k, cx + h / k, cy + h / k], geo: (x, y) => [(cx + x / k) / R / DEG, latOfMerc(cy + y / k)], contains: (x, y) => inside(x, y, shape),
    // All the ground that is built. The outline somebody drew only says how large the square has to be: streets, ground and picture fill the whole square, so whatever stands on it belongs there too.
    built: (x, y) => Math.abs(x) <= HALF && Math.abs(y) <= HALF };
  const square = shape.length === 4 && shape.every(p => Math.abs(Math.abs(p[0]) - HALF) < 7 && Math.abs(Math.abs(p[1]) - HALF) < 7); if (square) G.contains = (x, y) => Math.abs(x) <= HALF && Math.abs(y) <= HALF; G.square = square;
  return G;
}
// Map tiles of a level that touch the square of the given half width
export function tilesOver(G, half, z) { const [w, s] = G.geo(-half, -half), [e, n] = G.geo(half, half), out = []; for (let y = Math.floor(tileY(n, z)); y <= Math.floor(tileY(s, z)); y++) for (let x = Math.floor(tileX(w, z)); x <= Math.floor(tileX(e, z)); x++) out.push([x, y]); return out; }
