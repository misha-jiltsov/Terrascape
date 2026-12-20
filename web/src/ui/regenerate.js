// Building places again: which ones, with which settings, and what that takes. The old version of a place stays until the new one is complete (see desktop/builder.js).
import { h, iconButton } from './dom.js';
import { shapesOf, squareOf } from '../earth/geodesy.js';
import { SIDE } from '../earth/select.js';
import { byId } from '../coverage/providers/index.js';
import { mb, gb, span, time } from './panels/build.js';

const button = (text, onclick, props) => h('button', { type: 'button', class: 'small', onclick, ...props }, text);
// Every setting: name, its choices [[value, text]], for which kind of place it counts, and what it does
const CHOICES = [
  ['kind', 'Build', [['best', 'In the finest detail that exists there'], ['land', 'Terrain only']], '', 'Full detail needs a laser scan. Terrain works everywhere on land.'],
  ['cell', 'Grid cells', [[.5, '0.5 m, full detail'], [1, '1 m, a quarter of the memory']], 'laser', 'Size of the squares the ground is measured in'],
  ['points', 'Laser points', [[8, 'Up to 8 per m²'], [24, 'Up to 24 per m²'], [null, 'All there are']], 'laser', 'More points give finer shapes and a larger download. Counts in the United States; other countries publish ready grids.'],
  ['imagery', 'Colours from', [['aerial', 'The sharpest photo there is'], ['satellite', 'Satellite, 10 m (blurred)']], '', 'Where the colours of the ground come from'],
  ['heights', 'Land heights', [['auto', 'Best source, chosen for you'], ['copernicus', 'Copernicus, 30 m'], ['tiles', 'Terrain Tiles, mixed']], 'land', 'Where the shape of the land comes from, for places without a laser scan'],
];
const TICKS = [['buildings', 'Buildings', ''], ['trees', 'Trees', ''], ['cars', 'Parked cars', 'laser'], ['far', 'City around it, 5 km', 'laser'], ['ring', 'Land to the horizon', '']];
const FIRST = { kind: 'best', cell: .5, points: 24, imagery: 'aerial', heights: 'auto', buildings: true, trees: true, cars: true, far: true, ring: true };

