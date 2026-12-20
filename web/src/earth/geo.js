// The maths of the globe. The Earth is drawn as a perfect ball; the real one is flattened by 0.3%, which cannot be seen here.
// Directions: y points to the north pole, x to latitude 0, longitude 0. Angles are in radians unless a name ends in Deg.
import * as THREE from '../../three.module.js';
import { clamp } from '../core/util.js';

export const R = 6378137, DEG = Math.PI / 180, MAX_LAT = Math.atan(Math.sinh(Math.PI)); // map tiles end at 85 degrees
export const dirOf = (lat, lon, out = new THREE.Vector3()) => { const c = Math.cos(lat); return out.set(c * Math.cos(lon), Math.sin(lat), -c * Math.sin(lon)); };
export const latOf = d => Math.asin(clamp(d.y / d.length(), -1, 1)), lonOf = d => Math.atan2(-d.z, d.x);
export const wrap = lon => lon - 2 * Math.PI * Math.round(lon / (2 * Math.PI));
export const tileLon = (x, z) => (x / 2 ** z * 2 - 1) * Math.PI, tileLat = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z)));
export const toTile = (lat, lon, z) => { const n = 2 ** z; return [(wrap(lon) / Math.PI + 1) / 2 * n, (1 - Math.asinh(Math.tan(clamp(lat, -MAX_LAT, MAX_LAT))) / Math.PI) / 2 * n]; };

// East, up and south at a place, as the axes of a matrix. This is the frame the 3D place uses: x east, y up, z south.
export function frameAt(lat, lon, height, out = new THREE.Matrix4()) {
  const up = dirOf(lat, lon), east = new THREE.Vector3(-Math.sin(lon), 0, -Math.cos(lon)), south = new THREE.Vector3().crossVectors(east, up);
  return out.makeBasis(east, up, south).setPosition(up.multiplyScalar(R + height));
}

// Where a straight line meets the ball of the given radius, as a direction from the centre; null when it misses.
export function hitBall(eye, ray, radius) {
  const b = eye.dot(ray), c = eye.lengthSq() - radius * radius, q = b * b - c; if (q < 0) return null; const t = -b - Math.sqrt(q); if (t < 0) return null;
  return eye.clone().addScaledVector(ray, t).normalize();
}

// ---------- coordinates as text
const side = (v, plus, minus) => v < 0 ? minus : plus;
export const decimal = (latDeg, lonDeg, n = 5) => `${latDeg.toFixed(n)}, ${lonDeg.toFixed(n)}`;
export const dms = (deg, plus, minus) => { const s = Math.round(Math.abs(deg) * 3600), p = v => String(v).padStart(2, '0'); return `${Math.floor(s / 3600)}°${p(Math.floor(s / 60) % 60)}′${p(s % 60)}″${side(deg, plus, minus)}`; };
export const dmsPair = (latDeg, lonDeg) => `${dms(latDeg, 'N', 'S')} ${dms(lonDeg, 'E', 'W')}`;

// Reads "37.7764, -122.4334", "37.7764 N 122.4334 W", "37°46'35\"N 122°26'0\"W" and the like. Returns degrees, or null when the text is something else.
export function parseCoordinates(text) {
  const t = text.trim().toUpperCase().replace(/[−–]/g, '-').replace(/[’′ʹ]/g, "'").replace(/[”″ʺ]|''/g, '"').replace(/º/g, '°'); if (!t || /[^0-9NSEW°'"+\-.,;\s]/.test(t) || !/\d/.test(t)) return null;
  const one = `([NSEW])?\\s*([+-]?\\d+(?:\\.\\d+)?)\\s*°?\\s*(?:(\\d+(?:\\.\\d+)?)\\s*'\\s*)?(?:(\\d+(?:\\.\\d+)?)\\s*"\\s*)?([NSEW])?`, m = t.match(new RegExp(`^${one}\\s*[,;\\s]\\s*${one}$`)) || (/[NSEW]/.test(t) && t.match(new RegExp(`^${one}${one}$`))); if (!m) return null;
  const read = i => { const h = m[i] || m[i + 4]; if (m[i] && m[i + 4]) return null; const d = +m[i + 1], mi = +(m[i + 2] || 0), s = +(m[i + 3] || 0); if (mi >= 60 || s >= 60 || (h && m[i + 1].startsWith('-'))) return null; const v = Math.abs(d) + mi / 60 + s / 3600; return { v: m[i + 1].startsWith('-') || h === 'S' || h === 'W' ? -v : v, h }; };
  let a = read(1), b = read(6); if (!a || !b || (!!a.h !== !!b.h)) return null; if (a.h && /[EW]/.test(a.h)) [a, b] = [b, a]; if (a.h && (!/[NS]/.test(a.h) || !/[EW]/.test(b.h))) return null;
  return Math.abs(a.v) <= 90 && Math.abs(b.v) <= 180 ? { lat: a.v, lon: b.v } : null;
}

export const distance = m => m >= 1e6 ? `${Math.round(m / 1000).toLocaleString('en')} km` : m >= 1e4 ? `${(m / 1000).toFixed(0)} km` : m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m.toFixed(0)} m`;
