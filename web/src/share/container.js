// The file in which places travel, *.place: a short mark, a packed table of contents with the facts, outlines and credits of every piece, and then the pieces themselves.
// Such a file may come from anybody, so everything in it is checked before it is used.
import { deflate, inflate } from './tiles.js';

const MARK = new TextEncoder().encode('RPLACE01'), LEAD = MARK.length + 8, MOST = 400e6, NAME = /^(?:(?:town\/|land\/)?(?:[a-z]+(?:-[a-z]+)?\.(?:json|bin|jpg)|ink|tiles\/\d{1,2}-\d{1,3}-\d{1,3}\.jpg))$/;
export const ENDING = '.place';
const TABLE = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? c >>> 1 ^ 0xedb88320 : c >>> 1; t[i] = c; } return t; })();
const sum = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = c >>> 8 ^ TABLE[(c ^ b[i]) & 255]; return ~c >>> 0; };

// pieces: [{ about, credits, head, streams: [{ n, b }] }]
export async function writeFile(pieces, notice) {
  const head = { v: 1, notice, pieces: pieces.map(({ streams, ...p }) => ({ ...p, streams: streams.map(s => [s.n, s.b.length, sum(s.b)]) })) }, h = await deflate(new TextEncoder().encode(JSON.stringify(head)), 'deflate-raw'), all = pieces.flatMap(p => p.streams), out = new Uint8Array(LEAD + h.length + all.reduce((n, s) => n + s.b.length, 0)), view = new DataView(out.buffer);
  out.set(MARK); view.setUint32(MARK.length, h.length, true); view.setUint32(MARK.length + 4, sum(h), true); out.set(h, LEAD); let o = LEAD + h.length; for (const s of all) { out.set(s.b, o); o += s.b.length; } return out;
}

const bad = why => new Error(`This file cannot be opened: ${why}`), num = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
// Plain values only: no strange keys, no control characters or angle brackets in texts, and nothing endless
export function plain(v, deep = 0) {
  if (v === null || typeof v === 'boolean') return v; if (typeof v === 'number') return Number.isFinite(v) ? v : 0; if (typeof v === 'string') return v.replace(/[\u0000-\u001f<>]/g, '').slice(0, 2000); if (typeof v !== 'object' || deep > 12) return undefined;
  if (Array.isArray(v)) return v.slice(0, 5000).map(q => plain(q, deep + 1) ?? null); const o = {}; for (const [k, q] of Object.entries(v).slice(0, 500)) { if (['__proto__', 'constructor', 'prototype'].includes(k)) continue; const p = plain(q, deep + 1); if (p !== undefined) o[k] = p; } return o;
}
const outline = p => Array.isArray(p) && p.length > 2 && p.length < 400 && p.every(q => Array.isArray(q) && num(q[0], -180, 180) && num(q[1], -85, 85)), text = (v, n) => (typeof v === 'string' ? v.trim() : '').slice(0, n);
// The facts of a place from a file. Throws when the place cannot be used
export function cleanAbout(raw) {
  const a = plain(raw); if (!a || Array.isArray(a) || !num(a.lat, -80, 80) || !num(a.lon, -180, 180) || !num(a.half, 10, 25000) || !num(a.sea ?? 0, -1000, 9000) || !outline(a.outline)) throw bad('the facts about the place are missing'); if (a.kind !== 'land' && a.half > 1500) throw bad('the place is too large');
  a.id = /^[a-z0-9][a-z0-9-]{0,50}$/.test(a.id) ? a.id : 'place'; a.name = text(a.name, 60) || 'Imported place'; a.where = text(a.where, 80); a.kind = a.kind === 'land' ? 'land' : undefined; if (Number.isNaN(Date.parse(a.made))) a.made = new Date(0).toISOString(); if (!/^[a-z]{1,30}$/.test(a.imagery || '')) a.imagery = 'satellite'; if (!/^[a-z0-9-]{1,40}$/.test(a.heights || '')) a.heights = a.kind ? 'tiles' : undefined;
  a.scans = (Array.isArray(a.scans) ? a.scans : []).filter(s => s && typeof s.id === 'string'); if (!a.kind && !a.scans.length) throw bad('the place does not say where its heights come from'); if (a.heights === 'laser-scan' && !a.scans.length) a.heights = 'tiles'; a.counts = a.counts && typeof a.counts === 'object' ? a.counts : {}; a.outlines = Array.isArray(a.outlines) ? a.outlines.filter(outline).slice(0, 40) : undefined;
  if (a.laser && !Array.isArray(a.laser.sections)) a.laser = undefined; if (a.model && !num(a.model.buildings, 0, 1e7)) a.model = undefined; if (a.entry && !['x', 'y', 'z', 'yaw', 'pitch', 'fov'].every(k => num(a.entry[k], -1e5, 1e5))) a.entry = undefined; a.missing = Array.isArray(a.missing) ? a.missing.filter(t => typeof t === 'string') : undefined;
  a.parts = Array.isArray(a.parts) ? a.parts.filter(p => p && typeof p.made === 'string' && num(p.lat, -80, 80) && num(p.lon, -180, 180)).map(p => ({ ...p, scans: Array.isArray(p.scans) ? p.scans : [], heights: typeof p.heights === 'string' ? p.heights : p.kind === 'land' ? 'tiles' : undefined })).filter(p => p.kind === 'land' || p.scans.length) : undefined; if (a.settings && typeof a.settings !== 'object') a.settings = undefined; return a;
}

