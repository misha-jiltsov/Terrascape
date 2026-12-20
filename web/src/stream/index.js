// Streaming: workers that prepare pieces of a place, a queue that hands finished pieces to the graphics chip a few at a time,
// and a budget for graphics memory. Whatever has not been looked at for longest is let go first.

// Workers that know the same things. run() answers a promise. busy: jobs sent and not yet answered
export function createPool(count, start) {
  const waiting = new Map(), all = Array.from({ length: count }, () => { const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.load = 0; w.onerror = e => { for (const [id, j] of waiting) if (j.w === w) { waiting.delete(id); j.no(new Error('A background worker stopped: ' + e.message)); } w.load = 0; }; w.onmessage = ({ data: m }) => { const j = waiting.get(m.id); if (!j) return; waiting.delete(m.id); w.load--; P.done++; P.ms += m.took || 0; m.error ? j.no(new Error(m.error)) : j.ok(m.r); }; return w; }); let id = 0;
  const send = (w, job, hand = []) => new Promise((ok, no) => { waiting.set(++id, { w, ok, no }); w.load++; w.postMessage({ ...job, ticket: id }, hand); });
  const P = { count, done: 0, ms: 0, get busy() { return waiting.size; }, get room() { return waiting.size < count * 2; }, started: Promise.all(all.map(w => send(w, start))), run: (job, hand) => send(all.reduce((a, b) => b.load < a.load ? b : a), job, hand) };
  return P;
}

// parts: things that can let go of memory. Each has a name, used (bytes), count, queue, and trim(bytes), which frees what is not on screen and answers how much.
export function createStreaming({ cores = navigator.hardwareConcurrency || 4 } = {}) {
  const parts = [], fresh = [], pools = []; let budget = 1e9, fixed = 0, pressure = 1, freed = 0, next = 0, calm = 0;
  const S = {
    parts, pools, ms: 3, cores, onDecision() {}, onPressure() {}, get budget() { return budget; }, set budget(v) { budget = v; calm = 0; }, set fixed(v) { fixed = v; }, get fixed() { return fixed; }, get pressure() { return pressure; }, get freed() { return freed; },
    get used() { return fixed + parts.reduce((s, p) => s + p.used, 0); }, get queue() { return fresh.length + parts.reduce((s, p) => s + p.queue, 0); }, get chunks() { return parts.reduce((s, p) => s + p.count, 0); }, get active() { return pools.reduce((s, p) => s + p.busy, 0); },
    pool(n, start) { const p = createPool(n, start); pools.push(p); return p; },
    // work that must happen on the page itself: making a mesh and sending it to the graphics chip
    later(f, first) { first ? fresh.unshift(f) : fresh.push(f); },
    // Called once per frame. Stops as soon as its share of the frame is used up. Answers whether something changed.
    step(now, ms = S.ms) {
      let did = false; const t = performance.now(); while (fresh.length) { fresh.shift()(); did = true; if (performance.now() - t > ms) break; }
      if (now > next) { next = now + 400; S.balance(); } return did;
    },
    balance() {
      let over = S.used - budget; if (over > 0) { const start = over; over += budget * .06; for (const p of parts) { if (over <= 0) break; over -= p.trim(over); } freed += Math.max(0, start - Math.max(0, S.used - budget)); }
      over = S.used - budget; if (over > 0 && pressure < 8) { calm = 0; pressure = Math.min(8, pressure * 1.25); S.onDecision(`Distant detail coarser by ${Math.round((pressure - 1) * 100)}%`, `What is in view needs ${Math.round(S.used / 1e6)} MB, and the budget is ${Math.round(budget / 1e6)} MB`); S.onPressure(pressure); }
      else if (pressure > 1 && over < -.3 * budget && ++calm > 20) { calm = 0; pressure = Math.max(1, pressure / 1.15); S.onDecision(pressure > 1 ? `Distant detail coarser by ${Math.round((pressure - 1) * 100)}% only` : 'Full distant detail again', 'There is room in graphics memory'); S.onPressure(pressure); }
    },
  };
  return S;
}
// How many land workers: leaves one processor core for the page and one for the rest of the computer
export const landWorkers = cores => Math.max(1, Math.min(4, (cores >> 1) - 1));
