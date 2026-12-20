// How much is drawn. Five presets, and the Auto mode, which measures this computer all the time, changes one thing at a time and writes down why.

// ratio: drawn pixels per screen pixel (above 1 for smoother edges). near: how far full trees and house trimmings reach. error: pixels by which land may be wrong on the screen.
// houses, forest: metres up to which they are drawn. plants: how dense far forests are.
export const PRESETS = {
  low:    { label: 'Low',    ratio: d => Math.min(d, .8),  shadow: 1024,  grass: 9000,   grassSize: 34,  near: .45, city: 0, detail: 1, trees: 0, error: 3,   houses: 3500,  forest: 900,   plants: .6 },
  medium: { label: 'Medium', ratio: d => Math.min(d, 1),   shadow: 2048,  grass: 35000,  grassSize: 46,  near: .75, city: 1, detail: 2, trees: 1, error: 2,   houses: 7000,  forest: 1600,  plants: .8 },
  high:   { label: 'High',   ratio: d => Math.min(d, 1.5), shadow: 4096,  grass: 80000,  grassSize: 54,  near: 1,   city: 2, detail: 2, trees: 2, error: 1.3, houses: 11000, forest: 2600,  plants: 1 },
  ultra:  { label: 'Ultra',  ratio: d => Math.max(d, 1.5), shadow: 8192,  grass: 320000, grassSize: 96,  near: 2.6, city: 2, detail: 2, trees: 2, error: .8,  houses: 20000, forest: 5000,  plants: 1.6 },
  max:    { label: 'Max',    ratio: d => Math.max(d, 2),   shadow: 16384, grass: 700000, grassSize: 130, near: 4,   city: 2, detail: 2, trees: 2, error: .5,  houses: 60000, forest: 10000, plants: 3 },
};
const ORDER = Object.keys(PRESETS);
// What can be set by hand. Each stays with Auto until a value is chosen.
export const MANUAL = {
  scale: { name: 'Resolution', values: [.5, .65, .8, 1, 1.25, 1.5, 2], show: v => `${Math.round(v * 100)}%` },
  reach: { name: 'Distant detail', values: [.35, .5, .7, 1, 1.5, 2, 3], show: v => `${Math.round(v * 100)}%` },
  shadow: { name: 'Shadows', values: [512, 1024, 2048, 4096, 8192, 16384], show: v => `${v} × ${v}` },
  plants: { name: 'Plants', values: [.25, .5, 1, 2, 4], show: v => `${Math.round(v * 100)}%` },
};

// A first guess, before anything is measured
export function guessPreset({ name, separate, vram, ram, cores }) {
  if (!name || /swiftshader|basic render|llvmpipe/i.test(name)) return ['low', 'no graphics chip was found, the processor draws'];
  if (separate) return vram && vram < 3.5e9 ? ['medium', `a graphics card with ${(vram / 2 ** 30).toFixed(0)} GB`] : /RTX|GTX 1[06][678]|RX ?[5-9]\d{3}|Arc/i.test(name) ? ['high', 'a strong graphics card'] : ['medium', 'an older graphics card'];
  if (/Apple M/i.test(name)) return ['high', 'a strong graphics chip']; if ((ram && ram < 7e9) || cores < 4) return ['low', 'little memory or few processor cores'];
  return ['medium', 'a graphics chip that shares the memory of the computer'];
}

