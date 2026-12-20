// Which places are chosen, in the list on the left and on the globe alike, and the small card that says what can be done with them.
import { h } from '../ui/dom.js';
import { log } from '../core/log.js';
import { DEG, R } from './geo.js';
import { isPlain, nameAt } from './naming.js';

const button = (text, onclick, props) => h('button', { type: 'button', class: 'small', onclick, ...props }, text);
// again: the sheet that builds places again; it also holds the set of chosen places. box: the page element over the globe. rect(): the window the globe is drawn in
export function createPicks({ earth, builds, again, place, box, rect, exporting }) {
  const { picked } = again, card = h('div', { class: 'placecard', role: 'group', 'aria-label': 'Chosen place', hidden: true }), listeners = new Set(); box.append(card); let hover = '', sure = '', naming = '', key = '';
  const own = r => r.id !== 'alamo' && builds.possible, list = () => earth.regions.filter(r => picked.has(r.id)), changed = () => { sure = ''; again.changed(); for (const f of listeners) f(); draw(); };
  const P = {
    exporting, onChange: f => listeners.add(f), get hover() { return hover; }, has: id => picked.has(id), get size() { return picked.size; },
    // more: adds it to the others, or takes it out again. go: turn the globe when it cannot be seen
    pick(r, { more = false, go = false } = {}) { const had = picked.has(r.id); if (more) had ? picked.delete(r.id) : picked.add(r.id); else { picked.clear(); picked.add(r.id); } changed(); if (go && (!more || !had)) frame(); },
    clear() { if (!picked.size) return false; picked.clear(); changed(); return true; },
    point(id) { if (hover !== id) { hover = id; for (const f of listeners) f(); } },
    async rename(r, name) { name = name.trim().slice(0, 60); naming = ''; if (name && name !== r.name) try { await builds.rename(r, name); log(`Renamed ${r.name} to ${name}`, 'info', 'Earth'); } catch (e) { log(e.message, 'warning', 'Earth'); } key = ''; changed(); },
    startRename(id) { naming = id; key = ''; for (const f of listeners) f(); draw(); },
    get naming() { return naming; },
    // The field in which a name is typed. Enter keeps it, Esc does not.
    field(r) { let over = false; const end = keep => { if (over) return; over = true; if (keep) P.rename(r, i.value); else { naming = ''; key = ''; changed(); } }, i = h('input', { type: 'text', value: r.name, maxlength: '60', class: 'rename', 'aria-label': `New name for ${r.name}`, onkeydown: e => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); }, onclick: e => e.stopPropagation(), ondblclick: e => e.stopPropagation(), onblur: () => end(true) }); setTimeout(() => { if (i.isConnected) { i.focus(); i.select(); } }, 0); return i; },
    plain: () => earth.regions.filter(r => own(r) && isPlain(r.name)), busy: false,
    // Gives every place that still has an automatic name a clearer one
    async nameAll() { if (P.busy) return; P.busy = true; for (const f of listeners) f(); let n = 0; try { for (const r of P.plain()) { const name = await nameAt(r.lat, r.lon, earth.regions.filter(q => q !== r).map(q => q.name)); if (name) { await builds.rename(r, name); n++; } } log(`${n} places have a clearer name`, 'info', 'Earth'); } catch (e) { log(`Not all names could be found. ${e.message}`, 'warning', 'Earth'); } P.busy = false; key = ''; changed(); },
    update() { // once per frame: the card follows its place
      const l = list(); if (!l.length || earth.mode !== 'earth' || earth.tool || earth.busy) { card.hidden = true; return; } const r = rect(), spots = l.map(q => earth.labels.where(q.lat * DEG, q.lon * DEG, r.w, r.h)).filter(p => p && p[0] > 0 && p[1] > 0 && p[0] < r.w && p[1] < r.h); card.hidden = !spots.length; if (!spots.length) return;
      const w = card.offsetWidth, hh = card.offsetHeight, at = l.length > 1 ? [r.w / 2 + w / 2 + 24, r.h - 60] : spots[0], x = l.length > 1 ? at[0] - w - 24 : at[0] + 170 + w < r.w ? at[0] + 160 : at[0] - w - 24; card.style.transform = `translate(${Math.max(8, Math.min(r.w - w - 8, x)).toFixed(0)}px,${Math.max(8, Math.min(r.h - hh - 30, at[1] - hh / 2)).toFixed(0)}px)`;
    },
  };
  function draw() {
    const l = list(), mine = l.filter(own), k = JSON.stringify([l.map(r => [r.id, r.name, r.made]), sure, naming]); if (k === key) return; key = k; if (!l.length) { card.replaceChildren(); return; } const r = l[0];
    if (l.length > 1) { card.replaceChildren(h('b', {}, `${l.length} places chosen`), h('small', {}, l.slice(0, 6).map(q => q.name).join(', ')), h('div', { class: 'buttons' }, mine.length ? button('Regenerate…', () => again.show(mine), { title: 'Build the chosen places again' }) : null, mine.length ? button('Export…', () => exporting.show(mine), { title: 'Save them in one small file' }) : null, button('Choose none', () => P.clear()))); return; }
    card.replaceChildren(naming === r.id ? P.field(r) : h('b', {}, r.name), h('small', {}, r.where || (r.id === 'alamo' ? 'Came with the app' : 'Built by you')), h('small', {}, `${(r.half * 2).toLocaleString('en')} × ${(r.half * 2).toLocaleString('en')} m`), r.id === 'alamo' ? null : h('small', {}, `Built ${new Date(r.made).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}, version ${r.pipeline} of ${r.latest}`), r.pipeline < r.latest ? h('small', { class: 'stale', title: r.news.join('. ') }, 'Needs rebuilding for the latest fixes') : null,
      h('div', { class: 'buttons' }, button('Enter', () => earth.visit(r), { class: 'small main', title: 'Fly down and look at it in 3D' }), ...(own(r) ? [button('Export…', () => exporting.show([r]), { title: 'Save it, or parts of it, in one small file' }), button('Regenerate…', () => again.show([r]), { title: 'Build it again' }), button('Rename', () => P.startRename(r.id))] : []), ...(r.id !== 'alamo' ? [button(sure === r.id ? 'Delete?' : 'Delete', () => { if (sure === r.id) { sure = ''; picked.clear(); builds.remove(r); changed(); } else { sure = r.id; draw(); } }, { disabled: r.id === place.id, title: r.id === place.id ? 'This place is open. Open another one first.' : builds.possible ? 'Move it to the Recycle Bin' : 'Remove it from this browser' })] : [])));
  }
  // Turns the globe only when a chosen place is out of sight, or too small to see its shape
  function frame() {
    const l = list(), r = rect(); if (!l.length || earth.busy) return; const ps = l.map(q => earth.labels.where(q.lat * DEG, q.lon * DEG, r.w, r.h)), s = earth.control.state, small = Math.max(...l.map(q => q.half)) * 2 / (s.range * .77) * r.h < 40; if (!small && ps.every(p => p && p[0] > 60 && p[1] > 60 && p[0] < r.w - 60 && p[1] < r.h - 60)) return;
    const a = l.map(q => q.lat), o = l.map(q => q.lon), lat = (Math.min(...a) + Math.max(...a)) / 2, lon = (Math.min(...o) + Math.max(...o)) / 2, wide = Math.max(...l.map(q => Math.hypot((q.lat - lat) * DEG * R, (q.lon - lon) * DEG * R * Math.cos(lat * DEG)) + q.half)); earth.go(lat, lon, Math.min(1.5e7, Math.max(1800, wide * 4.5)));
  }
  addEventListener('keydown', e => { if (e.key !== 'Escape' || e.defaultPrevented || earth.mode !== 'earth' || earth.tool || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || document.querySelector('.menu:popover-open,.check,dialog[open]')) return; if (P.clear()) e.preventDefault(); });
  return P;
}
