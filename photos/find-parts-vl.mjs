// The better photo reader, chosen in the app: Qwen3-VL 2B (Alibaba's Qwen team, Apache 2.0), an open model that looks at a picture and answers in words.
// It runs on this computer, in the ONNX build of onnx-community, 4-bit weights (about 1.4 GB, downloaded only when the user turns it on: get-reader.mjs).
// Asked where the windows, doors and so on are, it answers boxes; they go through the same checks as those of find-parts.mjs (two photos have to agree).
// FRONTS_READER=standin runs the same path with find-parts.mjs answering in its place, so that this can be tested without the download.
import { AutoProcessor, Qwen3VLForConditionalGeneration, env } from '@huggingface/transformers';
env.cacheDir = process.env.TERRASCAPE_MODELS || 'data/models';
const SIDE = 768; // pixels: larger pictures make the model much slower and see no more
export const ID = 'onnx-community/Qwen3-VL-2B-Instruct-ONNX', FULL = process.env.FRONTS_VL_DTYPE === 'q4', DTYPE = FULL ? { embed_tokens: 'q4', vision_encoder: 'q4', decoder_model_merged: 'q4' } : { embed_tokens: 'q4f16', vision_encoder: 'q4f16', decoder_model_merged: 'q4f16' }, SIZE = FULL ? 1.53e9 : 1.39e9; // q4: 4-bit weights, sums in full precision, for cards that cannot run half precision
const KINDS = { window: 'window', door: 'door', 'front door': 'door', 'garage door': 'garage', garage: 'garage', 'shop window': 'shop', shopfront: 'shop', balcony: 'balcony', stairs: 'steps', steps: 'steps', column: 'column' };
const ASK = 'Find every window, front door, garage door, shop window, balcony, stairs and column on this building front. Answer only with JSON: a list of {"label": ..., "bbox_2d": [x1, y1, x2, y2]}.';
let model, processor; export let used = ''; // where it runs: dml (the graphics card) or cpu
// Only on the graphics card. Some cards cannot run its text part (MultiHeadAttention in half precision, seen on the test laptop in 0.9.21); on the processor
// one photo then took over 20 minutes with every core busy, so it says it cannot and the standard reader takes over. FRONTS_VL_SLOW=1 allows the processor, for tests
const PLACES = process.env.FRONTS_VL_SLOW ? (process.platform === 'win32' ? ['dml', { vision_encoder: 'dml', embed_tokens: 'cpu', decoder_model_merged: 'cpu' }, 'cpu'] : ['cpu']) : process.platform === 'win32' ? ['dml'] : [], SLOW = 180; // seconds a photo may take
const unable = why => Object.assign(new Error(`The better reader cannot run on this computer: ${why}`), { unable: true });
let tried = 0;
export async function load(progress_callback) {
  if (!PLACES.length) throw unable('it needs a graphics card'); processor ||= await AutoProcessor.from_pretrained(ID, { progress_callback });
  for (; tried < PLACES.length; tried++) { const device = PLACES[tried]; try { model = await Qwen3VLForConditionalGeneration.from_pretrained(ID, { dtype: DTYPE, device, progress_callback }); used = typeof device === 'string' ? device : 'dml+cpu'; return; } catch (e) { if (tried === PLACES.length - 1) throw unable(e.message.split('\n')[0].slice(0, 160)); } }
}
// The model gives boxes on a scale of 0 to 1000 across and down the picture. Answers [{ k, s, b: [left, top, right, bottom] in pixels }]; it gives no sureness, so each counts as .5
export function readAnswer(text, width, height) {
  const json = String(text).match(/\[[\s\S]*\]/)?.[0]; let list = []; try { list = JSON.parse(json); } catch { return []; }
  return list.flatMap(q => { const k = KINDS[String(q?.label || '').toLowerCase().trim()], b = q?.bbox_2d; if (!k || !Array.isArray(b) || b.length !== 4 || !b.every(Number.isFinite)) return []; const [x1, y1, x2, y2] = b.map(v => Math.min(1000, Math.max(0, v)) / 1000); if (x2 <= x1 || y2 <= y1) return []; return [{ k, s: .5, b: [x1 * width, y1 * height, x2 * width, y2 * height] }]; });
}
export async function findParts(image) {
  if (process.env.FRONTS_READER === 'standin') { const { findParts: stand } = await import('./find-parts.mjs'); return stand(image); }
  if (!model) await load(); const W = image.width, H = image.height, big = Math.max(W, H); if (big > SIDE) image = await image.resize(Math.round(W * SIDE / big), Math.round(H * SIDE / big)); /* the boxes come on a scale of 1000, so they fit the picture at its full size */ let said;
  const t = Date.now(); for (;;) try { said = await ask(image); break; } catch (e) { if (tried >= PLACES.length - 1) throw unable(/MultiHeadAttention/.test(e.message) ? 'the graphics card cannot run its text part' : e.message.split('\n')[0].slice(0, 160)); await model.dispose?.(); model = null; tried++; await load(); } /* this card cannot: the next place */
  if (!process.env.FRONTS_VL_SLOW && (Date.now() - t) / 1000 > SLOW) throw unable(`one photo took ${Math.round((Date.now() - t) / 1000)} s`); if (process.env.FRONTS_SAY) console.error(said); return readAnswer(said, W, H);
}
async function ask(image) {
  const chat = [{ role: 'user', content: [{ type: 'image' }, { type: 'text', text: ASK }] }], text = processor.apply_chat_template(chat, { add_generation_prompt: true }), inputs = await processor(text, image);
  const out = await model.generate({ ...inputs, max_new_tokens: 1200, do_sample: false }), said = processor.batch_decode(out.slice(null, [inputs.input_ids.dims.at(-1), null]), { skip_special_tokens: true })[0];
  return said;
}
