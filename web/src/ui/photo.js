// The photo mode: one still picture of the present view, built up from many (see photo() in render/hyper.js). It refines in the main view, with a small bar below it.
import { h, download } from './dom.js';
import { log } from '../core/log.js';
import { U } from '../render/materials.js';

export const LOOKS = { quick: ['Quick', 2560, 64], fine: ['Fine', 3840, 256] }; // name, width in pixels, how many pictures make one
export function createPhoto({ settings, viewer, camera, viewports, ready }) {
  const text = h('span'), meter = h('progress', { max: '1', value: '0' }), act = h('button', { type: 'button', class: 'small main' }), other = h('button', { type: 'button', class: 'small' }), bar = h('div', { class: 'again-bar photo-bar', role: 'status', hidden: true }, text, meter, act, other); document.body.append(bar);
  let busy = false, stop = false; const pause = t => new Promise(r => setTimeout(r, t));
  const close = () => { bar.hidden = true; act.onclick = other.onclick = null; };
  const P = {
    get busy() { return busy; }, stop() { stop = true; },
    async take(kind = 'quick') {
      if (busy || !ready()) return null; const [name, width, count] = LOOKS[kind], before = { real: settings.live.real, overlay: settings.live.overlay }, split = viewer.split, began = performance.now(); stop = false;
      text.textContent = 'Getting ready for the photo…'; meter.hidden = false; meter.removeAttribute('value'); act.hidden = true; other.textContent = 'Stop'; other.onclick = P.stop; bar.hidden = false; let photo = null;
      try {
        // the photo is taken with the Hyper-real look, whatever is chosen
        viewer.split = 0; settings.set('overlay', 'off', false); settings.set('real', { look: 'hyper', ...(before.real?.textures === 0 ? { textures: 0 } : {}) }, false);
        for (let i = 0; i < 100 && !stop; i++) { await pause(100); if (viewer.fine && (before.real?.textures === 0 || U.surf.value.image.width === 2048)) break; } if (!viewer.fine) throw new Error('The Hyper-real look could not be started.');
        busy = true; const r = viewports.main; photo = stop ? null : await viewer.hyper.photo(camera.cam, { x: r.x, bottom: innerHeight - r.y - r.h, w: r.w, h: r.h }, { width, count, onStep: (i, n) => { text.textContent = `Taking the photo, ${Math.round(i / n * 100)}%`; meter.value = i / n; return !stop; } });
      } catch (e) { log(`The photo could not be taken. ${e.message}`, 'error'); text.textContent = 'The photo could not be taken.'; meter.hidden = true; other.textContent = 'Close'; other.onclick = close; }
      finally { busy = false; viewer.split = split; settings.set('overlay', before.overlay, false); settings.set('real', before.real, false); viewer.refresh(); }
      if (!photo) { if (stop) close(); return null; }
      const { w, h: high, pixels } = photo, c = h('canvas'); c.width = w; c.height = high; const row = w * 4, up = new Uint8ClampedArray(pixels.length); for (let y = 0; y < high; y++) up.set(pixels.subarray(y * row, (y + 1) * row), (high - 1 - y) * row); for (let o = 3; o < up.length; o += 4) up[o] = 255; c.getContext('2d').putImageData(new ImageData(up, w, high), 0, 0);
      const took = Math.round((performance.now() - began) / 1000); log(`Took a photo, ${w} × ${high}, in ${took} seconds`); text.textContent = `${name} photo ready: ${w} × ${high}, ${took} s`; meter.hidden = true; act.hidden = false; act.textContent = 'Save'; other.textContent = 'Discard'; other.onclick = close;
      act.onclick = () => c.toBlob(b => { if (b) download(b, `terrascape-photo-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.png`); close(); }, 'image/png'); return c;
    },
  };
  return P;
}
