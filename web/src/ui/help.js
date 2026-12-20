// Help for someone who opens the app for the first time: a card that says where to start, and a sheet with every shortcut (F1).
import { h, iconButton } from './dom.js';

const SHEET = [
  ['Anywhere', [['F1', 'This sheet'], ['1 to 5', 'Earth, Explore, Inspect, Maps, Performance'], ['H', 'Hide all panels, and show them again'], ['Ctrl S', 'Save the project to a file'], ['Ctrl O', 'Open a project file'], ['Drop', 'A .place file on the window: import it'], ['Esc', 'Close, or let go of what is chosen'], ...(window.desktop ? [['F11', 'Full screen']] : [])]],
  ['In a 3D place', [['Click', 'Look around with the mouse. Esc frees it again'], ['Drag', 'Look around without that'], ['W A S D', 'Walk (arrow keys too)'], ['Shift', 'Run'], ['C', 'Crouch: slow, and never over an edge'], ['Space', 'Jump'], ['Space twice', 'Fly, and stop flying'], ['F', 'Show the chosen thing from above']]],
  ['While flying', [['Space', 'Up'], ['Shift', 'Down. Touch the ground to walk again'], ['W twice', 'Fly (or run) fast']]],
  ['Inspecting', [['Click', 'With the mouse caught: what is at the cross, and where its data comes from'], ['Space', 'In a view from above: start flying']]],
  ['On the globe', [['Drag', 'Move the Earth'], ['Wheel, + −', 'Closer and further away'], ['Right drag', 'Lean and turn (or hold Shift and drag)'], ['W A S D', 'Move (arrow keys too)'], ['Q E', 'Turn'], ['N', 'North up'], ['/', 'Find a place'], ['Double click', 'Fly closer']]],
  ...(window.desktop ? [['Choosing a region to build', [['Drag', 'Draw a rectangle'], ['Click', 'Set a corner of a polygon'], ['Enter', 'Finish the polygon'], ['Backspace', 'Take back the last corner'], ['Arrow keys', 'Move a corner that has the focus'], ['Delete', 'Remove that corner'], ['Esc', 'Cancel']]]] : []),
];

// steps: [[what the button says, one line about it, what it does]]. seen: was the card closed before? onSeen(): it has been closed now
export function createHelp({ box, steps, seen, onSeen }) {
  const keys = text => h('dt', {}, text.split(/( to |, )/).flatMap(t => /^( to |, )$/.test(t) ? t : t.split(' ').length > 1 && /^(W A|E Q|Q E|Ctrl|\+)/.test(t) ? t.split(' ').flatMap(k => [h('kbd', {}, k), ' ']) : h('kbd', {}, t)));
  const sheet = h('dialog', { class: 'keys', 'aria-label': 'Shortcuts', tabindex: '-1', onclick: e => { if (e.target === sheet) sheet.close(); }, onkeydown: e => { e.stopPropagation(); if (e.key === 'F1') { e.preventDefault(); sheet.close(); } } },
    h('header', {}, h('h2', {}, 'Shortcuts'), h('div', { class: 'gap' }), h('button', { type: 'button', class: 'small', title: 'Show the card for newcomers again', onclick: () => { sheet.close(); card.hidden = false; } }, 'Where to start'), iconButton('close', 'Close (Esc)', () => sheet.close())),
    h('div', { class: 'columns' }, SHEET.map(([title, list]) => h('section', {}, h('h3', {}, title), h('dl', {}, list.map(([k, t]) => h('div', {}, keys(k), h('dd', {}, t))))))));
  const done = () => { if (card.hidden) return; card.hidden = true; onSeen(); };
  const card = h('section', { class: 'start', 'aria-label': 'Where to start', hidden: seen }, h('header', {}, h('h2', {}, 'Where to start'), iconButton('close', 'Close this card', done)),
    h('ul', {}, steps.map(([name, about, go]) => h('li', {}, h('button', { type: 'button', title: about, onclick: () => { done(); go(); } }, h('b', {}, name), h('small', {}, about))))), h('p', { class: 'soft' }, 'Press ', h('kbd', {}, 'F1'), ' at any time for all shortcuts.'));
  box.append(card); document.body.append(sheet);
  return { toggle() { if (sheet.open) return sheet.close(); sheet.showModal(); sheet.focus(); }, get open() { return sheet.open; } };
}
