// Scene panel: layers that can be switched off, and every building and tower by name.
import { h, icon } from '../dom.js';
import { LAYERS } from '../../state/settings.js';
import { still } from '../motion.js';

export function createScenePanel({ settings, catalogue, selection, counts, choose, city = 'downtown' }) {
  const rows = {}, eyes = Object.keys(LAYERS).filter(k => counts[k] !== undefined).map(k => {
    const b = h('button', { type: 'button', class: 'eye', onclick: () => settings.showLayer(k, !settings.isShown(k)) }), row = h('li', {}, b, h('span', {}, LAYERS[k]), h('small', {}, counts[k])); rows[k] = { b, row }; return row;
  });
  settings.onChange(() => { for (const k in rows) { const on = settings.isShown(k), { b, row } = rows[k]; if (b.getAttribute('aria-pressed') === String(on)) continue; b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', `Show ${LAYERS[k].toLowerCase()}`); b.title = on ? 'Hide' : 'Show'; b.replaceChildren(icon(on ? 'eye' : 'hidden')); row.classList.toggle('off', !on); } });

  const byPlace = (a, b) => a.street.localeCompare(b.street) || a.number - b.number, towers = catalogue.towers.filter(t => t.shown);
  const groups = [...catalogue.buildings].sort((a, b) => (!a.street - !b.street) || byPlace(a, b)), most = 1500, every = [...groups, ...towers.sort((a, b) => b.data.h - a.data.h)], named = every.length > most ? every.filter(x => x.title || x.street || x.data.name).slice(0, most) : every, all = named.length || every.length <= most ? named : [...every].sort((a, b) => b.size - a.size).slice(0, 300); // a list of many thousands would be slow and useless
  const list = h('div', { class: 'list', role: 'listbox', tabindex: '0', 'aria-label': 'Buildings', title: 'Click a building to fly to it' }), found = h('small', { class: 'found', 'aria-live': 'polite' }), search = h('input', { type: 'search', placeholder: 'Address or name', 'aria-label': 'Search buildings by address or name', title: 'Find a building here by street, number or name' });
  const entries = all.map((item, i) => { const text = item.title ? `${item.title} ${item.name}` : item.name, e = h('div', { class: 'entry', role: 'option', id: 'entry' + i, 'aria-selected': 'false' }, h('span', {}, item.title || item.name), h('small', {}, item.title ? item.name : item.type === 'tower' ? `${Math.round(item.data.h)} m, ${city}` : `${(item.top - item.data.g).toFixed(0)} m tall`)); return { item, e, text: text.toLowerCase() }; });
  list.append(...entries.map(x => x.e)); const of = new Map(entries.map(x => [x.item, x])), itemOf = new Map(entries.map(x => [x.e, x])); let shown = entries;
  const filter = () => { const words = search.value.toLowerCase().split(/\s+/).filter(Boolean); shown = entries.filter(x => { const ok = words.every(w => x.text.includes(w)); x.e.hidden = !ok; return ok; }); found.textContent = words.length ? `${shown.length} of ${entries.length}` : every.length > most ? `${catalogue.buildings.length.toLocaleString()} buildings here. The list has the ${entries.length.toLocaleString()} ${named.length ? 'with a name' : 'largest'}.` : `${catalogue.buildings.length} buildings here${towers.length ? `, ${towers.length} towers ${city}` : ''}`; };
  search.addEventListener('input', filter); filter();
  const pick = x => { const r = x.e.getBoundingClientRect(); choose(x.item, { x: r.left + 12, y: r.top + r.height / 2 }); };
  list.addEventListener('click', e => { const x = itemOf.get(e.target.closest('.entry')); if (x) pick(x); });
  const step = d => { const i = shown.indexOf(of.get(selection.current)), n = shown[i < 0 ? (d > 0 ? 0 : shown.length - 1) : Math.max(0, Math.min(shown.length - 1, i + d))]; if (n) pick(n); };
  for (const t of [list, search]) t.addEventListener('keydown', e => { const d = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[e.key]; if (d) { e.preventDefault(); step(d); } else if (e.key === 'Enter' && shown.length) { e.preventDefault(); step(0); } });
  let old = null;
  selection.onChange(item => { old?.setAttribute('aria-selected', 'false'); const x = of.get(item) || item?.type === 'building' && entries.find(e => e.item.type === 'building' && (e.item.data.of ?? e.item.data.id) === (item.data.of ?? item.data.id) && item.data.id !== undefined); old = x?.e; if (!x) { list.removeAttribute('aria-activedescendant'); return; } x.e.setAttribute('aria-selected', 'true'); list.setAttribute('aria-activedescendant', x.e.id); if (!x.e.hidden) { const a = list.getBoundingClientRect(), r = x.e.getBoundingClientRect(); if (r.top < a.top || r.bottom > a.bottom) x.e.scrollIntoView({ block: 'center', behavior: still.matches ? 'auto' : 'smooth' }); } });
  return { title: 'Scene', only: 'place', element: h('div', { class: 'column' }, h('h3', {}, 'Layers'), h('ul', { class: 'layers' }, eyes), h('h3', {}, 'Buildings'), h('label', { class: 'search' }, icon('search'), search), found, list) };
}
