// Street photos of a finished place: the key they need, the button that starts reading them, and how far that is. The work is done by the desktop app (desktop/photos.js).
import { h } from './dom.js';
import { log, startTask } from '../core/log.js';

const KEPT = 'photos-after-build', plain = e => e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
export function createStreetPhotos({ earth, builds }) {
  const element = h('div', { class: 'photos' }); if (!window.desktop?.photos) return { element };
  let state = null, now = null, said = '', chosen = '', task = null, open = false, guess = null, getting = null; const after = () => localStorage.getItem(KEPT) !== 'no', fits = () => earth.regions.filter(r => r.id !== 'alamo' && r.settings?.kind === 'laser' && !r.laser), nameOf = id => earth.regions.find(r => r.id === id)?.name || id;
  const button = (text, onclick, props) => h('button', { type: 'button', class: 'small', onclick, ...props }, text), soft = (...t) => h('p', { class: 'soft pad' }, ...t), link = (t, u) => h('a', { href: u, target: '_blank', rel: 'noopener' }, t);
  const ask = f => async () => { try { state = await f(); said = ''; } catch (e) { said = plain(e); } draw(); }, start = id => ask(() => desktop.readPhotos(id))(), hours = s => s < 5400 ? `about ${Math.max(1, Math.round(s / 600) * 10)} minutes` : `about ${Math.round(s / 3600)} hours`;
  // before it starts: how many fronts and how long, then the button that really starts
  const weigh = id => { guess = { id, busy: true }; draw(); (desktop.photoEstimate ? desktop.photoEstimate(id) : Promise.reject(new Error('Not in this version'))).then(g => { guess = { id, ...g }; draw(); }, e => { guess = null; said = plain(e); draw(); }); };
  function key() {
    const field = h('input', { type: 'password', placeholder: 'MLY|…', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Mapillary token' });
    return [soft('Mapillary has street photos in more places. Reading them needs a free token of your own from ', link('mapillary.com/dashboard/developers', 'https://www.mapillary.com/dashboard/developers'), '.'), h('div', { class: 'buttons' }, field, button('Save', () => { const t = field.value; field.value = ''; ask(() => desktop.setPhotoKey(t))(); }, { title: 'Windows keeps it encrypted for your account. It is only ever sent to Mapillary.' })), soft('Kept encrypted on this computer and only sent to Mapillary.')];
  }
  function draw() {
    const head = h('h3', {}, 'Real windows from street photos'), wrong = said ? h('p', { class: 'why', role: 'alert' }, said) : null; if (!state) { element.replaceChildren(); return; } if (!state.ready) { element.replaceChildren(); return; }
    const list = fits(), run = state.running; if (!list.some(r => r.id === chosen)) chosen = list[0]?.id || '';
    const card = run ? h('section', { class: 'card' }, h('b', {}, `Reading street photos of ${nameOf(run.id)}`), h('progress', { max: 1, value: now?.done ?? run.done, 'aria-label': 'Reading street photos' }), h('small', {}, now?.quiet ? 'Waiting, because you are using the computer. It goes on by itself when the graphics card and the memory are free.' : `${now?.step || run.step}${now?.note ? `, ${now.note}` : ''}. This takes hours in a large place. You can keep using the app, and stopping loses nothing.`), button('Stop', ask(async () => { await desktop.stopPhotos(); return desktop.photos(); }), { title: 'It goes on from here when you start it again' })) : null;
    element.replaceChildren(head, soft('Real buildings have real windows. Where people have put all-round street photos on Panoramax (open, no account needed) or Mapillary, the app reads the windows, doors, balconies and wall colours from them.'), ...(card ? [card] : []), ...(state.waiting.length ? [soft(`After that: ${state.waiting.map(nameOf).join(', ')}`)] : []),
      ...(list.length ? [h('div', { class: 'buttons' }, h('select', { 'aria-label': 'Place', onchange: e => { chosen = e.target.value; } }, list.map(r => h('option', { value: r.id, selected: r.id === chosen }, r.name))), button('Read all street fronts', () => weigh(chosen), { title: 'Says how long it takes first' }))]
      : [soft('Street photos can only be matched in places made from a laser scan. Build one first.')]), ...(guess?.id === chosen ? [guess.busy ? soft('Counting the fronts…') : h('section', { class: 'card' }, h('p', {}, `${guess.fronts} fronts in ${nameOf(chosen)}${guess.done ? `, ${guess.done} of them read already` : ''}: ${hours(guess.seconds)} in the background, at low priority. It waits while you use the graphics card and while the laptop runs on its battery, and the place gets better as it goes. Stopping loses nothing.`), h('div', { class: 'buttons' }, button('Start', () => { guess = null; start(chosen); }), button('Not now', () => { guess = null; draw(); })))] : []),
      ...(state.held === 'battery' && (run || state.waiting.length) ? [soft('Waiting for the charger: reading photos on the battery would empty it.')] : []), better(),
      ...(state.models ? [] : [soft(`The first time, this also downloads about ${(state.download / 1e9).toFixed(0)} GB: the open AI models that find the windows. They run on this computer.`)]),
      h('label', { class: 'tickbox', title: 'Starts when a place from a laser scan has been built' }, h('input', { type: 'checkbox', checked: after() && state.models, disabled: !state.models, onchange: e => localStorage.setItem(KEPT, e.target.checked ? 'yes' : 'no') }), 'Read photos after every build'),
      h('details', { open, ontoggle: e => { open = e.target.open; } }, h('summary', {}, state.key ? 'Mapillary token' : 'Add Mapillary photos'), ...(state.key ? [button('Forget the token', ask(() => desktop.setPhotoKey('')))] : key())), ...(wrong ? [wrong] : []));
  }
  // the better photo reader: off until the user turns it on, and only then downloaded, with its size and licence said first
  function better() {
    /* hidden for now (0.9.21): it could not run on the test laptop's graphics card. localStorage 'better-reader' = 'show' brings it back for tests */ const b = state.better; if (!b || !desktop.setPhotoReader || localStorage.getItem('better-reader') !== 'show' && state.reader !== 'qwen') return null; const on = state.reader === 'qwen', size = `${(b.size / 1e9).toFixed(1)} GB`;
    const body = state.getting || getting ? [h('progress', { max: 1, value: getting?.done ?? state.getting?.done ?? 0, 'aria-label': 'Downloading the better reader' }), button('Cancel the download', ask(async () => { await desktop.stopPhotoReader(); return desktop.photos(); }))]
      : on && state.readerHere ? [soft(`On. Fronts read from now on are read by ${b.name}; what it finds still counts only where two photos agree.`), button('Use the standard reader', ask(() => desktop.setPhotoReader('standard')))]
      : [soft(`${b.name} looks at each photo and answers where the windows, doors, balconies, shop windows and stairs are. It reads more than the standard reader but is slower. It runs on this computer. Turning it on downloads ${size} once (${b.licence} licence, ${b.by}).`), button(`Download ${size} and use it`, ask(() => desktop.setPhotoReader('qwen')))];
    return h('details', {}, h('summary', {}, `Better photo reader (${b.name})${on && state.readerHere ? ': on' : ''}`), ...body);
  }
  const show = s => { state = s; draw(); }; desktop.photos().then(show, () => {}); let count = -1; earth.onChange(() => { const n = fits().length; if (n !== count) { count = n; if (state) draw(); } });
  builds.onPhotos(m => {
    if (m.type === 'state') { if (!m.getting) getting = null; if (m.running && !task) task = startTask(`Read street photos of ${nameOf(m.running.id)}`, { stop: () => desktop.stopPhotos() }); now = m.running ? now : null; show(m); return; }
    if (m.type === 'reader') { getting = m; draw(); return; }
    if (m.type === 'reader-off') { log(`${m.message.replace(/^\d\d:\d\d:\d\d /, '')}. The better reader is turned off again; the download is kept.`, 'warn', 'Photos'); desktop.photos().then(show, () => {}); return; }
    if (m.type === 'progress') { now = m; task?.progress(m.done, m.quiet ? 'waiting until the computer is free' : m.step); if (!element.contains(document.activeElement) || !element.querySelector('progress')) draw(); return; }
    if (m.type === 'finished') { task?.done(m.message); log(`Street photos of ${nameOf(m.id)} are read: ${m.message}. Open the place again to see its real windows.`, 'info', 'Photos'); } else if (m.type === 'failed') { m.stopped ? task?.stop('It goes on from here next time') : task?.fail(m.message); said = m.stopped ? '' : m.message; } task = null; now = null;
  });
  builds.onBuilt(p => { if (state?.models && after() && p.kind !== 'land') start(p.id); });
  return { element };
}
