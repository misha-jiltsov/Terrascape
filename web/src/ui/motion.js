// Motion that can be interrupted at any moment: everything starts from where it is now, never from where it was meant to be.
export const still = matchMedia('(prefers-reduced-motion: reduce)');
const TIME = 200, EASE = 'cubic-bezier(.2,.7,.2,1)';

// A critically damped spring: settles in about 200 ms without overshooting, and keeps its speed when the target changes.
export class Spring {
  constructor(v) { this.value = v; this.target = v; this.speed = 0; }
  get moving() { return this.value !== this.target; }
  to(v, now = false) { this.target = v; if (now || still.matches) { this.value = v; this.speed = 0; } }
  step(dt) {
    if (!this.moving) return false; const w = 36, d = this.value - this.target, k = this.speed + w * d, e = Math.exp(-w * dt);
    this.value = this.target + (d + k * dt) * e; this.speed = (this.speed - w * k * dt) * e;
    if (Math.abs(this.value - this.target) < .5 && Math.abs(this.speed) < 30) { this.value = this.target; this.speed = 0; } return true;
  }
}

// Runs a change to the page, then lets the given elements glide from their old places to the new ones.
export function flip(elements, change) {
  const list = [...elements], old = list.map(e => e.getBoundingClientRect()); change(); if (still.matches) return;
  list.forEach((e, i) => { if (!e.isConnected) return; for (const a of e.getAnimations()) if (a.id === 'flip') a.cancel(); const r = e.getBoundingClientRect(), x = old[i].left - r.left, y = old[i].top - r.top; if (!old[i].width || !r.width || (!x && !y)) return; e.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: TIME, easing: EASE, id: 'flip' }); });
}

// The name of the chosen thing travels from where it was chosen to its place in the Properties panel.
let ghost = null;
export function travel(text, from, target) {
  ghost?.remove(); ghost = null; if (still.matches || !from || !target) return;
  const to = target.getBoundingClientRect(); if (!to.width || to.right < 0 || to.left > innerWidth || to.bottom > innerHeight) return;
  const g = ghost = document.createElement('div'); g.className = 'ghost'; g.textContent = text; document.body.append(g); const r = g.getBoundingClientRect();
  const a = g.animate([{ transform: `translate(${from.x}px,${from.y - r.height / 2}px)`, opacity: .95 }, { transform: `translate(${to.left}px,${to.top}px)`, opacity: .95, offset: .85 }, { transform: `translate(${to.left}px,${to.top}px)`, opacity: 0 }], { duration: 230, easing: EASE });
  a.onfinish = a.oncancel = () => { g.remove(); if (ghost === g) ghost = null; };
}
