// Where data exists: the switches in the Layers panel, the legend on the globe, and the panel "Data here" for a clicked spot.
import { h, icon } from '../dom.js';
import { startTask } from '../../core/log.js';
import { PROVIDERS, byId } from '../../coverage/providers/index.js';
import { TIERS } from '../../coverage/rules.js';
import { buildingsAt } from '../../coverage/buildings.js';
import { decimal } from '../../earth/geo.js';

const rgb = c => `rgb(${c.join()})`, swatch = c => h('i', { class: 'swatch', style: `background:${rgb(c)}` }), WORDS = { loading: 'loading…', failed: 'could not be loaded' };
const GROUP = [...TIERS].reverse().filter(t => t.id !== 'none'), HALF = 210; // half the width of Alamo Square, the size of a rebuilt place

export function createCoverageSwitches({ coverage, earth }) {
  const row = (k, name, note, color) => { const box = h('input', { type: 'checkbox', onchange: e => coverage.set(k, e.target.checked) }), small = h('small', {}, note); box.dataset.k = k; return { k, box, small, note, element: h('label', { class: 'choice', title: k === 'tiers' ? 'Colour the globe by how well a place could be rebuilt there' : `Colour the globe where this data exists: ${name}` }, box, color ? swatch(color) : icon('map'), h('span', {}, name, small)) }; };
  const rows = [row('tiers', 'What can be built here', 'all combined'), ...PROVIDERS.map(p => row(p.id, p.name, p.short, p.ramp ? null : p.color))];
  earth.onChange(() => { for (const r of rows) { r.box.checked = coverage.on.includes(r.k); const s = coverage.state(r.k), t = WORDS[s] || r.note; if (r.small.textContent !== t) r.small.textContent = t; } });
  return [h('h3', {}, 'Where data exists'), h('div', { class: 'choices' }, rows[0].element), h('p', { class: 'soft pad' }, 'Or single sources:'), h('div', { class: 'choices' }, rows.slice(1).map(r => r.element))];
}

export function createCoverageLegend({ coverage, earth, box }) {
  const list = h('div', { class: 'rows' }), title = h('strong'), under = h('small', { 'aria-live': 'off' }), element = h('div', { class: 'covlegend', hidden: true }, title, list, under); box.append(element);
  let shown = null; const line = (c, name, text) => h('div', { title: text || '' }, swatch(c), h('span', {}, name));
  earth.onChange(() => {
    element.hidden = !coverage.active; const key = coverage.on.join(); if (key === shown) return; shown = key; under.textContent = 'Point at the globe, or click for details.'; const tiers = coverage.on.includes('tiers'); title.textContent = tiers ? 'What can be built here' : 'Where data exists';
    list.replaceChildren(...(tiers ? [...GROUP.map(t => h('div', {}, swatch(t.color), h('span', {}, h('b', {}, t.name), h('small', {}, t.text)))), h('div', {}, h('i', { class: 'swatch hatch' }), h('span', {}, h('b', {}, 'Nothing listed')))] : coverage.on.flatMap(k => { const p = byId[k]; return p.scale ? [h('div', {}, h('span', {}, `${p.name}:`)), ...p.scale.map(([t, c]) => line(c, t))] : [line(p.color, `${p.name} (${p.short})`, p.note)]; })), tiers ? '' : h('div', {}, h('span', { class: 'soft' }, 'No colour: not in the index.')));
  });
  // What is under the mouse, asked a few times a second at most
  let busy = false, at = ''; const look = async () => {
    if (!coverage.active || busy || earth.mode !== 'earth' || earth.control.flying) return; const r = earth.readout(); if (r.lat === undefined) return; const key = `${r.lat.toFixed(4)}/${r.lon.toFixed(4)}/${shown}`; if (key === at) return; at = key; busy = true;
    try { const s = await coverage.at(r.lat, r.lon, 0, coverage.on), tiers = coverage.on.includes('tiers'), here = s.found.sort((a, b) => (byId[b.id].gives(b.facts).scan || 0) - (byId[a.id].gives(a.facts).scan || 0)).filter((f, i, all) => !tiers || all.findIndex(q => q.id === f.id) === i).filter(f => f.here && (tiers ? f.id !== 'terrain' && f.id !== 'sentinel' : coverage.on.includes(f.id))), one = f => { const d = byId[f.id].describe(f.facts); return tiers ? `${byId[f.id].short}: ${d.lines[0].toLowerCase()}` : `${d.title}: ${d.lines[0].toLowerCase()}`; }; under.textContent = `${tiers ? (s.tier === null ? 'Open sea. ' : `${TIERS[s.tier].name}. `) : ''}${s.tier === null && tiers ? '' : here.slice(0, 2).map(one).join('; ') || (tiers ? '' : 'Nothing here')}${here.length > 2 && s.tier !== null ? `; and ${here.length - 2} more` : ''}`; } catch { under.textContent = 'The coverage files could not be loaded.'; } finally { busy = false; }
  }; setInterval(look, 160); return element;
}

