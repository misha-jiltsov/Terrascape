// Small helpers shared by every part.
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const pause = () => new Promise(r => setTimeout(r, 20)); // lets the browser draw before heavy work
