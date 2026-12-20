// Packs, cuts, unpacks and puts places together in the background, so that the page stays smooth.
import { knowPhotos } from '../data/credits.js';
import { checkFiles, cleanAbout, readFile, writeFile } from './container.js';
import { cropPlace } from './crop.js';
import { packPlace, unpackPlace } from './files.js';
import { readFolder } from './folder.js';
import { gate, NOTICE } from './licences.js';
import { mergePlaces } from './merge.js';
import { factsOf } from './rules.js';

const HOME = new URL('../../', import.meta.url), WEBP = { type: 'image/webp' }; let photos = null, opened = null;
// Pictures go through the browser's own reader and writer. One that cannot write WebP gets JPEG, which is larger
const pics = {
  async decode(b) { const m = await createImageBitmap(new Blob([b]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), w = m.width, h = m.height; if (w * h > 8e7) throw new Error('A picture is too large'); const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); g.drawImage(m, 0, 0); m.close(); return { w, h, data: g.getImageData(0, 0, w, h).data }; },
  async encode(d, w, h, quality) { const c = new OffscreenCanvas(w, h); c.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(d instanceof Uint8ClampedArray ? d : new Uint8ClampedArray(d.buffer, d.byteOffset, d.byteLength), w, h), 0, 0); let b = await c.convertToBlob({ ...WEBP, quality }); if (b.type !== WEBP.type) b = await c.convertToBlob({ type: 'image/jpeg', quality }); return new Uint8Array(await b.arrayBuffer()); },
};
const folderOf = (id, how) => readFolder(async n => { const r = await fetch(new URL(`places/${id}/${n}`, HOME), { cache: 'no-store' }); if (r.status === 404) return null; if (!r.ok) throw new Error(`${n} could not be read (${r.status})`); return new Uint8Array(await r.arrayBuffer()); }, how);
const know = async () => { if (!photos) { photos = (await (await fetch(new URL('earth/sources.json', HOME))).json()).imagery; knowPhotos(photos); } return photos; }, about = f => JSON.parse(new TextDecoder().decode(f.get('about.json')));
const send = m => { const files = [...m.files].map(([n, b]) => [n, b.byteOffset || b.byteLength !== b.buffer.byteLength ? b.slice() : b]); return [{ ...m, files }, [...new Set(files.map(f => f[1].buffer))]]; };

const WORK = {
  // pieces: [{ id, box, only, around, name }]. box in metres of the place; without one, the whole place goes
  async pack({ pieces }, tell) {
    const out = [], left = new Set(), had = new Map(); await know();
    for (const [i, p] of pieces.entries()) {
      const say = (what, f = 0) => tell({ at: i, of: pieces.length, what, part: f }); await say('reading'); let g = had.get(p.id); if (!g) { had.clear(); had.set(p.id, g = gate(await folderOf(p.id, { finest: true }), { photos })); } for (const t of g.left) left.add(t);
      let files = g.files; const a = about(files), lean = !!p.box || p.around === false; if (lean) files = await cropPlace(files, { box: p.box || [-a.half, -a.half, a.half, a.half], only: p.only }, pics, { around: p.around !== false, name: p.name, lean: true, tell: say }); else if (p.name) files = new Map(files).set('about.json', new TextEncoder().encode(JSON.stringify({ ...a, name: p.name })));
      const r = await packPlace(files, pics, w => say(w === 'lists' || w === 'ground' ? 'packing' : w), lean), b = about(files); out.push({ about: { ...factsOf(b), sea: b.sea, outline: b.outline, outlines: b.outlines, only: b.only, parts: b.parts, counts: b.counts }, credits: g.credits, head: r.head, streams: r.streams });
    } const file = await writeFile(out, NOTICE); return [{ file, left: [...left], sizes: out.map(p => p.streams.reduce((s, c) => s + c.b.length, 0)) }, [file.buffer]];
  },
  async open({ file }) { await know(); opened = await readFile(new Uint8Array(file)); return [{ notice: opened.notice, pieces: opened.pieces.map(({ about, credits, size }) => ({ about, credits, size })) }]; },
  // the folder of piece i as it would be on its own, or put together with the place called into
  async unpack({ i, into, choice }, tell) {
    const p = opened.pieces[i], say = (what, part = 0) => tell({ what, part }), files = await unpackPlace(p, pics, say); const a = cleanAbout(about(files)); checkFiles(files, a); if (!into) return send({ files, about: a });
    const r = await mergePlaces(await folderOf(into), files, pics, { choice, tell: say }); if (!r.files) return [{ plan: r.plan, files: null }]; return send({ plan: r.plan, count: r.count, files: r.files, about: about(r.files) });
  },
};
self.onmessage = async ({ data: { id, what, ...m } }) => { let last = 0, seen = ''; const tell = async s => { const t = performance.now(), k = s.what + s.at; if (k === seen && t - last < 100) return; last = t; seen = k; postMessage({ id, step: s }); }; try { const [r, hand = []] = await WORK[what](m, tell); postMessage({ id, r }, hand); } catch (e) { postMessage({ id, error: e.message, trace: e.stack }); } };
