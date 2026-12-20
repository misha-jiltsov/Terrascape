// Finding a place: coordinates and known towns are found on this computer, anything else is asked of OpenStreetMap's search when Enter is pressed.
// OpenStreetMap does not allow asking while someone types, so it is never done.
import { h, icon } from '../ui/dom.js';
import { log } from '../core/log.js';
import { DEG, parseCoordinates, dmsPair } from './geo.js';
import { isDesktop } from './tiles.js';

const plain = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(), answers = new Map(); let last = 0;
async function ask(q, service) {
  const key = plain(q); if (answers.has(key)) return answers.get(key); let list;
  if (isDesktop()) { const r = await fetch('/search?q=' + encodeURIComponent(q)); list = await r.json(); if (!r.ok) throw new Error(list.error || 'The search did not work.'); }
  else {
    if (!service.enabled) throw new Error('Online search is switched off.'); const rest = last + 1100 - Date.now(); last = Math.max(Date.now(), last + 1100); if (rest > 0) await new Promise(r => setTimeout(r, rest));
    const r = await fetch(`${service.url}?${new URLSearchParams({ q, format: 'jsonv2', limit: '6', 'accept-language': 'en' })}`); if (!r.ok) throw new Error(`The search service answered ${r.status}.`); list = (await r.json()).map(p => ({ name: p.name, text: p.display_name, lat: +p.lat, lon: +p.lon, box: (p.boundingbox || []).map(Number), type: p.addresstype || p.type }));
  }
  answers.set(key, list); return list;
}
// How far away to stop: the whole of what was found should fit
const rangeFor = p => { const [s, n, w, e] = p.box || []; if (![s, n, w, e].every(Number.isFinite)) return 8000; const size = Math.max((n - s) * 111320, Math.min(360, e - w) * 111320 * Math.cos(p.lat * DEG) / 1.6); return Math.min(1.6e7, Math.max(900, size * 1.35)); };

export function createSearch({ data, service, regions, go, goRegion }) {
  const input = h('input', { type: 'search', placeholder: 'Place, address or coordinates', 'aria-label': 'Search for a place, an address or coordinates', title: 'Type a name, an address, or coordinates such as 46.02, 7.75 ( / )', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'found', autocomplete: 'off', spellcheck: 'false', maxlength: '120' }), list = h('div', { class: 'menu results', id: 'found', role: 'listbox', popover: 'manual' }), note = h('div', { class: 'soft', role: 'status' });
  const box = h('form', { class: 'search find', onsubmit: e => { e.preventDefault(); submit(); } }, icon('search'), input); document.body.append(list); const towns = data.places.map(p => [plain(p[0]), p]); let options = [], at = -1, turn = 0;
  const close = () => { if (list.matches(':popover-open')) list.hidePopover(); input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); at = -1; };
  const open = () => { const r = box.getBoundingClientRect(); list.style.left = r.left + 'px'; list.style.top = r.bottom + 4 + 'px'; list.style.width = Math.max(r.width, 330) + 'px'; if (!list.matches(':popover-open')) list.showPopover(); input.setAttribute('aria-expanded', 'true'); };
  const choose = o => { close(); input.blur(); o.run(); };
  const show = (found, text) => { options = found; at = -1; list.replaceChildren(...found.map((o, i) => h('button', { type: 'button', class: 'mi', role: 'option', id: 'found' + i, tabindex: '-1', 'aria-selected': 'false', onpointerdown: e => e.preventDefault(), onclick: () => choose(o) }, h('span', {}, o.name), h('small', {}, o.text)))); note.textContent = text || ''; if (text) list.append(note); if (found.length || text) open(); else close(); };
  const mark = i => { at = (i + options.length) % options.length; [...list.querySelectorAll('.mi')].forEach((e, k) => { e.setAttribute('aria-selected', String(k === at)); if (k === at) e.scrollIntoView({ block: 'nearest' }); }); input.setAttribute('aria-activedescendant', 'found' + at); };
  const local = q => {
    const c = parseCoordinates(q); if (c) return [{ name: 'Go to these coordinates', text: dmsPair(c.lat, c.lon), run: () => go(c.lat, c.lon, 3000, q) }]; const k = plain(q.trim()); if (k.length < 2) return [];
    const own = regions.filter(r => plain(r.name).includes(k)).map(r => ({ name: r.name, text: 'rebuilt in 3D', run: () => goRegion(r) })), hits = [...towns.filter(t => t[0].startsWith(k)), ...towns.filter(t => !t[0].startsWith(k) && t[0].includes(k))].slice(0, 7 - own.length); // towns are already sorted by importance
    return [...own, ...hits.map(([, p]) => ({ name: p[0], text: p[1], run: () => go(p[2], p[3], p[5] > 2e6 ? 45000 : p[5] > 2e5 ? 22000 : 11000, p[0]) }))];
  };
  async function submit() {
    const q = input.value.trim(); if (!q) return; if (at >= 0) return choose(options[at]); const c = parseCoordinates(q); if (c) return choose(local(q)[0]); const mine = ++turn; show(local(q), 'Asking OpenStreetMap…');
    try { const found = await ask(q, service); if (mine !== turn) return; const online = found.map(p => ({ name: p.name || p.text.split(',')[0], text: p.text, run: () => go(p.lat, p.lon, rangeFor(p), p.name || q) })), near = local(q).filter(o => o.text === 'rebuilt in 3D'); show([...near, ...online], online.length ? 'Results © OpenStreetMap contributors' : 'OpenStreetMap does not know this place.'); if (online.length + near.length === 1) choose([...near, ...online][0]); log(`Searched for a place: ${found.length} found`, 'info', 'Earth'); }
    catch (e) { if (mine !== turn) return; show(local(q), navigator.onLine === false ? 'No internet connection. Only the towns stored in the app can be found.' : `The online search did not work. ${e.message}`); log(`Place search: ${e.message}`, 'warning', 'Earth'); }
  }
  input.addEventListener('input', () => { turn++; const f = local(input.value); show(f, input.value.trim().length > 1 && !parseCoordinates(input.value) ? 'Press Enter to search OpenStreetMap' : ''); });
  input.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); if (list.matches(':popover-open')) close(); else input.blur(); } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && options.length) { e.preventDefault(); mark(at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1)); } });
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) close(); }, 120)); input.addEventListener('focus', () => { if (input.value.trim().length > 1) input.dispatchEvent(new Event('input')); });
  return { element: box, focus: () => { input.focus(); input.select(); } };
}
