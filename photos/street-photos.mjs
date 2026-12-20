// Finds openly licensed street-level photos of the place. Each source answers a list of:
//   { id, source, lat, lon, heading?, f?, width, height, url, page, author, licence, year }   heading: compass degrees, f: focal length in photo widths
// Wikimedia Commons needs no key. Mapillary is used only if you put your own token in a file called .env:  MAPILLARY_TOKEN=...
import fs from 'node:fs';
import { WORK } from './photo-paths.mjs';
const AGENT = 'globe-viewer/0.9';
const wait = ms => new Promise(r => setTimeout(r, ms));
export async function get(url, as = 'json', tries = 5, headers = {}) {
  for (let t = 0; ; t++) {
    const r = await fetch(url, { headers: { 'User-Agent': AGENT, ...headers }, signal: AbortSignal.timeout(60000) }).catch(e => ({ ok: false, status: e.name }));
    if (r.ok) {
      if (as !== 'json') return Buffer.from(await r.arrayBuffer());
      const j = await r.json(); if (!j.error) return j; // Wikimedia reports some failures inside a normal reply
      if (t >= tries) throw new Error(`${j.error.code || 'error'} from ${new URL(url).host}: ${j.error.info || j.error.message || ''}`);
      await wait(2000 * 2 ** t); continue;
    }
    if (t >= tries || (r.status >= 400 && r.status < 500 && r.status !== 429)) throw new Error(`${r.status} from ${new URL(url).host}`);
    await wait((Number(r.headers?.get('retry-after')) || 2 ** t) * 1000);
  }
}
const OPEN = /^(CC0|Public domain|PD|CC BY(-SA)? \d)/i, plain = s => (s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

export async function commons({ LAT, LON, HALF, k }) {
  const ids = new Set(), step = HALF * .7;
  for (const dx of [-step, 0, step]) for (const dy of [-step, 0, step]) {
    const at = `${(LAT + dy / 110540).toFixed(6)}|${(LON + dx / (111320 * k)).toFixed(6)}`;
    const r = await get(`https://commons.wikimedia.org/w/api.php?action=query&list=geosearch&gscoord=${encodeURIComponent(at)}&gsradius=${Math.round(step)}&gslimit=500&gsnamespace=6&format=json`);
    for (const g of r.query.geosearch) ids.add(g.pageid); await wait(200);
  }
  const all = [...ids], out = [];
  for (let i = 0; i < all.length; i += 50) {
    const r = await get(`https://commons.wikimedia.org/w/api.php?action=query&pageids=${all.slice(i, i + 50).join('|')}&prop=imageinfo|coordinates&colimit=50&coprop=type&iiprop=url|size|mime|extmetadata|commonmetadata&iiurlwidth=1280&format=json`.replaceAll('|', '%7C'));
    for (const p of Object.values(r.query.pages)) {
      const m = p.imageinfo?.[0], e = m?.extmetadata || {}, c = p.coordinates?.[0], licence = plain(e.LicenseShortName?.value);
      if (!m || !c || m.mime !== 'image/jpeg' || m.width < 800 || !OPEN.test(licence)) continue;
      const exif = Object.fromEntries((m.commonmetadata || []).map(q => [q.name, q.value])), wide = parseFloat(exif.FocalLengthIn35mmFilm), facing = parseFloat(exif.GPSImgDirection);
      out.push({ ...(wide > 8 && wide < 300 ? { f: wide / 36 * Math.max(m.width, m.height) / m.width } : {}), ...(facing >= 0 && facing <= 360 ? { heading: facing } : {}), id: 'commons-' + p.pageid, source: 'Wikimedia Commons', lat: c.lat, lon: c.lon, width: m.width, height: m.height, url: m.thumburl || m.url, page: m.descriptionurl, author: plain(e.Artist?.value) || 'unknown', licence, year: +(plain(e.DateTimeOriginal?.value).match(/\b(19|20)\d\d\b/)?.[0] || 0), title: p.title });
    }
    await wait(200);
  }
  // keep photos tagged inside the area; a spot shared by dozens of photos is a default location, not a place someone stood
  const spots = {}, spot = p => p.lat.toFixed(5) + p.lon.toFixed(5); for (const p of out) spots[spot(p)] = (spots[spot(p)] || 0) + 1;
  return out.filter(p => spots[spot(p)] <= 25 && Math.abs((p.lat - LAT) * 110540) < HALF && Math.abs((p.lon - LON) * 111320 * k) < HALF);
}

export const token = () => key();
const key = () => { let t = process.env.MAPILLARY_TOKEN; try { t ||= fs.readFileSync('.env', 'utf8').match(/^MAPILLARY_TOKEN=(.+)$/m)?.[1].trim(); } catch { /* no .env file */ } return t; };
// Where the points that Mapillary found in a photo's whole drive can be downloaded
export const cloudUrl = async p => (await get(`https://graph.mapillary.com/${p.id.slice(10)}?fields=sfm_cluster`, 'json', 3, { Authorization: `OAuth ${key()}` })).sfm_cluster?.url;
export async function mapillary({ LAT, LON, HALF, k }) {
  const token = key();
  if (!token) return null; // the token goes to graph.mapillary.com only, in a header, so that it is in no address and no error message
  const kept = WORK + 'photos/mapillary.json', at = [LAT, LON, HALF].join(); try { const c = JSON.parse(fs.readFileSync(kept, 'utf8')); if (c.key === at && Date.now() - c.at < 864e5) return c.out; } catch { /* not asked before */ } // the list takes minutes to fetch, and its download links last a few days
  const out = [], n = 4, dl = HALF / 110540, dn = HALF / (111320 * k);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const box = [LON - dn + 2 * dn * i / n, LAT - dl + 2 * dl * j / n, LON - dn + 2 * dn * (i + 1) / n, LAT - dl + 2 * dl * (j + 1) / n].map(v => v.toFixed(6));
    const r = await get(`https://graph.mapillary.com/images?bbox=${box}&is_pano=false&limit=300&fields=id,computed_geometry,computed_compass_angle,camera_parameters,camera_type,width,height,thumb_2048_url,captured_at,creator,sequence,sfm_cluster,computed_rotation`, 'json', 5, { Authorization: `OAuth ${token}` }).catch(e => { throw new Error('Mapillary: ' + e.message); });
    for (const m of r.data || []) if (m.computed_geometry && m.camera_type === 'perspective' && m.camera_parameters?.[0]) out.push({ id: 'mapillary-' + m.id, source: 'Mapillary', lat: m.computed_geometry.coordinates[1], lon: m.computed_geometry.coordinates[0], heading: m.computed_compass_angle, f: m.camera_parameters[0] * Math.max(m.width, m.height) / m.width, width: m.width, height: m.height, url: m.thumb_2048_url, page: `https://www.mapillary.com/app/?pKey=${m.id}`, author: m.creator?.username || 'unknown', licence: 'CC BY-SA 4.0', year: new Date(m.captured_at).getFullYear(), sequence: m.sequence, cluster: m.sfm_cluster?.id, rotation: m.computed_rotation });
  }
  fs.mkdirSync(WORK + 'photos', { recursive: true }); fs.writeFileSync(kept, JSON.stringify({ key: at, at: Date.now(), out }));
  return out;
}

// Downloads to data/photos, skipping what is already there.
export async function download(photos, log = () => {}) {
  fs.mkdirSync(WORK + 'photos', { recursive: true }); const ok = [];
  for (const [i, p] of photos.entries()) {
    p.file = `${WORK}photos/${p.id}.jpg`;
    try { if (!fs.existsSync(p.file)) { fs.writeFileSync(p.file, await get(p.url, 'bytes')); await wait(120); } ok.push(p); } catch (e) { log(`skipped ${p.id}: ${e.message}`); }
    if (i % 50 === 49) log(`${i + 1} of ${photos.length} photos`);
  }
  return ok;
}
