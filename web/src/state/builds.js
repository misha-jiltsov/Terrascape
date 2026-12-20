// Building new places: passes the work to the separate process of the desktop app and turns what it says into tasks and log lines.
import { log, startTask } from '../core/log.js';

// Rough share of the whole time per step, only for the bar of the whole build
const PART = { plan: 3, heights: 3, photo: 14, map: 12, points: 32, grid: 8, recognise: 18, far: 9, save: 1 }, LAND = { sections: 60, dem: 5, cover: 3, picture: 4, map: 8, land: 8, buildings: 20, tiles: 24, houses: 4, 'ring-dem': 8, 'ring-cover': 2, 'ring-picture': 3, 'ring-map': 3, 'ring-land': 3, 'ring-tiles': 12, save: 1 }, sum = o => Object.values(o).reduce((a, b) => a + b, 0);

export function createBuilds({ earth, shelf }) {
  const listeners = new Set(), built = new Set(), photos = new Set(), tell = () => { for (const f of listeners) f(); }, here = !!window.desktop?.planBuild; let hear = null;
  const plain = e => e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
  // renew: an import changed this place. waiting: places that will be built again after this one. fresh: places that were built while this page was open
  const B = {
    possible: here, renew(id) { B.fresh.add(id); tell(); }, current: null, last: null, waiting: [], fresh: new Set(), onChange: f => { listeners.add(f); }, onBuilt: f => { built.add(f); }, onPhotos: f => { photos.add(f); },
    hardware: () => here ? desktop.hardware() : Promise.resolve(null),
    // Works out what a build would need. said(text) hears what it is doing. Asking again ends the one before.
    async plan(job, said) { hear = said; try { return await desktop.planBuild(job); } catch (e) { throw new Error(plain(e)); } },
    // Street details of a place that was saved without them. Answers true when they have come
    async details(r, older = false) { if (!window.desktop?.addDetails || B.current) return false; const t = startTask(`Get the street details of ${r.name}`), ok = await desktop.addDetails(r.id, older).catch(() => false); if (ok) t.done('Open the place again to see pavements and courts'); else t.fail('The map service is still busy. This is tried again the next time the place opens', true); return ok; },
    stopPlan() { hear = null; if (here) desktop.cancelPlan(); },
    async start(job) { try { const r = await desktop.startBuild(job); if (!B.current) begin(r.name, job.kind); B.current.id = r.id; tell(); return r; } catch (e) { throw new Error(plain(e)); } },
    // Builds places again, one after the other. jobs: like for start, each with the id of its place
    async rebuild(jobs) { try { await desktop.rebuild(jobs); } catch (e) { throw new Error(plain(e)); } },
    unqueue(id) { if (here) desktop.unqueue(id); },
    cancel() { if (here) desktop.cancelBuild(); },
    async rename(r, name) { try { earth.addRegion(await desktop.renamePlace(r.id, name)); } catch (e) { throw new Error(plain(e)); } },
    async remove(r) { const t = startTask(here ? `Move ${r.name} to the Recycle Bin` : `Remove ${r.name}`); try { await shelf.remove(r.id); earth.removeRegion(r.id); t.done(here ? 'It can be restored from there' : 'Open its file again to bring it back'); } catch (e) { t.fail(plain(e)); } },
  };
  function begin(name, kind, began = Date.now(), again = false) { B.last = null; B.current = { name, began, part: kind === 'land' ? LAND : PART, steps: new Map(), done: 0, step: 'Starting', again, task: startTask(`${again ? 'Regenerate' : 'Build'} ${name}`, { stop: B.cancel, began }) }; log(`Started building ${name} in the background`, 'info', 'Builder'); tell(); }
  function step(m) {
    const c = B.current; let s = c.steps.get(m.id); if (!s) c.steps.set(m.id, s = { part: 0, task: startTask(`  ${m.name}`) });
    Object.assign(s, { part: m.progress, name: m.name, note: m.note }); if (m.state === 'done') s.task.done(m.note, m.took); else s.task.progress(m.progress, m.note || '');
    // Downloads run side by side: the one that usually takes longest is the one shown
    const now = [...c.steps].filter(([, q]) => q.part < 1).sort((a, b) => (c.part[b[0]] || 0) - (c.part[a[0]] || 0))[0]?.[1]; if (now) { c.step = now.name; c.note = now.note; }
    const parts = c.part === LAND && !c.steps.has('sections') ? sum(LAND) - LAND.sections : sum(c.part); c.done = Math.min(1, [...c.steps].reduce((a, [id, q]) => a + (c.part[id] || 0) * q.part, 0) / parts); c.task.progress(c.done, m.name); tell();
  }
  if (here) {
    desktop.onBuild(m => {
      if (m.about === 'photos') { for (const f of photos) f(m); return; } if (m.about === 'plan') { if (m.type === 'progress') hear?.(m.text); return; } if (m.type === 'log') { log(m.text, m.level, 'Builder'); return; }
      if (m.type === 'queue') { B.waiting = m.waiting; tell(); return; } if (m.type === 'begun') { if (!B.current) begin(m.name, m.kind, Date.now(), m.again); B.current.id = m.id; return; }
      if (m.type === 'step' && !B.current) return; const c = B.current; if (!c) return;
      if (m.type === 'step') step(m);
      else if (m.type === 'finished') { c.task.done(m.place.kind === 'land' ? `${m.place.counts.houses.toLocaleString('en')} buildings` : `${m.place.counts.houses} buildings, ${m.place.counts.trees} trees, ${m.place.counts.cars} cars`); B.current = null; B.fresh.add(m.place.id); B.last = { place: m.place, measured: m.measured, estimate: m.estimate }; earth.addRegion(m.place); tell(); for (const f of built) f(m.place); }
      else if (m.type === 'failed') {
        for (const s of c.steps.values()) m.stopped ? s.task.stop() : s.task.fail(m.message, true); m.stopped ? c.task.stop(c.again ? 'The old version is kept' : 'Nothing was saved') : c.task.fail(m.message);
        if (m.stopped) log(`Stopped building ${c.name}. Downloads are kept, so building it again is faster.`, 'info', 'Builder'); B.current = null; B.last = m.stopped ? null : { failed: m.message, name: c.name }; tell();
      }
    });
    // The page starts again when another place is opened; a running build goes on without it
    desktop.buildStatus().then(s => { if (s && !B.current) { begin(s.job.name, s.job.kind, s.began, s.job.again); B.waiting = s.waiting; B.current.id = s.job.id; for (const q of s.steps) step(q); } });
  }
  return B;
}