export function createDataHerePanel({ coverage, earth, show }) {
  const link = (t, u) => h('a', { href: u, target: '_blank', rel: 'noopener' }, t), body = h('div', { class: 'here' }, h('p', { class: 'soft pad' }, 'Click a spot on the globe while a coverage layer is on.')); let ask = 0;
  const share = f => f.share >= .995 ? 'covers the whole square' : f.share < .01 ? 'only just touches the square' : `covers about ${Math.round(f.share * 100)}% of the square`;
  async function open(lat, lon) {
    const n = ++ask; earth.labels.mark(lat, lon); show(); body.replaceChildren(h('p', { class: 'soft pad' }, 'Looking…')); let s; try { s = await coverage.at(lat, lon, HALF); } catch (e) { if (n === ask) body.replaceChildren(h('p', { class: 'pad' }, `The coverage files could not be loaded. ${e.message}`)); return; } if (n !== ask) return;
    const tier = s.tier === null ? null : TIERS[s.tier], count = h('dd', {}), button = h('button', { type: 'button', class: 'small', title: 'Ask how many buildings are mapped around this spot', onclick: async () => {
      button.disabled = true; button.textContent = 'Counting…'; const t = startTask('Count mapped buildings'); try { const r = await buildingsAt(lat, lon), km = (r.width / 1000).toFixed(1), text = r.count ? `About ${r.count.toLocaleString('en')} buildings in the map square of ${km} × ${km} km around this spot.` : `None in the map square of ${km} × ${km} km around this spot. Either nobody has mapped them, or there are none.`; t.done(`${r.count}`); if (n === ask) count.replaceChildren(text, h('small', {}, link('OpenFreeMap', 'https://openfreemap.org/'), ' ', link('© OpenMapTiles', 'https://www.openmaptiles.org/'), ' Data from ', link('OpenStreetMap', 'https://www.openstreetmap.org/copyright'))); } catch (e) { t.fail(e); button.disabled = false; button.textContent = 'Try again'; }
    } }, 'Count them'); count.append(button, h('small', {}, 'Asks OpenFreeMap for one map square.'));
    const groups = PROVIDERS.map(p => [p, s.found.filter(f => f.id === p.id).sort((a, b) => b.here - a.here || (b.facts.year || 0) - (a.facts.year || 0) || (a.facts.res || 0) - (b.facts.res || 0))]).filter(([, f]) => f.length), none = PROVIDERS.filter(p => !s.found.some(f => f.id === p.id) && p.id !== 'terrain');
    body.replaceChildren(h('div', { class: 'title' }, h('div', {}, h('h2', {}, tier ? [swatch(tier.color), `${tier.name}`] : 'Open sea'), h('p', { class: 'soft' }, tier ? `${tier.text}.` : 'More than 1.5 km from land, and no scan is listed.'), h('p', { class: 'soft' }, `${decimal(lat, lon)}. Shares are for a square of ${HALF * 2} m, the size of Alamo Square in this app.`))),
      h('dl', { class: 'facts' }, h('div', {}, h('dt', {}, 'Mapped buildings'), count)),
      ...groups.map(([p, list]) => h('section', {}, h('h3', {}, p.ramp ? null : swatch(p.color), p.name), list.slice(0, p.id === 'terrain' ? 2 : 6).map(f => { const d = p.describe(f.facts); return h('div', { class: 'find1' }, h('b', {}, d.title), d.lines.map(t => h('span', {}, t)), p.id === 'terrain' ? null : h('span', { class: f.share >= .995 ? '' : 'part' }, f.here || f.share ? share(f) : '')); }), list.length > 6 && p.id !== 'terrain' ? h('p', { class: 'soft pad' }, `and ${list.length - 6} more`) : null, h('p', { class: 'soft pad' }, `${p.licence}. `, p.credit.map(([t, u]) => link(t, u)), '. ', link('Source', p.page)))),
      h('dl', { class: 'facts' }, none.length ? h('div', {}, h('dt', {}, 'Not listed here'), h('dd', {}, none.map(p => p.name).join('; '))) : null));
  }
  return { panel: { title: 'Data here', only: 'earth', element: h('div', { class: 'scroll' }, body) }, open };
}
