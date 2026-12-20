// Labels every pixel of each street photo (sky, building, plants, window, door, ground, things in the way) with DETR, an open model (Apache 2.0) that runs on this computer.
// Result per photo: data/photos/<id>.lab = width, height (uint16), then one class per pixel at half the photo's size.
import fs from 'node:fs';
import { env, pipeline, RawImage } from '@huggingface/transformers';
env.cacheDir = process.env.TERRASCAPE_MODELS || 'data/models';
export const K = { other: 0, sky: 1, building: 2, plant: 3, window: 4, door: 5, ground: 6, object: 7 };
// the model's own names; the numbered ones are COCO panoptic "stuff" classes that the converted model left unnamed
const NAMED = { LABEL_187: 'sky', LABEL_197: 'building', LABEL_184: 'plant', LABEL_193: 'plant', LABEL_191: 'ground', LABEL_194: 'ground', LABEL_199: 'building', LABEL_198: 'plant', house: 'building', roof: 'building', 'window-other': 'window', 'window-blind': 'window', 'door-stuff': 'door', road: 'ground', stairs: 'building', flower: 'plant', gravel: 'ground', sand: 'ground', 'wall-brick': 'building', 'wall-stone': 'building', 'wall-tile': 'building', 'wall-wood': 'building' };
let model;
// without its memory pool the model needs 0.3 GB instead of 1.9, and gives the same answer in 2.7 seconds instead of 1.3
async function load() { const warn = console.warn; console.warn = () => {}; model = await pipeline('image-segmentation', 'Xenova/detr-resnet-50-panoptic', { dtype: 'fp32', device: 'cpu', session_options: { enableCpuMemArena: false, enableMemPattern: false, intraOpNumThreads: 2 } }); model.processor.image_processor.size = { shortest_edge: 480, longest_edge: 760 }; console.warn = warn; }
export async function label(file) {
  const out = file.replace(/\.jpg$/, '.lab'); if (fs.existsSync(out)) return out; if (!model) await load();
  const full = await RawImage.read(file), image = Math.max(full.width, full.height) > 760 ? await full.resize(...(s => [Math.round(full.width * s), Math.round(full.height * s)])(760 / Math.max(full.width, full.height))) : full, warn = console.warn; console.warn = () => {}; const parts = await model(image); console.warn = warn; // the model looks at 760 pixels anyway
  const w = full.width >> 1, h = full.height >> 1, sx = image.width / w, sy = image.height / h, buf = Buffer.alloc(4 + w * h); buf.writeUInt16LE(w, 0); buf.writeUInt16LE(h, 2);
  // whole surfaces first, then smaller things on top of them
  for (const p of parts.sort((a, b) => (K[NAMED[b.label]] || 9) === K.window ? -1 : (K[NAMED[a.label]] || 9) === K.window ? 1 : 0)) { const k = K[NAMED[p.label] || 'object']; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (p.mask.data[Math.min(p.mask.height - 1, y * sy | 0) * p.mask.width + Math.min(p.mask.width - 1, x * sx | 0)]) buf[4 + y * w + x] = k; }
  fs.writeFileSync(out + '.new', buf); fs.renameSync(out + '.new', out); return out;
}
export const readLabels = file => { const b = fs.readFileSync(file); return { w: b.readUInt16LE(0), h: b.readUInt16LE(2), k: b.subarray(4) }; };
