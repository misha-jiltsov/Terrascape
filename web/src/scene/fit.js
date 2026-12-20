// Fits the parts of one front together, so that none goes through another (0.9.36). facade.js first gives every part its own room (the rows below), then draws the front into a list;
// what still meets is cut here: where two parts overlap, the one that stands out less ends at the edge of the other. Nothing of that can be seen except that the edge is clean.
import { collect } from './houseShapes.js';

const EPS = .003, SLIVER = .012;
// rows: the bands, ledges and the base that run along a front, as [from, to] up the wall. Answers the free room around height v
export const freeRoom = (rows, v, lo, hi) => { for (const [a, b] of rows) { const m = (a + b) / 2; if (m < v) lo = Math.max(lo, b); else hi = Math.min(hi, a); } return [lo, hi]; };

// How much room the thing over a window needs: [up, to each side]
export const headRoom = (kind, w) => ({ stone: [.3, .17], soldier: [.25, .13], voussoir: [.25, .13], steel: [.21, .11], cap: [.21, .18], band: [.14, .14], cornice: [.31, .25], pediment: [.32 + Math.min(.5, w * .3), .25] }[kind] || [0, 0]);
const LESS = { pediment: 'cornice', cornice: 'band', band: '', stone: '', soldier: '', voussoir: '', steel: '', cap: '' };
export const headThatFits = (kind, w, up, side) => { while (kind) { const [a, b] = headRoom(kind, w); if (a <= up && b <= side) break; kind = LESS[kind] || ''; } return kind; };

// b without the part of it that lies behind or inside a
const without = (b, a) => { const out = [], { u0, u1, v0, v1 } = b, l = Math.max(u0, a.u0), r = Math.min(u1, a.u1), d = Math.max(v0, a.v0), t = Math.min(v1, a.v1), add = (u0, u1, v0, v1) => { if (u1 - u0 > SLIVER && v1 - v0 > SLIVER) out.push({ ...b, u0, u1, v0, v1 }); };
  if (u1 - u0 >= v1 - v0) { add(u0, l, v0, v1); add(r, u1, v0, v1); add(l, r, v0, d); add(l, r, t, v1); } else { add(u0, u1, v0, d); add(u0, u1, t, v1); add(u0, l, d, t); add(r, u1, d, t); } return out; };
const meet = (a, b) => a.u0 < b.u1 - EPS && a.u1 > b.u0 + EPS && a.v0 < b.v1 - EPS && a.v1 > b.v0 + EPS && a.w0 < b.w1 - EPS && a.w1 > b.w0 + EPS;

export class Fitting {
  // f: the frame of the wall; parts drawn on any other frame are let through
  constructor(f) { this.f = f; this.list = []; this.own = -1; this.run = false; this.back = collect((B, f, u0, u1, v0, v1, w0, w1, k, s, made) => { if (f !== this.f) return false; this.list.push({ B, u0, u1, v0, v1, w0, w1, k, s, made, own: this.own, run: this.run, n: this.list.length }); return true; }); }
  // holes: the openings. Parts of another thing may not stand in front of them, nor beyond the ends of the wall
  done(holes) {
    collect(this.back); const L = this.f.L, bins = new Map(), each = (b, fn) => { for (let x = Math.floor(b.u0 / 1.5); x <= Math.floor(b.u1 / 1.5); x++) for (let y = Math.floor(b.v0 / 1.5); y <= Math.floor(b.v1 / 1.5); y++) fn(x * 9973 + y); }, put = b => each(b, k => (bins.get(k) || bins.set(k, []).get(k)).push(b));
    holes.forEach((o, i) => put({ u0: o.u0, u1: o.u1, v0: o.v0, v1: o.v1, w0: -2, w1: .3, hole: i }));
    const inner = [], outer = []; for (const b of this.list) { const d = holes[b.own]?.d; if (d && d < .12 && Math.abs(b.w0 + d) < .002 && b.w1 > -.01) b.w1 = Math.max(b.w0 + .008, -.01); /* a shallow hole: bars and frames stay inside it */ if (b.w1 <= .012) inner.push(b); else { if (!b.run) { b.u0 = Math.max(0, b.u0); b.u1 = Math.min(L, b.u1); if (b.u1 - b.u0 < .004) continue; } outer.push(b); } }
    outer.sort((a, b) => b.w1 - a.w1 || a.w0 - b.w0 || a.n - b.n); const out = inner; let cut = 0;
    for (const b of outer) { let bits = [b]; const seen = new Set(); each(b, k => { for (const a of bins.get(k) || []) { if (seen.has(a) || !bits.length) continue; seen.add(a); if (a.hole !== undefined && (a.hole === b.own || b.w0 > .28)) continue; if (a.hole === undefined && a.w0 > b.w0 + .035 && a.w1 - a.w0 < .1) continue; const next = []; for (const q of bits) if (meet(a, q)) { cut++; next.push(...without(q, a)); } else next.push(q); bits = next; } }); for (const q of bits) { put(q); out.push(q); } }
    for (const b of out) b.B.boxes.put(this.f, b.u0, b.u1, b.v0, b.v1, b.w0, b.w1, b.k, b.made, b.s); return cut;
  }
  drop() { collect(this.back); }
}
