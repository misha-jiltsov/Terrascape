// Small helpers for building the interface without a framework.
export const $ = id => document.getElementById(id);

// h('button', { class: 'x', onclick: f }, 'text', child)
export function h(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  if (tag === 'a' && props.target === '_blank' && !props.title) e.title = `Opens ${new URL(props.href, location.href).host} in your web browser`;
  e.append(...children.flat().filter(c => c !== null && c !== undefined && c !== false)); return e;
}

// Line icons on a 16 px grid, drawn for this app.
const PATHS = {
  left: 'M2.5 3h11v10h-11zM6.5 3v10', right: 'M2.5 3h11v10h-11zM9.5 3v10', bottom: 'M2.5 3h11v10h-11zM2.5 9.5h11', eye: 'M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8zM8 6.2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6z', hidden: 'M2 2l12 12M6.5 3.7A6 6 0 0 1 8 3.5C12 3.5 14.5 8 14.5 8a11 11 0 0 1-2 2.5M9.6 12.3A6 6 0 0 1 8 12.5C4 12.5 1.5 8 1.5 8a11 11 0 0 1 2.4-2.8',
  close: 'M4 4l8 8M12 4l-8 8', more: 'M3.5 8h.01M8 8h.01M12.5 8h.01', down: 'M4.5 6.5L8 10l3.5-3.5', search: 'M7 2.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zM10.3 10.3l3.2 3.2', frame: 'M2.5 5.5v-3h3M10.5 2.5h3v3M13.5 10.5v3h-3M5.5 13.5h-3v-3M6 8h4M8 6v4', views: 'M2.5 3h11v10h-11zM9 3v10M9 8h4.5', go: 'M3 8h9M8.5 4.5L12 8l-3.5 3.5', bin: 'M3.5 4.5h9M6.5 4.5v-2h3v2M4.5 4.5l.6 9h5.8l.6-9', map: 'M2.5 4l3.7-1.5 3.6 1.5 3.7-1.5V12l-3.7 1.5L6.2 12l-3.7 1.5zM6.2 2.5V12M9.8 4v9.5',
  rect: 'M3 4.5h10v7H3zM1.8 3.3h2.4v2.4H1.8zM11.8 3.3h2.4v2.4h-2.4zM1.8 10.3h2.4v2.4H1.8zM11.8 10.3h2.4v2.4h-2.4z', poly: 'M8 2.5l5.5 4-2 6.5h-7l-2-6.5z', undo: 'M5.5 3.5L2.5 6.5l3 3M2.5 6.5h7a3.5 3.5 0 0 1 0 7H7',
  globe: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM2 8h12M8 2c2.2 1.7 3 3.7 3 6s-.8 4.3-3 6c-2.2-1.7-3-3.7-3-6s.8-4.3 3-6z', pin: 'M8 14s4.5-4.3 4.5-7.5a4.5 4.5 0 0 0-9 0C3.5 9.7 8 14 8 14zM8 5.2a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8z', plus: 'M8 3.5v9M3.5 8h9', minus: 'M3.5 8h9', north: 'M8 2l3.5 11L8 10.7 4.5 13z',
};
export const icon = name => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('class', 'icon'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', PATHS[name]); s.append(p); return s; };

export const iconButton = (name, label, onclick, props = {}) => h('button', { class: 'ib', type: 'button', title: label, 'aria-label': label, onclick, ...props }, icon(name));

// A row of buttons of which one is on. options: [[value, label, title?]]
export function segmented(label, options, onpick) {
  const box = h('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(([v, text, title]) => h('button', { type: 'button', title, 'data-v': v, onclick: () => onpick(v) }, text)));
  box.show = v => { for (const b of box.children) b.setAttribute('aria-pressed', b.dataset.v === String(v)); }; return box;
}

// A button that opens a list. fill() makes the contents each time it opens, so they are never out of date.
let menus = 0;
export function menu(label, fill, props = {}) {
  const list = h('div', { class: 'menu', popover: 'auto', id: 'menu' + menus++ }), b = h('button', { type: 'button', class: 'mb', 'aria-haspopup': 'true', 'aria-expanded': 'false', ...props }, label, props.bare ? null : icon('down'));
  const open = () => { list.replaceChildren(...fill(() => list.hidePopover(), () => open()).flat().filter(Boolean)); const r = b.getBoundingClientRect(); if (!list.matches(':popover-open')) list.showPopover(); const w = list.offsetWidth, hh = list.offsetHeight; list.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left)) + 'px'; list.style.top = (r.bottom + hh + 6 > innerHeight && r.top > hh ? r.top - hh - 4 : r.bottom + 4) + 'px'; };
  let wasOpen = false; b.addEventListener('pointerdown', () => { wasOpen = list.matches(':popover-open'); });
  b.addEventListener('click', e => { if (e.detail && wasOpen) { wasOpen = false; if (list.matches(':popover-open')) list.hidePopover(); return; } open(); list.querySelector('button,input')?.focus({ focusVisible: !e.detail }); });
  list.addEventListener('toggle', e => b.setAttribute('aria-expanded', e.newState === 'open'));
  list.addEventListener('keydown', e => { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); const all = [...list.querySelectorAll('button:not(:disabled),input')], i = all.indexOf(document.activeElement); all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus(); });
  document.body.append(list); b.list = list; return b;
}
export const item = (text, onclick, { note, checked, disabled, title } = {}) => h('button', { type: 'button', class: 'mi', onclick, title, disabled: !!disabled, role: checked === undefined ? null : 'menuitemcheckbox', 'aria-checked': checked === undefined ? null : String(!!checked) }, checked === undefined ? null : h('i', { class: 'tick' }, checked ? '✓' : ''), h('span', {}, text), note ? h('small', {}, note) : null);
export const heading = text => h('div', { class: 'mh' }, text);

export const when = t => new Date(t).toLocaleTimeString([], { hour12: false });
export const size = b => b > 1e9 ? (b / 1073741824).toFixed(2) + ' GB' : Math.round(b / 1048576) + ' MB';

// Saves text or a picture as a file on this computer
export const download = (blob, name) => { const a = h('a', { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