// Reads the table of contents and checks every byte. Answers { pieces: [{ about, credits, head, streams }], notice }
export async function readFile(b) {
  if (b.length < LEAD || MARK.slice(0, 6).some((v, i) => b[i] !== v)) throw bad('it is not a file with places.'); if (MARK.some((v, i) => b[i] !== v)) throw bad('it was made by a newer version of the app.'); if (b.length > MOST) throw bad('it is too large.');
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength), n = view.getUint32(MARK.length, true), h = b.subarray(LEAD, LEAD + n); if (h.length !== n || sum(h) !== view.getUint32(MARK.length + 4, true)) throw bad('a part of it is missing or damaged. Copy it again.'); let head; try { head = JSON.parse(new TextDecoder().decode(await inflate(h, 'deflate-raw', 3e7))); } catch { throw bad('its table of contents is damaged.'); }
  if (head?.v !== 1 || !Array.isArray(head.pieces) || !head.pieces.length || head.pieces.length > 200) throw bad('its table of contents is not valid.'); let o = LEAD + n;
  const pieces = head.pieces.map(p => { if (!Array.isArray(p?.streams) || p.streams.length > 9000 || !p.head || typeof p.head !== 'object') throw bad('its table of contents is not valid.'); const seen = new Set(), streams = p.streams.map(s => { if (!Array.isArray(s)) throw bad('its table of contents is not valid.'); const [name, size, check] = s; if (typeof name !== 'string' || !NAME.test(name) || seen.has(name) || !Number.isInteger(size) || size < 0 || o + size > b.length) throw bad('a part of it is missing. Copy it again.'); seen.add(name); const c = b.subarray(o, o += size); if (sum(c) !== check) throw bad('it is damaged. Copy it again.'); return { n: name, b: c }; }); return { about: cleanAbout(p.about), credits: (plain(p.credits) || []).filter(Array.isArray).slice(0, 60), head: p.head, streams, size: streams.reduce((s, c) => s + c.b.length, 0) }; });
  if (o !== b.length) throw bad('it is longer than it should be.'); return { pieces, notice: text(head.notice, 2000) };
}

// The unpacked folder of a piece, before it is kept: the lists must hold what the viewer counts on
export function checkFiles(files, about) {
  const read = n => JSON.parse(new TextDecoder().decode(files.get(n))), write = (n, v) => files.set(n, new TextEncoder().encode(JSON.stringify(v))), need = n => { if (!files.has(n)) throw bad(`${n} is missing.`); }, point = p => Array.isArray(p) && num(p[0], -1e5, 1e5) && num(p[1], -1e5, 1e5), line = p => Array.isArray(p) && p.length > 1 && p.every(point), fine = h => h && line(h.p) && h.p.length > 2 && num(h.g, -2000, 9000) && h.roof && typeof h.roof === 'object' && typeof h.roof.k === 'string' && (num(h.roof.z, -2000, 10000) || num(h.roof.r, -2000, 10000));
  const lists = (D, town) => { for (const k of ['houses', 'trees', 'roads', 'parks']) if (!Array.isArray(D[k])) throw bad('its lists are not valid.'); D.houses = D.houses.filter(fine); D.roads = D.roads.filter(r => r && line(r.p)); D.parks = D.parks.filter(r => r && line(r.p)); for (const k of ['cars', 'bridges', 'rivers', 'scanned', 'water']) if (D[k] !== undefined && D[k] !== null && !Array.isArray(D[k])) delete D[k]; if (!town && (!D.views || typeof D.views !== 'object')) D.views = {}; return D; };
  need('place.json'); const D = lists(read('place.json')); if (Math.abs(D.half - about.half) > .01) throw bad('its size is not clear.'); write('place.json', D); write('about.json', about);
  if (about.kind === 'land') need('land.json'); else { for (const n of ['ground.bin', 'surface.bin', 'aerial.jpg', 'far.json', 'far.bin', 'far.jpg', 'cars.json']) need(n); if (!Number.isInteger(D.n) || D.n < 8 || D.n > 4096 || Math.abs(D.n * D.cell - 2 * D.half) > D.cell || files.get('ground.bin').length !== D.n * D.n * 4 || files.get('surface.bin').length !== D.n * D.n * 4) throw bad('its ground does not fit.'); const F = read('far.json'); if (!Number.isInteger(F.n) || F.n < 4 || F.n > 4096 || files.get('far.bin').length !== F.n * F.n * 2) throw bad('the land around does not fit.'); if (!Array.isArray(read('cars.json'))) throw bad('its lists are not valid.'); }
  if (files.has('town/place.json')) write('town/place.json', lists(read('town/place.json'), true)); for (const at of ['', 'town/', 'land/']) if (files.has(at + 'land.json')) { const l = read(at + 'land.json'); if (!num(l.half, 10, 1e5) || !num(l.base, -2000, 9000) || !num(l.unit, 1e-4, 10)) throw bad('its land is not valid.'); } return files;
}