// earth: the globe, for its places and what data exists where. place: the one that is open. open(region): starts the page with a place
export function createRegenerate({ earth, builds, place, open }) {
  const list = h('div', { class: 'again-list' }), shared = h('div'), sum = h('div', { class: 'again-sum', role: 'status' }), go = button('Regenerate', run, { class: 'small main' }), title = h('h2');
  const sheet = h('dialog', { class: 'keys again', 'aria-label': 'Regenerate places', onkeydown: e => e.stopPropagation(), onclose: stop }, h('header', {}, title, h('div', { class: 'gap' }), iconButton('close', 'Close (Esc)', () => sheet.close())), h('div', { class: 'again-body' }, list, h('section', {}, shared, sum)), h('footer', {}, h('p', { class: 'soft' }, 'Places are built one after the other while you go on using the app. Each old version stays until its new one is complete, also when you stop.'), button('Cancel', () => sheet.close()), go));
  const bar = h('div', { class: 'again-bar', role: 'status', hidden: true }); document.body.append(sheet, bar);
  let rows = [], all = {}, round = 0, machine = null, timer = 0;
  function stop() { round++; clearTimeout(timer); builds.stopPlan(); }

  // The settings a place ends up with: its own, or where a common choice was made, that one
  const wish = r => { const s = { ...r.own }; if (!r.alone) for (const [k, v] of Object.entries(all)) if (v !== undefined) s[k] = v; return s; };
  const outlineOf = r => { if (r.side === r.was) return r.region.outline; const { lat, lon } = squareOf(r.region.outline), k = r.side / r.was, Y = v => Math.log(Math.tan((90 + v) * Math.PI / 360)), back = y => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180 / Math.PI; return r.region.outline.map(p => [lon + (p[0] - lon) * k, back(Y(lat) + (Y(p[1]) - Y(lat)) * k)]); };
  const kindOf = r => wish(r).kind === 'best' && r.laser && squareOf(outlineOf(r)).half * 2 <= SIDE.sections ? 'laser' : 'land';
  const job = r => { const { kind, ...s } = wish(r); return { ...s, kind: kindOf(r), id: r.region.id, name: r.name.trim() || r.region.name, where: r.region.where || '', outline: outlineOf(r), outlines: shapesOf(r.region).length > 1 ? r.region.outlines : undefined }; };
  const wrong = r => { const side = squareOf(outlineOf(r)).half * 2; return !(r.side > 0) ? 'Give a size in metres.' : side < SIDE.least ? `At least ${SIDE.least} m.` : side > SIDE.land ? `At most ${SIDE.land / 1000} km.` : kindOf(r) === 'land' && side < SIDE.leastLand ? `Terrain needs at least ${SIDE.leastLand} m.` : ''; };

  // get and set the value of one setting. mixed: adds "as each place has it"
  function form(get, set, kinds, mixed) {
    const fits = w => !w || kinds.has(w);
    return [...CHOICES.filter(c => fits(c[3])).map(([k, label, options, , about]) => { const l = mixed ? [[undefined, 'As each place has it'], ...options] : options; return h('label', { class: 'field2', title: about }, h('span', {}, label), h('select', { 'data-k': k, onchange: e => set(k, l[e.target.selectedIndex][0]) }, l.map(([v, t]) => h('option', { selected: v === get(k) }, t)))); }),
      h('div', { class: 'ticks' }, TICKS.filter(t => fits(t[2])).map(([k, label]) => { const i = h('input', { type: 'checkbox', checked: get(k) === true, 'data-k': k, onchange: e => set(k, e.target.checked) }); if (get(k) === undefined) i.indeterminate = true; return h('label', { class: 'tickbox', title: get(k) === undefined ? 'As each place has it. Click to choose for all.' : '' }, i, label); }))];
  }
  function draw() {
    const many = rows.length > 1, kinds = new Set(rows.filter(r => !r.alone).map(kindOf)); title.textContent = many ? `Regenerate ${rows.length} places` : `Regenerate ${rows[0].region.name}`;
    list.replaceChildren(...rows.map(r => {
      const g = r.region, kind = kindOf(r), was = g.kind === 'land' && !g.laser ? 'land' : 'laser', stale = g.pipeline < g.latest, e = r.estimate, bad = wrong(r);
      return h('section', { class: 'card' }, h('div', { class: 'again-head' }, h('b', {}, g.name), many ? button('Leave out', () => { rows = rows.filter(q => q !== r); draw(); plan(); }) : null),
        h('small', {}, `${g.where || 'Built by you'}. Built ${new Date(g.made).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} with version ${g.pipeline} of ${g.latest}`),
        stale ? h('small', { class: 'stale' }, `Needs rebuilding for: ${g.news.join('. ')}`) : h('small', {}, 'Already has the latest fixes'),
        !r.looked ? h('small', {}, 'Looking up the data there…') : h('small', {}, kind === 'laser' ? was === 'land' ? 'Will now be built in full detail: laser heights exist here. Before, it was terrain.' : 'Full detail, from laser heights' : `Terrain${r.laser && wish(r).kind === 'best' ? `, because laser detail ends at ${SIDE.sections / 1000} km` : r.laser ? '' : ', because this app knows no laser heights here'}`),
        h('div', { class: 'again-size' }, h('label', {}, 'Side in metres ', h('input', { type: 'number', min: SIDE.least, max: SIDE.land, step: 10, disabled: shapesOf(r.region).length > 1, value: String(r.side), title: 'Grows or shrinks the outline around its middle', onchange: e => { r.side = Math.round(+e.target.value); r.estimate = null; draw(); plan(); } })), r.side !== r.was ? button('As before', () => { r.side = r.was; r.estimate = null; draw(); plan(); }) : null), bad ? h('small', { class: 'why', role: 'alert' }, bad) : null,
        many ? h('label', { class: 'tickbox' }, h('input', { type: 'checkbox', checked: r.alone, onchange: e => { r.own = wish(r); r.alone = e.target.checked; r.estimate = null; draw(); plan(); } }), 'Its own settings') : null, many && r.alone ? h('div', { class: 'again-own' }, form(k => r.own[k], (k, v) => { r.own[k] = v; r.estimate = null; draw(); plan(); }, new Set([kind]), false)) : null,
        h('small', {}, r.failed ? `No estimate: ${r.failed}` : e ? `${span(e.seconds, time)}, ${span(e.download, mb)} to download` : bad ? '' : 'Estimating…'));
    }));
    const one = !many && rows[0]; shared.replaceChildren(h('h3', {}, many ? 'Settings for all of them' : 'Settings'), ...(one ? [h('label', { class: 'field2' }, h('span', {}, 'Name'), h('input', { type: 'text', value: one.name, maxlength: '60', oninput: e => { one.name = e.target.value; } })), ...form(k => one.own[k], (k, v) => { one.own[k] = v; one.estimate = null; draw(); plan(); }, kinds, false)] : rows.every(r => r.alone) ? [h('p', { class: 'soft pad' }, 'Every place has its own settings.')] : form(k => all[k], (k, v) => { all[k] = v; for (const r of rows) if (!r.alone) r.estimate = null; draw(); plan(); }, kinds, true))); total();
  }
  function total() {
    const done = rows.filter(r => r.estimate), bad = rows.some(wrong), add = k => [0, 1, 2].map(i => done.reduce((s, r) => s + r.estimate[k][i], 0)), most = k => [0, 1, 2].map(i => Math.max(...done.map(r => r.estimate[k][i]))), row = (k, v, note) => h('div', {}, h('dt', {}, k), h('dd', {}, h('b', {}, v), note ? h('small', {}, note) : null)), part = done.length < rows.length; let why = '';
    if (done.length && machine) { if (most('ram')[2] * 1e6 > machine.freeRam * .8) why = `Building can take up to ${mb(most('ram')[2])} of memory and only ${gb(machine.freeRam)} is free.`; if (machine.disk !== null && (add('disk')[2] + add('cache')[2]) * 1e6 > machine.disk - 1e9) why = `Only ${gb(machine.disk)} of disk space is free.`; }
    sum.replaceChildren(h('h3', {}, part ? `What it needs (${done.length} of ${rows.length} estimated)` : 'What it needs'), done.length ? h('dl', { class: 'facts' }, row('Time', span(add('seconds'), time), 'One after the other. The connection is the least certain part.'), row('Download', span(add('download'), mb), 'What is already on this computer is used again.'), row('Memory', span(most('ram'), mb), 'For the largest of them'), row('Disk', span(add('disk'), mb), 'Takes the place of the old versions')) : h('p', { class: 'soft pad' }, 'Working out the first estimate…'), ...(why ? [h('p', { class: 'why pad' }, why)] : []));
    go.textContent = rows.length > 1 ? `Regenerate ${rows.length} places` : 'Regenerate'; go.disabled = bad || rows.some(r => !r.looked); go.title = bad ? 'A size is not possible' : part ? 'You can start before the estimate is complete' : '';
  }
  // Estimates come one by one, and start again when a setting changes
  function plan() { stop(); const n = round; timer = setTimeout(async () => { for (const r of [...rows]) { if (r.estimate || !r.looked || wrong(r)) continue; r.failed = ''; try { const e = await builds.plan(job(r)); if (n !== round) return; r.estimate = e; } catch (e) { if (n !== round) return; r.failed = e.message; } draw(); } }, 400); }
  // Which places have laser heights that this app can read
  async function look(r, n) { try { const { lat, lon, half } = r.region, near = (await earth.coverage.at(lat, lon, half)).found.filter(q => q.here || q.share); r.laser = near.some(q => q.id === 'us-lidar' || (byId[q.id]?.grid && (q.here || q.share > .5))); } catch { r.laser = r.region.kind !== 'land'; } r.looked = true; if (n === opened) draw(); }
  let opened = 0;
  async function show(regions) {
    if (!builds.possible || !regions.length) return; const n = ++opened; all = {}; machine = null;
    rows = regions.map(region => { const s = region.settings || {}, side = region.half * 2, old = region.pipeline < 2 && region.kind === 'land'; return { region, name: region.name, was: side, side, alone: false, laser: false, looked: false, estimate: null, failed: '', own: { ...FIRST, ...s, kind: s.kind === 'land' && !old ? 'land' : 'best', imagery: region.pipeline < 3 ? 'aerial' : s.imagery || 'aerial' } }; }); // old places became terrain because nothing better could be read then, not because somebody chose it
    draw(); if (!sheet.open) sheet.showModal(); builds.hardware().then(m => { machine = m; if (n === opened) total(); }, () => {}); await Promise.all(rows.map(r => look(r, n))); if (n === opened && sheet.open) plan();
  }
  async function run() { const jobs = rows.map(r => ({ ...job(r), estimate: r.estimate && Object.fromEntries(['seconds', 'download', 'ram', 'disk', 'vram', 'rate'].map(k => [k, r.estimate[k]])) })); go.disabled = true; stop(); try { await builds.rebuild(jobs); sheet.close(); R.picked.clear(); for (const f of listeners) f(); } catch (e) { sum.append(h('p', { class: 'why pad', role: 'alert' }, e.message)); go.disabled = false; } }

  // ---------- below the view: what is being built again, and a way to see the new version of the place that is open
  let hidden = false; const listeners = new Set();
  builds.onChange(() => {
    const c = builds.current, n = builds.waiting.length, fresh = builds.fresh.has(place.id) && !hidden, again = c?.again; bar.hidden = !fresh && !again && !n; if (bar.hidden) { bar.replaceChildren(); bar.dataset.t = ''; return; }
    if (again || n) { if (bar.dataset.t !== 'work') { bar.dataset.t = 'work'; bar.replaceChildren(h('span'), h('progress', { max: 1, 'aria-label': 'Regenerating' }), button('Stop this one', () => builds.cancel(), { title: 'The old version is kept' }), button('Forget the rest', () => builds.unqueue(), { title: 'The places that have not started yet stay as they are' })); } bar.children[0].textContent = c ? `${c.again ? 'Regenerating' : 'Building'} ${c.name}: ${c.step}${n ? `. ${n} more after this` : ''}` : 'Starting the next place'; bar.children[1].value = c?.done || 0; bar.children[2].hidden = !c; bar.children[3].hidden = !n; return; }
    bar.dataset.t = 'fresh'; bar.replaceChildren(h('span', {}, `${place.about.name} was regenerated. You still see the old version.`), button('Show the new one', () => open(earth.regions.find(r => r.id === place.id)), { class: 'small main' }), button('Later', () => { hidden = true; bar.hidden = true; }));
  });
  const R = { show, picked: new Set(), onPick: f => listeners.add(f), changed: () => { for (const f of listeners) f(); }, get open() { return sheet.open; }, get rows() { return rows; }, job }; return R;
}
