// Lists of buildings, roads and trees, written value by value. Every field learns on its own: a number is written as the step from the last one in the same field, a word as one that was there before when it was.
// Nothing here knows what the fields mean, so places from later versions with more fields fit as well. Reading gives back exactly what was written.
import { Bits, NUM, Reader, Writer, tree, whole } from './bits.js';

const KINDS = { num: 0, str: 1, arr: 2, obj: 3, yes: 4, no: 5, nil: 6, odd: 7 }, kindOf = v => v === null || v === undefined ? KINDS.nil : v === true ? KINDS.yes : v === false ? KINDS.no : typeof v === 'number' ? Number.isFinite(v) ? KINDS.num : KINDS.nil : typeof v === 'string' ? KINDS.str : Array.isArray(v) ? KINDS.arr : KINDS.obj;
const decimals = v => { for (let d = 0; d < 7; d++) { const s = v * 10 ** d, r = Math.round(s); if (Math.abs(r) < 2 ** 52 && r / 10 ** d === v) return d; } return -1; };
class Field {
  constructor(key) { this.key = key; this.kind = Bits(64); this.was = 0; this.kids = new Map(); this.shapes = new Map(); this.list = []; }
  kid(k) { let f = this.kids.get(k); if (!f) this.kids.set(k, f = new Field(k)); return f; }
  num() { return this.n ||= { m: Bits(32 * NUM), last: 0, d: null, dm: Bits(16), odd: Bits(1), step: 0 }; }
  str() { return this.s ||= { hit: Bits(2), words: [], known: new Map(), idx: Bits(NUM), len: Bits(NUM), a: null, was: 0 }; }
}
const enc = new TextEncoder(), dec = new TextDecoder();
function text(c, s, v, reading) { // letter by letter, guessed from the two before
  const b = reading ? null : enc.encode(v), n = whole(c, s.len, 0, reading ? 0 : b.length); if (reading && (n < 0 || n > 1e6)) throw new Error('This file is damaged'); const out = reading ? new Uint8Array(n) : b; s.a ||= new Map(); let p = 0, q = 0;
  for (let i = 0; i < n; i++) { const k = p * 256 + q; let m = s.a.get(k); if (!m) s.a.set(k, m = Bits(256)); out[i] = tree(c, m, 0, 8, reading ? 0 : out[i]); q = p; p = out[i]; } return reading ? dec.decode(out) : v;
}
function digits(c, f, v, reading, set = 0) { // set: situations that differ, such as the first point of a line and the others
  const s = f.num(); let d = reading ? 0 : decimals(v); if (c.bit(s.odd, 0, d < 0 ? 1 : 0)) { const b = new DataView(new ArrayBuffer(8)); if (!reading) b.setFloat64(0, v); b.setUint32(0, c.raw(b.getUint32(0), 32)); b.setUint32(4, c.raw(b.getUint32(4), 32)); return b.getFloat64(0); }
  if (s.d === null) s.d = tree(c, s.dm, 0, 3, d); else if (c.bit(s.dm, 9, d > s.d ? 1 : 0)) { const was = s.d; s.d = tree(c, s.dm, 0, 3, d); s.last *= 10 ** (s.d - was); } // the field needs more digits from here on
  const t = reading ? 0 : Math.round(v * 10 ** s.d), r = whole(c, s.m, (set * 8 + s.step) * NUM, t - s.last), x = s.last + r, a = Math.abs(r); s.step = a === 0 ? 0 : a < 8 ? 1 : a < 64 ? 2 : a < 512 ? 3 : a < 4096 ? 4 : a < 32768 ? 5 : a < 1e6 ? 6 : 7; s.last = x; return x / 10 ** s.d;
}
function word(c, f, v, reading) {
  const s = f.str(), at = reading ? -1 : s.known.get(v) ?? -1; if (c.bit(s.hit, s.was, at >= 0 ? 1 : 0)) { s.was = 1; const i = whole(c, s.idx, 0, reading ? 0 : at); if (!(i >= 0 && i < s.words.length)) throw new Error('This file is damaged'); return s.words[i]; }
  s.was = 0; const id = !reading && /^([a-z])([1-9]\d{0,14})$/.exec(v); if (c.bit(s.hit2 ||= Bits(1), 0, id ? 1 : 0)) { const l = tree(c, s.let ||= Bits(128), 0, 7, id ? id[1].charCodeAt(0) : 0), n = digits(c, f, id ? +id[2] : 0, reading); return String.fromCharCode(l) + n; } // the number of something on the map, such as w123456: never twice
  v = text(c, s, v, reading); s.known.set(v, s.words.length); s.words.push(v); return v;
}
const isPoint = q => Array.isArray(q) && q.length === 2 && Number.isFinite(q[0]) && Number.isFinite(q[1]) && decimals(q[0]) >= 0 && decimals(q[1]) >= 0;
// A line or an outline. Neighbours share corners and walls, so a point is often one that was there before, and then the next one as well; the fourth corner of a house often makes it a rectangle.
function points(c, f, v, n, reading, root) {
  const P = root.points ||= { x: [], y: [], at: new Map() }, s = f.pts ||= { same: Bits(32), far: Bits(NUM), was: 0 }, fx = f.kid('x'), fy = f.kid('y'), out = []; let before = -1, way = 1; s.was = 0;
  for (let i = 0; i < n; i++) {
    const p = reading ? null : v[i], now = P.x.length; let x, y, got = false, from = -1; const near = i ? 1 : 0;
    const is = j => j >= 0 && j < now && p[0] === P.x[j] && p[1] === P.y[j], take = j => { if (!(j >= 0 && j < now)) throw new Error('This file is damaged'); x = P.x[j]; y = P.y[j]; got = true; from = j; };
    if (before >= 0) for (const w of [way, -way]) { const j = before + w; if (j < 0 || j >= now || got) continue; if (c.bit(s.same, 8 + (w === way ? 0 : 4) + s.was, !reading && is(j) ? 1 : 0)) { take(j); way = w; } }
    if (!got) { const j = reading ? -1 : P.at.get(p[0] + ',' + p[1]) ?? -1; if (c.bit(s.same, 16 + near * 4 + s.was, j >= 0 && now - j < 1 << 17 ? 1 : 0)) take(now - whole(c, s.far, 0, reading ? 0 : now - j)); }
    if (!got) {
      const nx = fx.num(), ny = fy.num(), box = i === 3 && n === 4; if (i === 0 && s.home) { nx.last = Math.round(s.home[0] * 10 ** (nx.d ?? 0)); ny.last = Math.round(s.home[1] * 10 ** (ny.d ?? 0)); }
      const k = i === 0 ? 0 : box ? 2 : i === 1 ? 1 : 3; if (i) { const a = out[i - 1], o = box ? out[0] : a, b = box ? out[1] : a; nx.last = Math.round((a[0] + o[0] - b[0]) * 10 ** (nx.d ?? 0)); ny.last = Math.round((a[1] + o[1] - b[1]) * 10 ** (ny.d ?? 0)); }
      nx.step = s.step ? Math.min(7, s.step[k * 2]) : 0; x = digits(c, fx, reading ? 0 : p[0], reading, k); ny.step = Math.min(7, nx.step); y = digits(c, fy, reading ? 0 : p[1], reading, k); (s.step ||= new Uint8Array(8))[k * 2] = ny.step;
    }
    if (i === 0) s.home = [x, y]; s.was = (s.was * 2 + (got ? 1 : 0)) & 3; before = from; P.x.push(x); P.y.push(y); P.at.set(x + ',' + y, now); out.push([x, y]);
  } return out;
}
function value(c, f, v, reading, root, depth) {
  if (depth > 40) throw new Error('This file is damaged'); const k = tree(c, f.kind, f.was * 8, 3, reading ? 0 : kindOf(v)); f.was = k & 7;
  if (root.cost && !reading) { const n = c.n; const r = put(c, f, v, reading, root, depth, k); if (k < 2) { const p = f.path || f.key; root.cost.set(p, (root.cost.get(p) || 0) + c.n - n); } return r; } return put(c, f, v, reading, root, depth, k);
}
const safe = q => { if (q === '__proto__' || q === 'constructor' || q === 'prototype') throw new Error('This file is damaged'); return q; };
function put(c, f, v, reading, root, depth, k) {
  if (k === KINDS.num) return digits(c, f, v, reading); if (k === KINDS.str) return word(c, f, v, reading); if (k === KINDS.yes) return true; if (k === KINDS.no) return false; if (k === KINDS.nil) return null;
  if (k === KINDS.arr) {
    const l = f.len ||= { m: Bits(16 * NUM), was: 0 }, n = whole(c, l.m, Math.min(15, l.was) * NUM, reading ? 0 : v.length); l.was = n; if (reading && (n < 0 || (root.items += n) > 6e7)) throw new Error('This file is damaged'); const out = reading ? [] : v;
    const flat = n && n <= 8 ? c.bit(f.fm ||= Bits(1), 0, !reading && v.every(q => typeof q === 'number') ? 1 : 0) : 0; // a point or a colour: each place in it is a field of its own
    const line = n && !flat ? c.bit(f.pm ||= Bits(1), 0, !reading && v.every(isPoint) ? 1 : 0) : 0; if (line) return points(c, f, v, n, reading, root);
    for (let i = 0; i < n; i++) { const r = value(c, f.kid(flat ? i : '*'), reading ? 0 : v[i], reading, root, depth + 1); if (reading) out.push(r); } return out;
  }
  if (k !== KINDS.obj) throw new Error('This file is damaged');
  const keys = reading ? null : Object.keys(v).filter(q => v[q] !== undefined);
  if (c.bit(f.om ||= Bits(1), 0, !reading && keys.length > 24 ? 1 : 0)) { // a table with a name for every entry: all entries are alike
    const n = whole(c, f.mn ||= Bits(NUM), 0, reading ? 0 : keys.length), out = reading ? {} : v; if (reading && (n < 0 || (root.items += n) > 6e7)) throw new Error('This file is damaged');
    for (let i = 0; i < n; i++) { const q = safe(word(c, f.names ||= new Field('names'), reading ? '' : keys[i], reading)), r = value(c, f.kid('*'), reading ? 0 : v[q], reading, root, depth + 1); if (reading) out[q] = r; } return out;
  }
  const sign = reading ? '' : keys.join('\u0001'), S = f.sh ||= { m: Bits(256 * 8), was: 0, more: Bits(NUM) }; let i = reading ? 0 : f.shapes.get(sign) ?? -1; i = tree(c, S.m, Math.min(7, S.was) * 256, 8, i < 0 || i > 254 ? 255 : i); S.was = i; let names;
  if (i === 255) { const n = whole(c, S.more, 0, reading ? 0 : keys.length); if (reading && (n < 0 || n > 2e5)) throw new Error('This file is damaged'); names = []; for (let q = 0; q < n; q++) names.push(word(c, root.names, reading ? '' : keys[q], reading)); if (f.list.length < 255) { f.shapes.set(names.join('\u0001'), f.list.length); f.list.push(names); } } else names = f.list[i]; if (!names) throw new Error('This file is damaged');
  const out = reading ? {} : v; for (const q of names) { safe(q); const r = value(c, f.kid(q), reading ? 0 : v[q], reading, root, depth + 1); if (reading) out[q] = r; } return out;
}
export function writeJson(v, cost = null) { const c = new Writer(), root = { items: 0, names: new Field('names'), cost }; value(c, new Field(''), v, false, root, 0); return c.end(); }
export function readJson(b) { const root = { items: 0, names: new Field('names') }; return value(new Reader(b), new Field(''), 0, true, root, 0); }
