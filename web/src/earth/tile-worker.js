// Fetches and unpacks map tiles away from the main thread, so the picture never waits for them.
const running = new Map();
const size = 256, pad = new OffscreenCanvas(size, size), g = pad.getContext('2d', { willReadFrequently: true }), small = new OffscreenCanvas(16, 16), s = small.getContext('2d', { willReadFrequently: true });

// The colours of a height tile are numbers: red and green are whole metres, blue is the fraction.
function heights(bitmap) {
  g.clearRect(0, 0, size, size); g.drawImage(bitmap, 0, 0); const d = g.getImageData(0, 0, size, size).data, out = new Float32Array(size * size);
  for (let i = 0; i < out.length; i++) out[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768; return out;
}
// The United States photos are pure black where there is no photo. Other servers send squares of one colour, or white ones.
function hasHoles(bitmap) { s.imageSmoothingEnabled = false; s.drawImage(bitmap, 0, 0, 16, 16); const d = s.getImageData(0, 0, 16, 16).data; let n = 0, white = 0, same = 0; for (let i = 0; i < d.length; i += 4) { if (!d[i] && !d[i + 1] && !d[i + 2]) n++; if (d[i] > 253 && d[i + 1] > 253 && d[i + 2] > 253) white++; if (d[i] === d[0] && d[i + 1] === d[1] && d[i + 2] === d[2]) same++; } return n > 4 || white > 120 || same === 256; }

onmessage = async ({ data: { id, url, kind, holes, stop } }) => {
  if (stop) { running.get(id)?.abort(); return; }
  const c = new AbortController(); running.set(id, c);
  try {
    const r = await fetch(url, { signal: c.signal, credentials: 'omit', referrerPolicy: 'strict-origin-when-cross-origin' });
    if (r.status === 404) return postMessage({ id, missing: true }); if (r.status === 403 || r.status === 429 || r.status === 503 || r.headers.get('content-type')?.startsWith('text/html')) return postMessage({ id, refused: r.status }); if (!r.ok) throw new Error(`answered ${r.status}`);
    const blob = await r.blob(), bitmap = await createImageBitmap(blob, kind === 'height' ? { colorSpaceConversion: 'none', premultiplyAlpha: 'none' } : {});
    if (kind === 'height') { const h = heights(bitmap); bitmap.close(); postMessage({ id, heights: h, bytes: blob.size }, [h.buffer]); }
    else if (holes && hasHoles(bitmap)) { bitmap.close(); postMessage({ id, missing: true, bytes: blob.size }); }
    else postMessage({ id, bitmap, bytes: blob.size }, [bitmap]);
  } catch (e) { postMessage({ id, stopped: c.signal.aborted, error: e.message }); } finally { running.delete(id); }
};
