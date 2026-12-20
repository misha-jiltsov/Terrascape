// Finds windows, doors, garage doors and steps in a picture with Grounding DINO, an open model (Apache 2.0) that runs on this computer:
// on the graphics card where there is one it can use (about half a second a question), else on the processor (about ten).
import { AutoModelForZeroShotObjectDetection, AutoProcessor, env } from '@huggingface/transformers';
env.cacheDir = process.env.TERRASCAPE_MODELS || 'data/models';
const ID = 'onnx-community/grounding-dino-tiny-ONNX', ASK = { window: 'window.', door: 'front door.', garage: 'garage door.', steps: 'stairs.', shop: 'shop window.', balcony: 'balcony.', column: 'column.' }; // one question each: asked together, the model answers "window" for everything
let model, processor;
async function load() {
  const warn = console.warn; console.warn = () => {}; processor = await AutoProcessor.from_pretrained(ID); for (const device of process.platform === 'win32' ? ['dml', 'cpu'] : ['cpu']) try { model = await AutoModelForZeroShotObjectDetection.from_pretrained(ID, { dtype: 'fp32', device }); break; } catch (e) { if (device === 'cpu') throw e; } console.warn = warn;
}
// Answers [{ k, s, b: [left, top, right, bottom] in pixels }]
export async function findParts(image, least = .2) {
  if (!model) await load(); const px = await processor.image_processor(image), out = [], sig = v => 1 / (1 + Math.exp(-v));
  for (const [k, text] of Object.entries(ASK)) {
    const inputs = processor.tokenizer(text), { logits, pred_boxes } = await model({ ...inputs, ...px }), [, n, m] = logits.dims, words = inputs.input_ids.dims[1] - 3; // without the two marks at the ends and the full stop
    for (let q = 0; q < n; q++) { let s = 0; for (let i = 1; i <= words; i++) s = Math.max(s, sig(logits.data[q * m + i])); if (s < least) continue; const [cx, cy, w, h] = pred_boxes.data.subarray(q * 4, q * 4 + 4); out.push({ k, s, b: [(cx - w / 2) * image.width, (cy - h / 2) * image.height, (cx + w / 2) * image.width, (cy + h / 2) * image.height] }); }
  }
  return out;
}
