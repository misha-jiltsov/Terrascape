// Talks to the background worker that packs and unpacks places (web/src/share/worker.js). It starts when it is first needed.
export function createShare() {
  let worker = null, id = 0, busy = false; const waiting = new Map();
  const begin = () => { worker = new Worker(new URL('../share/worker.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data: m }) => { const j = waiting.get(m.id); if (!j) return; if (m.step) { j.step?.(m.step); return; } waiting.delete(m.id); if (m.error) { console.debug(m.trace); j.no(new Error(m.error)); } else j.ok(m.r); }; worker.onerror = e => { stop(new Error(`The background work stopped: ${e.message || 'it ran out of memory'}`)); }; };
  const stop = why => { worker?.terminate(); worker = null; for (const j of waiting.values()) j.no(why); waiting.clear(); };
  const run = (what, args, step, hand = []) => new Promise((ok, no) => { if (!worker) begin(); waiting.set(++id, { ok, no, step }); worker.postMessage({ id, what, ...args }, hand); });
  return { get busy() { return busy; }, set busy(v) { busy = v; }, pack: (pieces, step) => run('pack', { pieces }, step), open: file => run('open', { file }, null, [file]), unpack: (i, into, choice, step) => run('unpack', { i, into, choice }, step).then(r => r.files ? { ...r, files: new Map(r.files) } : r), stop: () => stop(Object.assign(new Error('Stopped'), { stopped: true })) };
}
