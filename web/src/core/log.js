// What the app is doing, kept for the Console and Tasks panels.
const LIMIT = 500, listeners = new Set();
export const entries = [], tasks = [];
const changed = what => { for (const f of listeners) f(what); };
export const onLog = f => { listeners.add(f); return () => listeners.delete(f); };

// level: info, warning or error. source: which part is speaking
export function log(text, level = 'info', source = 'App', time = Date.now()) {
  entries.push({ text: String(text), level, source, time }); if (entries.length > LIMIT) entries.shift(); changed('log');
}
export const clearLog = () => { entries.length = 0; changed('log'); };

// A piece of work with a beginning and an end. progress is 0 to 1, or null when it cannot be known.
// stop(): ends the work when the user asks for it. began: when it started, if that was before now (a date in ms).
export function startTask(name, { stop = null, began = Date.now() } = {}) {
  const t = { name, state: 'running', progress: null, note: '', began: performance.now() - (Date.now() - began), took: 0, stop };
  tasks.push(t); if (tasks.length > 60) tasks.shift(); changed('task');
  const end = (state, note, took = performance.now() - t.began) => { if (t.state !== 'running') return; t.state = state; t.note = note || ''; t.took = took; changed('task'); };
  return { progress(v, note = t.note) { t.progress = v; t.note = note; changed('task'); }, done: (note, took) => end('done', note, took), stop: note => end('stopped', note), fail(e, quiet) { const m = e?.message || String(e); if (t.state !== 'running') return; end('failed', m); if (!quiet) log(`${name.trim()}: ${m}`, 'error'); } };
}

// Errors and warnings from anywhere in the page end up in the log too.
export function watchErrors(list) {
  const add = (text, e) => { list.push(text); log(text, 'error', 'Error'); };
  addEventListener('error', e => add(e.message)); addEventListener('unhandledrejection', e => add(String(e.reason?.stack || e.reason)));
  for (const [k, level] of [['warn', 'warning'], ['error', 'error']]) { const old = console[k]; console[k] = (...a) => { old.apply(console, a); log(a.map(v => v?.message || String(v)).join(' ').slice(0, 600), level, 'Viewer'); }; }
}
