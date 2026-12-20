// Pictures for the tests of web/src/share, which run in Node: the app itself uses the browser's own reader and writer of pictures.
import sharp from 'sharp';
export const pics = {
  async decode(b) { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { w: info.width, h: info.height, data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length) }; },
  async encode(d, w, h, q) { return new Uint8Array(await sharp(Buffer.from(d.buffer, d.byteOffset, d.byteLength), { raw: { width: w, height: h, channels: 4 } }).removeAlpha().webp({ quality: Math.round(q * 100) }).toBuffer()); },
};
export async function folder(path, fs) { const out = new Map(), walk = async (d, at) => { for (const f of await fs.readdir(d, { withFileTypes: true })) { if (f.isDirectory()) await walk(`${d}/${f.name}`, at + f.name + '/'); else out.set(at + f.name, new Uint8Array(await fs.readFile(`${d}/${f.name}`))); } }; await walk(path, ''); return out; }
