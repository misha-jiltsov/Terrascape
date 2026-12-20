// Console panel: what the app said, newest last. Warnings and errors from the 3D engine arrive here too.
import { h, segmented, when } from '../dom.js';
import { entries, onLog, clearLog } from '../../core/log.js';

export function createConsolePanel() {
  let level = 'all', visible = false, last = null; const list = h('div', { class: 'log', role: 'log', tabindex: '0', 'aria-label': 'Messages', title: 'What the app did, newest at the bottom' }), fits = e => level === 'all' || e.level === level || (level === 'warning' && e.level === 'error');
  const line = e => h('div', { class: 'line ' + e.level }, h('time', {}, when(e.time)), h('b', {}, e.source), h('span', {}, e.text));
  const fill = () => { const a = entries.filter(fits); list.replaceChildren(...(a.length ? a.map(line) : [h('p', { class: 'empty' }, level === 'all' ? 'Nothing has happened yet. What the app does is written here.' : 'No warnings or errors.')])); list.scrollTop = list.scrollHeight; last = entries.at(-1); };
  const copy = h('button', { type: 'button', class: 'small', title: 'Copy the messages shown here as text', onclick: async () => { const text = entries.filter(fits).map(e => `${when(e.time)} [${e.level}] ${e.source}: ${e.text}`).join('\n'); let ok = true; try { await navigator.clipboard.writeText(text); } catch { const t = h('textarea', { style: 'position:fixed;opacity:0' }); t.value = text; document.body.append(t); t.select(); ok = document.execCommand('copy'); t.remove(); } copy.textContent = ok ? 'Copied' : 'Could not copy'; setTimeout(() => { copy.textContent = 'Copy'; }, 1500); } }, 'Copy');
  const pick = segmented('Which messages', [['all', 'All', 'Every message'], ['warning', 'Warnings', 'Warnings and errors'], ['error', 'Errors', 'Only errors']], v => { level = v; pick.show(v); fill(); }); pick.show(level);
  onLog(what => { if (what !== 'log' || !visible) return; const e = entries.at(-1); if (!e || e === last) { fill(); return; } last = e; if (!fits(e)) return; const end = list.scrollHeight - list.scrollTop - list.clientHeight < 30; list.querySelector('.empty')?.remove(); list.append(line(e)); while (list.children.length > 500) list.firstChild.remove(); if (end) list.scrollTop = list.scrollHeight; });
  return { title: 'Console', element: h('div', { class: 'column' }, h('div', { class: 'tools' }, pick, h('span', { class: 'gap' }), copy, h('button', { type: 'button', class: 'small', title: 'Remove all messages from this list', onclick: clearLog }, 'Clear')), list), shown(v) { if (v && !visible) { visible = true; fill(); } visible = v; } };
}
