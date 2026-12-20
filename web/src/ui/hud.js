// What lies over the 3D view while someone walks or flies: a small sign that says which of the two, and a cross in the middle while the mouse is caught.
import { h } from './dom.js';

export function createHud(camera) {
  const sign = h('div', { class: 'way', role: 'status' }), cross = h('div', { class: 'cross', 'aria-hidden': 'true' }); document.body.append(sign, cross); let last = '';
  return { update(shown, r) {
    const on = shown && camera.mode !== 'free' && r.w > 60, key = on ? [camera.mode, camera.locked, r.x, r.y, r.w, r.h].join() : ''; if (key === last) return; last = key; sign.hidden = !on; cross.hidden = !on || !camera.locked; if (!on) return;
    sign.textContent = camera.mode === 'walk' ? 'Walking' : 'Flying'; sign.style.left = cross.style.left = `${r.x + r.w / 2}px`; sign.style.top = `${r.y + r.h - 36}px`; cross.style.top = `${r.y + r.h / 2}px`;
  } };
}