// Real GPU time per frame, where the browser allows it. Without it, only the time between frames is known.
function gpuTimer(context) {
  const ext = context.getExtension('EXT_disjoint_timer_query_webgl2'), waiting = [];
  if (!ext) return null;
  let open = null;
  return {
    begin() { if (waiting.length < 4) { open = context.createQuery(); context.beginQuery(ext.TIME_ELAPSED_EXT, open); } },
    end() { if (open) { context.endQuery(ext.TIME_ELAPSED_EXT); waiting.push(open); open = null; } },
    read() {
      const bad = context.getParameter(ext.GPU_DISJOINT_EXT), out = [];
      while (waiting.length && context.getQueryParameter(waiting[0], context.QUERY_RESULT_AVAILABLE)) {
        const q = waiting.shift(); if (!bad) out.push(context.getQueryParameter(q, context.QUERY_RESULT) / 1e6); context.deleteQuery(q);
      }
      return out.filter(v => v < 500); // now and then a driver answers with nonsense
    },
  };
}
const at = (a, p) => a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : 0, median = a => at(a, .5), clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const TOO_SLOW = 14;     // ms per frame for the chip or the processor; 60 fps allows 16.7
const ROOMY = 9;
const EASY = { medium: 6, high: 5, ultra: 2.8, max: 1.8 }; // below this the next preset is worth a try. Ultra draws about five times as much as High
const LOOK_BACK = 3e4;   // ms. The heaviest view of this time counts, not the one that happens to be on the screen

