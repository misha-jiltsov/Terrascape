// A range coder that learns while it works: every yes or no is predicted from what came before in the same situation, and a good guess costs almost nothing. The reader makes the same guesses, so nothing has to be written down about them.
// Each guess is the mean of a quick learner and a slow one. Both sides run exactly the same whole-number arithmetic, so the result is the same on every computer.

export const Bits = n => { const a = new Uint16Array(n * 2).fill(32768); return a; }; // n situations

export class Writer {
  constructor() { this.b = new Uint8Array(65536); this.n = 0; this.lo = 0; this.hi = 0xffffffff; }
  byte(v) { if (this.n === this.b.length) { const b = new Uint8Array(this.n * 2); b.set(this.b); this.b = b; } this.b[this.n++] = v; }
  bit(m, i, y) {
    i *= 2; const a = m[i], b = m[i + 1], r = this.hi - this.lo, x = this.lo + Math.floor(r / 65536) * (((a + b) >> 1) | 1);
    if (y) { this.hi = x; m[i] = a + ((65535 - a) >> 4); m[i + 1] = b + ((65535 - b) >> 7); } else { this.lo = x + 1; m[i] = a - (a >> 4); m[i + 1] = b - (b >> 7); }
    this.move(); return y;
  }
  raw(v, n) { for (let i = n - 1; i >= 0; i--) { const x = this.lo + Math.floor((this.hi - this.lo) / 2); if (Math.floor(v / 2 ** i) % 2) this.hi = x; else this.lo = x + 1; this.move(); } return v; }
  move() { while (((this.lo ^ this.hi) & 0xff000000) === 0) { this.byte(this.hi >>> 24); this.lo = (this.lo << 8) >>> 0; this.hi = ((this.hi << 8) | 255) >>> 0; }
    while (this.hi - this.lo < 65536 * 4) { // the two ends meet across a byte border: cut the larger side off
      const cut = (this.hi & 0xffff0000) >>> 0; if (cut - this.lo > this.hi - cut) this.hi = cut - 1; else this.lo = cut; while (((this.lo ^ this.hi) & 0xff000000) === 0) { this.byte(this.hi >>> 24); this.lo = (this.lo << 8) >>> 0; this.hi = ((this.hi << 8) | 255) >>> 0; } } }
  end() { for (let i = 0; i < 4; i++) { this.byte(this.lo >>> 24); this.lo = (this.lo << 8) >>> 0; } return this.b.slice(0, this.n); }
}
export class Reader {
  constructor(b) { this.b = b; this.n = 0; this.lo = 0; this.hi = 0xffffffff; this.x = 0; for (let i = 0; i < 4; i++) this.x = ((this.x << 8) | this.next()) >>> 0; }
  next() { if (this.n > this.b.length + 64) throw new Error('This file is damaged: it ends too early'); return this.n < this.b.length ? this.b[this.n++] : (this.n++, 0); }
  bit(m, i) {
    i *= 2; const a = m[i], b = m[i + 1], r = this.hi - this.lo, x = this.lo + Math.floor(r / 65536) * (((a + b) >> 1) | 1), y = this.x <= x ? 1 : 0;
    if (y) { this.hi = x; m[i] = a + ((65535 - a) >> 4); m[i + 1] = b + ((65535 - b) >> 7); } else { this.lo = x + 1; m[i] = a - (a >> 4); m[i + 1] = b - (b >> 7); }
    this.move(); return y;
  }
  raw(_, n) { let v = 0; for (let i = 0; i < n; i++) { const x = this.lo + Math.floor((this.hi - this.lo) / 2), y = this.x <= x ? 1 : 0; if (y) this.hi = x; else this.lo = x + 1; v = v * 2 + y; this.move(); } return v; }
  shift() { this.lo = (this.lo << 8) >>> 0; this.hi = ((this.hi << 8) | 255) >>> 0; this.x = ((this.x << 8) | this.next()) >>> 0; }
  move() { while (((this.lo ^ this.hi) & 0xff000000) === 0) this.shift(); while (this.hi - this.lo < 65536 * 4) { const cut = (this.hi & 0xffff0000) >>> 0; if (cut - this.lo > this.hi - cut) this.hi = cut - 1; else this.lo = cut; while (((this.lo ^ this.hi) & 0xff000000) === 0) this.shift(); } }
}

// A symbol of n bits, first bit first: 2^n situations from `at` on. The same call writes (c = Writer) and reads (c = Reader, v is ignored).
export function tree(c, m, at, n, v) { let k = 1; for (let i = n - 1; i >= 0; i--) k = k * 2 + c.bit(m, at + k, (v >> i) & 1); return k - (1 << n); }
// A whole number of any size up to 2^53, small ones cheap. Needs NUM situations from `at` on.
export const NUM = 64 + 1 + 64 * 8;
export function whole(c, m, at, v, seen = 0) {
  const neg = v < 0, a = neg ? -v : v; let n = 0; if (a) n = a < 2147483648 ? 32 - Math.clz32(a) : Math.floor(Math.log2(a)) + 1; n = tree(c, m, at, 6, n); if (!n) return 0;
  const s = c.bit(m, at + 64, neg ? 1 : 0); let r = 1, k = 1; const top = Math.min(3, n - 1);
  for (let i = 0; i < top; i++) { const y = c.bit(m, at + 65 + n * 8 + k - 1, Math.floor(a / 2 ** (n - 2 - i)) % 2); k = k * 2 + y; r = r * 2 + y; }
  const rest = n - 1 - top; if (rest) r = r * 2 ** rest + c.raw(rest ? a % 2 ** rest : 0, rest); return s ? -r : r;
}
