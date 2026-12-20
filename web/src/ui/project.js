// The Project menu: things that save, load or reset.
import { h, item, heading, download } from './dom.js';
import { log, startTask } from '../core/log.js';

// capture(): a canvas with the present main view
export function createProject({ store, workspace, capture, place, camera, help, photo, exporting, importing }) {
  const stamp = () => new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-');
  const picture = () => { const t = startTask('Save a picture'); try { const c = capture(); c.toBlob(b => { if (!b) return t.fail('The picture could not be made.'); download(b, `terrascape-${stamp()}.png`); t.done(`${c.width} × ${c.height}`); log(`Saved a picture, ${c.width} × ${c.height}`); }, 'image/png'); } catch (e) { t.fail(e); } };
  const save = () => { store.set('camera', camera.here()); download(new Blob([JSON.stringify({ app: 'terrascape', ...store.data }, null, 1)], { type: 'application/json' }), `terrascape-project-${stamp()}.json`); log('Saved the project file: camera, bookmarks, layout and settings'); };
  const open = () => { const f = h('input', { type: 'file', accept: '.json,application/json' }); f.onchange = async () => { const t = startTask('Open a project file'); try { const file = f.files[0]; if (!file) return t.done('Nothing chosen'); if (file.size > 2e6) throw new Error('That file is too large to be a project file.'); let data; try { data = JSON.parse(await file.text()); } catch { throw new Error('That file is not a project file.'); } if (data?.app !== 'terrascape') throw new Error('That file is not a Terrascape project file.'); store.replace(data); } catch (e) { t.fail(e); workspace.show('console'); } }; f.click(); };
  const check = async () => { const t = startTask('Check the AI by hand'); try { await (await import('../tools/handcheck.js')).openHandCheck(place); t.done('Opened'); } catch (e) { t.fail(e); workspace.show('console'); } };

  let update = { step: 'check', text: '', label: 'Check for updates', busy: false }, version = ''; if (window.desktop) { desktop.version().then(v => { version = v; log(`Terrascape ${v}`); }); }
  let task = null; window.desktop?.onUpdateProgress(p => { task?.progress(p / 100, `${p}%`); });
  const doUpdate = async again => {
    if (update.busy) return; const step = update.step; update.busy = true; update.text = { check: 'Checking…', download: 'Downloading…', install: 'Restarting…' }[step]; again(); task = startTask({ check: 'Check for updates', download: 'Download the update', install: 'Install the update' }[step]); let r;
    try { r = await { check: desktop.checkForUpdate, download: desktop.downloadUpdate, install: desktop.installUpdate }[step](); } catch (e) { r = { state: 'error', message: e.message }; }
    const text = { off: r.message, current: `Version ${r.version} is the newest.`, available: `Version ${r.version} is available.`, ready: 'The update is ready.', error: `That did not work: ${r.message}` }[r.state]; r.state === 'error' ? task.fail(r.message) : task.done(text); task = null;
    const next = { available: 'download', ready: 'install' }[r.state] || 'check'; update = { step: next, text, label: { check: 'Check for updates', download: 'Download the update', install: 'Restart and install' }[next], busy: false }; log(text); again();
  };
  let sure = false, refresh = () => {};
  const again = () => refresh();
  return Object.assign(close => { sure = false;
    const house = exporting.building();
    return [heading('Places'), ...(window.desktop ? [item('Export…', () => { close(); exporting.show(); }, { title: 'Save places, areas or single buildings in one small file' }), house === null ? null : item('Export this building…', () => { close(); exporting.show([place], house); }, { title: 'The building that is chosen now' })] : []), item(window.desktop ? 'Import…' : 'Open a place file…', () => { close(); importing.ask(); }, { note: '.place', title: 'Adds what is in the file. Where it overlaps a place that is here, both become one. Dropping the file on the window does the same' }), heading('Project'), item('Save project file', () => { close(); save(); }, { note: 'Ctrl S', title: 'Camera, bookmarks, layout and settings, in one small file' }), item('Open project file…', () => { close(); open(); }, { note: 'Ctrl O' }), item('Save picture', () => { close(); picture(); }), item('Take a photo, quick', () => { close(); photo('quick'); }, { note: 'soft light', title: 'Builds one still picture from 64: soft shadows, and light from the whole sky' }), item('Take a photo, fine', () => { close(); photo('fine'); }, { note: '4K, slow', title: 'The same from 256 pictures, 3840 pixels wide' }), heading('Help and tools'), item('Shortcuts', () => { close(); help(); }, { note: 'F1' }), ...(place.id === 'alamo' ? [item('Check the AI by hand…', () => { close(); check(); })] : []),
      ...(window.desktop ? [(() => { const b = item(update.label, () => doUpdate(again), { note: update.text || `version ${version}`, disabled: update.busy }); refresh = () => { if (!b.isConnected) return; b.disabled = update.busy; b.children[0].textContent = update.label; if (b.children[1]) b.children[1].textContent = update.text || `version ${version}`; }; return b; })()] : []),
      heading('Reset'), item('Reset this workspace', () => { close(); workspace.reset(); }, { note: 'panels and views' }), (() => { const b = item('Reset everything…', () => { if (!sure) { sure = true; b.firstChild.textContent = 'Erase bookmarks and settings?'; return; } store.reset(); }, { note: 'also bookmarks' }); return b; })()]; }, { save, open });
}
