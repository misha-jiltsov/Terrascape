// Tasks panel: pieces of work this app has done or is doing, with how long they took.
import { h } from '../dom.js';
import { tasks, onLog } from '../../core/log.js';

const took = ms => ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`, STATE = { running: 'Running', done: 'Done', failed: 'Failed', stopped: 'Stopped' };
export function createTasksPanel() {
  const list = h('table', { class: 'tasks' }); let visible = false, timer = 0;
  const fill = () => { list.replaceChildren(h('thead', {}, h('tr', {}, ['Task', 'State', 'Time', 'Result'].map(t => h('th', { scope: 'col' }, t)))), h('tbody', {}, [...tasks].reverse().map(t => h('tr', { class: t.state }, h('td', { class: t.name.startsWith('  ') ? 'sub' : '' }, t.name.trim()), h('td', {}, STATE[t.state]), h('td', { class: 'n' }, took(t.state === 'running' ? performance.now() - t.began : t.took)), h('td', {}, t.state === 'running' && t.progress !== null ? h('progress', { value: t.progress, max: 1, 'aria-label': t.name }) : null, t.note, t.state === 'running' && t.stop ? h('button', { type: 'button', class: 'small', onclick: () => t.stop() }, 'Stop') : null))))); clearTimeout(timer); if (visible && tasks.some(t => t.state === 'running')) timer = setTimeout(fill, 500); };
  onLog(what => { if (what === 'task' && visible) fill(); });
  return { title: 'Tasks', element: h('div', { class: 'scroll' }, list), shown(v) { visible = v; if (v) fill(); else clearTimeout(timer); } };
}