// apply(values, preset): everything. light(values): only what costs nothing to change. resize(ratio): the drawing resolution.
export function createQuality({ context, hardware, manual, apply, light, resize, onChange, streaming, still }) {
  const timer = gpuTimer(context), log = [], failed = {};
  let mode = 'auto', current = 'medium', scale = 1, reach = 1, gpu = [], gaps = [], cpu = [], since = 0, calm = 0, settled = false, steps = 0, started = 0, heavy = [];
  const auto = () => mode === 'auto', scaleNow = () => manual.scale ?? (auto() ? scale : 1), reachNow = () => manual.reach ?? (auto() ? reach : 1), ratio = () => PRESETS[current].ratio(devicePixelRatio || 1) * scaleNow();
  const decide = (what, why, kind = 'quality') => { log.push({ time: new Date(), what, why, kind }); if (log.length > 200) log.shift(); Q.onDecision(log.at(-1)); };
  const values = () => { const p = PRESETS[current], r = reachNow(), m = manual.plants ?? 1; return { ...p, shadow: manual.shadow ?? p.shadow, near: p.near * Math.sqrt(r), error: p.error / r, houses: p.houses * r, forest: p.forest * r, plants: p.plants * r * m, grass: Math.round(p.grass * Math.min(4, m)) }; };
  const reset = () => { gpu = []; gaps = []; cpu = []; since = 0; calm = 0; };
  const use = name => { current = name; heavy = []; reset(); apply(values(), name); resize(ratio()); onChange(); };
  const load = () => timer ? median(gpu) : 0, busy = () => median(cpu);
  const Q = {
    log, decide, onDecision() {}, get mode() { return mode; }, get preset() { return current; }, get scale() { return scaleNow(); }, get reach() { return reachNow(); }, get settled() { return settled; }, get values() { return values(); }, ratio, manual,
    gpuMs: () => timer ? median(gpu) : null, frameMs: () => median(gaps), cpuMs: () => median(cpu), lastGpuMs: () => timer && gpu.length ? gpu.at(-1) : null,
    set(m) { mode = PRESETS[m] ? m : 'auto'; steps = 0; scale = reach = 1; settled = !auto(); let why = 'chosen by hand'; if (auto()) { let name; [name, why] = guessPreset(hardware); current = name; } else current = mode; decide(`Start with ${PRESETS[current].label}`, auto() ? `${hardware.name || 'Unknown chip'}: ${why}` : why); use(current); },
    setManual(k, v) { if (v === null) delete manual[k]; else manual[k] = v; decide(`${MANUAL[k].name}: ${v === null ? 'left to Auto' : MANUAL[k].show(v)}`, 'chosen by hand'); reset(); if (k === 'shadow' || k === 'plants') apply(values(), current); else light(values()); resize(ratio()); onChange(); },
    begin() { started = performance.now(); timer?.begin(); }, end() { timer?.end(); cpu.push(performance.now() - started); if (cpu.length > 60) cpu.shift(); },
    hold() { since = 0; gaps = []; }, // the place is not being looked at, or is still arriving
    // Called once per frame with the time since the last one.
    frame(gap, now) {
      if (gap > 250 || document.hidden) { since = now; gaps = []; return; } // window was hidden or the page was busy
      gaps.push(gap); if (gaps.length > 120) gaps.shift(); if (timer) { gpu.push(...timer.read()); while (gpu.length > 60) gpu.shift(); }
      if (!auto()) return; since ||= now; const age = now - since; if (age < 1200 || gaps.length < 30 || (timer && gpu.length < 15)) return;
      const chip = load(), own = busy(), gap50 = median(gaps), slow = gaps.filter(v => v > 25).length / gaps.length, i = ORDER.indexOf(current); // slow: share of frames that came late
      heavy.push([now, timer ? chip : gap50]); while (heavy[0][0] < now - LOOK_BACK) heavy.shift(); const worst = Math.max(...heavy.map(h => h[1]));
      const chipLate = timer ? chip > TOO_SLOW : gap50 > 19, ownLate = own > 11, late = chipLate || ownLate || (slow > .12 && gap50 > 14); since = now;
      if (late) {
        calm = 0; settled = true; const why = chipLate ? timer ? `the graphics chip needs ${chip.toFixed(1)} ms per frame, and 60 fps allows 16.7` : `${(1000 / gap50).toFixed(0)} frames per second` : ownLate ? `the processor needs ${own.toFixed(1)} ms per frame` : `${Math.round(slow * 100)}% of the frames came late`, much = timer ? chip / 12 : gap50 / 15;
        const down = () => { failed[current] = now; const n = ORDER[i - 1]; scale = Math.max(scale, .85); reach = 1; decide(`${PRESETS[n].label} instead of ${PRESETS[current].label}`, why); use(n); };
        if (much > 1.7 && i > 0) return down();
        // the processor is slow because of many things, the chip mostly because of many pixels
        if (!chipLate && reach > .45 && manual.reach == null) { reach = Math.max(.45, reach * .8); decide(`Distant detail ${Math.round(reach * 100)}%`, why); light(values()); reset(); onChange(); return; }
        if (scale > .8 && manual.scale == null) { scale = clamp(scale / Math.sqrt(much), .8, scale - .04); decide(`Resolution ${Math.round(scale * 100)}%`, why); resize(ratio()); reset(); onChange(); return; }
        if (reach > .6 && manual.reach == null) { reach = Math.max(.6, reach * .8); decide(`Distant detail ${Math.round(reach * 100)}%`, why); light(values()); reset(); onChange(); return; }
        if (i > 0) return down(); if (scale > .5 && manual.scale == null) { scale = Math.max(.5, scale * .9); decide(`Resolution ${Math.round(scale * 100)}%`, why); resize(ratio()); reset(); onChange(); } return;
      }
      // more is only tried while the view stands still, so that nobody sees the change or feels it
      const room = (timer ? worst < ROOMY : worst < 17.3) && own < 7 && slow < .03 && !streaming() && still(); if (!room) { calm = 0; if (chip < TOO_SLOW && ++steps > 4) settled = true; return; }
      calm++; const why = timer ? `the graphics chip needed at most ${worst.toFixed(1)} ms per frame lately` : 'all frames come in time'; if (calm < (settled ? 4 : 2)) return;
      if (scale < 1 && manual.scale == null) { scale = Math.min(1, scale + .08); decide(`Resolution ${Math.round(scale * 100)}%`, why); resize(ratio()); reset(); onChange(); return; }
      if (reach < 1 && manual.reach == null) { reach = Math.min(1, reach * 1.2); decide(`Distant detail ${Math.round(reach * 100)}%`, why); light(values()); reset(); onChange(); return; }
      // a preset that was too slow is tried again only after five minutes
      const n = ORDER[i + 1]; if (n && (timer ? worst < EASY[n] : worst < 9 && !settled) && !(now - (failed[n] ?? -1e9) < 3e5) && (n !== 'max' || calm > 6)) { decide(`${PRESETS[n].label} instead of ${PRESETS[current].label}`, why); use(n); return; }
      if (!settled) { settled = true; onChange(); }
    },
  };
  return Q;
}
