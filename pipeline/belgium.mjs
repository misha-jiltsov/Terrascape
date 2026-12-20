// Laser heights of Flanders (Digitaal Vlaanderen, DHMV II, Modellicentie Gratis Hergebruik, free with credit): the surface (DSM) and the bare ground (DTM) every 1 m.
// Its coverage service cuts out any rectangle on request, without a key, in the Belgian grid Lambert 72; the answer is a GML description followed by a GeoTIFF.
import { openTiff, windowOf } from './tiff.mjs';
import { inArea } from './borders.mjs';

export const inFlanders = (lat, lon) => inArea('BE-VLG', lat, lon) || inArea('BE-BRU', lat, lon);
const R = Math.PI / 180;
// Degrees (WGS 84) to Belgian Lambert 72 metres: the published seven-number change to the BD72 datum (good to about 1 m), then the Lambert projection on the Hayford ellipsoid
export function toLambert72(lat, lon) {
  const cart = (f, l, a, e2) => { const v = a / Math.sqrt(1 - e2 * Math.sin(f) ** 2); return [v * Math.cos(f) * Math.cos(l), v * Math.cos(f) * Math.sin(l), (1 - e2) * v * Math.sin(f)]; }, [x, y, z] = cart(lat * R, lon * R, 6378137, .00669437999014);
  const s = 1 + 1.2747e-6, sec = R / 3600, rx = .3366 * sec, ry = -.457 * sec, rz = 1.8422 * sec, X = 106.8686 + s * (x - rz * y + ry * z), Y = -52.2978 + s * (rz * x + y - rx * z), Z = 103.7239 + s * (-ry * x + rx * y + z); // the inverse of EPSG 15929 (coordinate frame)
  const a = 6378388, f = 1 / 297, e2 = 2 * f - f * f, e = Math.sqrt(e2), p = Math.hypot(X, Y); let phi = Math.atan2(Z, p * (1 - e2)); for (let i = 0; i < 6; i++) { const v = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2); phi = Math.atan2(Z + e2 * v * Math.sin(phi), p); } const lam = Math.atan2(Y, X);
  const m = q => Math.cos(q) / Math.sqrt(1 - e2 * Math.sin(q) ** 2), t = q => Math.tan(Math.PI / 4 - q / 2) / ((1 - e * Math.sin(q)) / (1 + e * Math.sin(q))) ** (e / 2), p1 = 49.8333339 * R, p2 = 51.16666723 * R, n = (Math.log(m(p1)) - Math.log(m(p2))) / (Math.log(t(p1)) - Math.log(t(p2))), F = m(p1) / (n * t(p1) ** n), rho0 = a * F * t(Math.PI / 2) ** n, rho = a * F * t(phi) ** n, th = n * (lam - 4.36748666666667 * R);
  return [150000.013 + rho * Math.sin(th), 5400088.438 + rho0 - rho * Math.cos(th)];
}
const WCS = 'https://geo.api.vlaanderen.be/DHMV/wcs?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&FORMAT=image/tiff', COVER = { dsm: 'DHMVII_DSM_1m', dtm: 'DHMVII_DTM_1m' };
// The GeoTIFF inside the answer, read with the same reader as files on a server
const fromBuffer = (b, key) => { const at = b.indexOf(Buffer.from('II*\0')), end = b.indexOf(Buffer.from('\n--wcs'), at), t = b.subarray(at, end > at ? end : b.length); return { get: async (k, url, o) => o?.range ? t.subarray(o.range[0], o.range[1]) : t, each: async (list, n, work) => { for (let i = 0; i < list.length; i++) await work(list[i], i); }, key }; };

export async function flemishHeights(net, G, half, kind, fine = 1, sizeOnly = false) {
  if (half > 1500 && fine > 2) { if (sizeOnly) return 0; throw new Error('Only the near land is read from these heights'); }
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const [lon, lat] = G.geo(a * half, b * half); return toLambert72(lat, lon); }), box = [Math.floor(Math.min(...c.map(q => q[0])) - 4), Math.floor(Math.min(...c.map(q => q[1])) - 4), Math.ceil(Math.max(...c.map(q => q[0])) + 4), Math.ceil(Math.max(...c.map(q => q[1])) + 4)];
  if (sizeOnly) return (box[2] - box[0]) * (box[3] - box[1]) * 4;
  const b = await net.get(`flanders/${kind}_${box.join('_')}.wcs`, `${WCS}&COVERAGEID=${COVER[kind]}&SUBSET=x(${box[0]},${box[2]})&SUBSET=y(${box[1]},${box[3]})`, { good: b => b.indexOf(Buffer.from('II*\0')) > 0 }); if (!b) throw new Error('Flanders has no heights here.');
  const t = await openTiff(fromBuffer(b), 'flanders', ''), w = await windowOf(fromBuffer(b), t, 0, box);
  const height = (x, y) => { const [lon, lat] = G.geo(x, y), [E, N] = toLambert72(lat, lon); return w ? w.value(Math.floor((E - w.x) / w.l.dx), Math.floor((w.y - N) / w.l.dy)) : NaN; };
  return Object.assign(height, { sheets: 1 });
}
