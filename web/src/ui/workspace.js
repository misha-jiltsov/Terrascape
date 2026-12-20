// The studio layout: three docks (left, right, bottom) around the viewports. Every panel is a tab that can live in any dock.
// The 3D canvas fills the whole window behind everything; the layout only decides which rectangle of it is drawn. Opening or
// resizing a panel therefore never has to rebuild the drawing surface, which is what makes such motion stutter elsewhere.
import { h, icon, iconButton, menu, item, heading } from './dom.js';
import { Spring, flip } from './motion.js';

const SIDES = ['left', 'right', 'bottom'], NAME = { left: 'Left', right: 'Right', bottom: 'Bottom' }, TOP = 44, STATUS = 24, MIN = { left: 220, right: 250, bottom: 130 }, ROOM = { x: 340, y: 180 };
const docks = (left, right, bottom) => ({ left, right, bottom });

// What each workspace looks like until the user changes it
export const WORKSPACES = {
  earth: { label: 'Earth', title: 'The whole planet', open: docks(true, true, false), views: [], active: { left: 'layers', right: 'layer' } },
  explore: { label: 'Explore', title: 'Only the 3D view', open: docks(false, false, false), views: [] },
  inspect: { label: 'Inspect', title: 'Layers, buildings and their data', open: docks(true, true, false), views: [] },
  maps: { label: 'Maps', title: 'The 3D view beside the aerial photo and the height map', open: docks(false, true, false), views: ['aerial', 'height'] },
  performance: { label: 'Performance', title: 'Frame times, memory and settings', open: docks(false, true, true), views: [], active: { bottom: 'performance' } },
};
const PLACES = { left: ['scene', 'layers', 'sources'], right: ['properties', 'layer', 'build', 'here'], bottom: ['console', 'performance', 'tasks'] }, SIZES = { left: 280, right: 300, bottom: 230 };

const fresh = name => { const w = WORKSPACES[name]; return { open: { ...w.open }, size: { ...SIZES }, tabs: structuredClone(PLACES), active: { left: 'scene', right: 'properties', bottom: 'console', ...w.active }, views: [...w.views], share: .36 }; };
// Takes over the good parts of a saved layout; every panel must end up in exactly one dock. known: the panels this workspace has.
function repair(saved, name, known) {
  const l = fresh(name); if (!saved || typeof saved !== 'object') { for (const s of SIDES) l.tabs[s] = l.tabs[s].filter(p => known.includes(p)); return l; } const used = new Set(), tabs = { left: [], right: [], bottom: [] };
  for (const s of SIDES) { for (const p of Array.isArray(saved.tabs?.[s]) ? saved.tabs[s] : []) if (known.includes(p) && !used.has(p)) { used.add(p); tabs[s].push(p); } if (typeof saved.open?.[s] === 'boolean') l.open[s] = saved.open[s]; if (saved.size?.[s] >= 100 && saved.size[s] < 4000) l.size[s] = saved.size[s]; }
  for (const s of SIDES) for (const p of PLACES[s]) if (!used.has(p) && known.includes(p)) tabs[s].push(p); l.tabs = tabs;
  for (const s of SIDES) { l.active[s] = tabs[s].includes(saved.active?.[s]) ? saved.active[s] : tabs[s].includes(l.active[s]) ? l.active[s] : tabs[s][0]; }
  if (Array.isArray(saved.views)) l.views = saved.views.filter(v => typeof v === 'string'); if (saved.share > .15 && saved.share < .75) l.share = saved.share; return l;
}

// panels: { id: { title, element, only?, shown?(visible) } }. only: 'earth' or 'place' for panels that make sense in just one of the two
export function createWorkspace({ store, panels, center, onRect }) {
  const known = Object.keys(panels), has = (id, w) => !panels[id].only || (panels[id].only === 'earth') === (w === 'earth'), knownIn = w => known.filter(id => has(id, w)); let name = WORKSPACES[store.get('workspace')] ? store.get('workspace') : 'inspect', L = repair(store.get('layouts')[name], name, knownIn(name)), bare = false, dirty = true;
  const S = { left: new Spring(0), right: new Spring(0), bottom: new Spring(0), side: new Spring(0) }, D = {}, listeners = new Set(), tabsOf = {};
  const save = () => { store.data.layouts[name] = L; store.touch(); }, tell = () => { for (const f of listeners) f(); };

  for (const s of SIDES) {
    const tabs = h('div', { class: 'tabs', role: 'tablist', 'aria-label': `${NAME[s]} panels` }), body = h('div', { class: 'body' });
    const grip = h('div', { class: `grip ${s}`, role: 'separator', tabindex: '0', 'aria-label': `Resize the ${s} panel`, title: 'Drag to resize. Double click for the usual size.', 'aria-orientation': s === 'bottom' ? 'horizontal' : 'vertical' });
    const more = menu(icon('more'), close => [heading(`Move ${panels[L.active[s]]?.title ?? 'panel'} to`), ...SIDES.filter(o => o !== s).map(o => item(NAME[o], () => { close(); W.move(L.active[s], o); }))], { class: 'ib', bare: true, title: 'Move this panel', 'aria-label': 'Move this panel' });
    const dock = h('aside', { class: `dock ${s}`, 'aria-label': `${NAME[s]} dock` }, h('header', {}, tabs, more, iconButton('close', `Close the ${s} dock`, () => W.toggle(s, false))), body, grip); document.body.append(dock); D[s] = { dock, tabs, body, grip };
    grip.addEventListener('pointerdown', e => { if (e.button) return; grip.setPointerCapture(e.pointerId); grip.classList.add('on'); const x = e.clientX, y = e.clientY, was = L.size[s]; const go = q => resize(s, was + (s === 'left' ? q.clientX - x : s === 'right' ? x - q.clientX : y - q.clientY)); grip.onpointermove = go; grip.onpointerup = grip.onpointercancel = () => { grip.onpointermove = grip.onpointerup = grip.onpointercancel = null; grip.classList.remove('on'); save(); }; });
    grip.addEventListener('keydown', e => { const d = { ArrowLeft: s === 'left' ? -16 : s === 'right' ? 16 : 0, ArrowRight: s === 'left' ? 16 : s === 'right' ? -16 : 0, ArrowUp: s === 'bottom' ? 16 : 0, ArrowDown: s === 'bottom' ? -16 : 0 }[e.key]; if (d) { e.preventDefault(); resize(s, L.size[s] + d); save(); } });
    grip.addEventListener('dblclick', () => { resize(s, SIZES[s]); save(); });
  }
  for (const id of known) { const el = panels[id].element; el.classList.add('panel'); el.id = 'panel-' + id; el.setAttribute('role', 'tabpanel'); el.setAttribute('aria-label', panels[id].title); tabsOf[id] = makeTab(id); }

  function makeTab(id) {
    const t = h('button', { type: 'button', class: 'tab', role: 'tab', 'aria-controls': 'panel-' + id, title: `${panels[id].title}. Drag to move it to another side.` }, panels[id].title); let sx, sy, ghost = null, target = null, moved = false;
    t.addEventListener('click', () => { if (!moved) W.show(id); moved = false; });
    t.addEventListener('keydown', e => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const all = [...t.parentElement.children], n = all[(all.indexOf(t) + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length]; n.focus(); n.click(); });
    t.addEventListener('pointerdown', e => { if (e.button) return; sx = e.clientX; sy = e.clientY; moved = false; t.setPointerCapture(e.pointerId); t.onpointermove = drag; t.onpointerup = () => drop(true); t.onpointercancel = () => drop(false); });
    const sideAt = (x, y) => { const r = W.zones(); return SIDES.find(s => x >= r[s].x && x <= r[s].x + r[s].w && y >= r[s].y && y <= r[s].y + r[s].h) || null; };
    function drag(e) {
      if (!ghost) { if (Math.hypot(e.clientX - sx, e.clientY - sy) < 6) return; moved = true; ghost = h('div', { class: 'ghost drag' }, panels[id].title); document.body.append(ghost, zone); document.body.classList.add('moving'); }
      ghost.style.transform = `translate(${e.clientX + 10}px,${e.clientY + 8}px)`; const s = sideAt(e.clientX, e.clientY); if (s !== target) { target = s; zone.hidden = !s; if (s) { const r = W.zones()[s]; Object.assign(zone.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); } }
    }
    function drop(ok) { t.onpointermove = t.onpointerup = t.onpointercancel = null; if (!ghost) return; const r = ghost.getBoundingClientRect(); ghost.remove(); zone.remove(); document.body.classList.remove('moving'); ghost = null; const s = target; target = null; if (ok && s) W.move(id, s, r); }
    return t;
  }
  const zone = h('div', { class: 'zone', hidden: true });

  // The sizes that fit this window; the saved ones are kept for when it grows again.
  const fitted = () => { const W0 = innerWidth, H0 = innerHeight - TOP - STATUS, has = s => L.open[s] && L.tabs[s].length > 0 && !bare, want = s => has(s) ? Math.max(Math.min(MIN[s], L.size[s]), L.size[s]) : 0; let l = want('left'), r = want('right'); const over = l + r + ROOM.x - W0; if (over > 0 && l + r) { const k = Math.max(0, (W0 - ROOM.x)) / (l + r); l *= k; r *= k; } return { left: Math.round(l), right: Math.round(r), bottom: Math.round(Math.min(want('bottom'), Math.max(0, H0 - ROOM.y))) }; };
  let full = { left: 0, right: 0, bottom: 0 }; // sizes while open; a closing dock keeps its size as it slides away
  function aim(now = false) { const f = fitted(); for (const s of SIDES) { S[s].to(f[s], now); if (f[s]) full[s] = f[s]; } S.side.to(L.views.length && !bare ? L.share * 1000 : 0, now); dirty = true; }
  function resize(s, v) { L.size[s] = Math.max(MIN[s], Math.min(s === 'bottom' ? innerHeight - TOP - STATUS - ROOM.y : innerWidth - ROOM.x - 60, Math.round(v))); aim(true); D[s].grip.setAttribute('aria-valuenow', L.size[s]); }

  function arrange() { // puts the panels into their docks
    for (const id of known) if (!has(id, name)) panels[id].element.remove();
    for (const s of SIDES) { const { tabs, body, dock } = D[s], list = L.tabs[s]; if (!list.includes(L.active[s])) L.active[s] = list[0]; tabs.replaceChildren(...list.map(id => tabsOf[id])); for (const id of list) { const on = id === L.active[s], el = panels[id].element; if (el.parentElement !== body) body.append(el); el.hidden = !on; tabsOf[id].setAttribute('aria-selected', on); tabsOf[id].tabIndex = on ? 0 : -1; } dock.classList.toggle('empty', !list.length); }
    for (const id of known) panels[id].shown?.(W.visible(id));
  }

  const W = {
    get name() { return name; }, get bare() { return bare; }, get layout() { return L; }, TOP, STATUS,
    onChange: f => listeners.add(f),
    isOpen: s => L.open[s] && L.tabs[s].length > 0, hasPanels: s => L.tabs[s].length > 0,
    visible: id => SIDES.some(s => L.open[s] && L.active[s] === id) && !bare,
    toggle(s, on = !L.open[s]) { if (on && !L.tabs[s].length) return; L.open[s] = on; aim(); for (const id of known) panels[id].shown?.(W.visible(id)); save(); tell(); },
    show(id) { const s = SIDES.find(q => L.tabs[q].includes(id)); if (!s) return; L.active[s] = id; arrange(); if (!L.open[s]) W.toggle(s, true); else { save(); tell(); } },
    move(id, to) { const all = known.map(k => tabsOf[k]); flip(all, () => { for (const s of SIDES) L.tabs[s] = L.tabs[s].filter(p => p !== id); L.tabs[to].push(id); L.active[to] = id; L.open[to] = true; arrange(); aim(); }); save(); tell(); },
    use(next) { if (!WORKSPACES[next]) return; save(); name = next; store.set('workspace', name); L = repair(store.get('layouts')[name], name, knownIn(name)); arrange(); aim(); tell(); },
    reset() { L = repair(null, name, knownIn(name)); arrange(); aim(); save(); tell(); },
    setViews(v) { L.views = v; aim(); save(); tell(); }, setShare(v, done) { L.share = Math.max(.18, Math.min(.72, v)); S.side.to(L.share * 1000, true); dirty = true; if (done) save(); },
    setBare(v) { bare = v; document.body.classList.toggle('clean', v); aim(true); arrange(); },
    zones() { const t = TOP, H = innerHeight - TOP - STATUS, l = W.isOpen('left') ? S.left.value : 150, r = W.isOpen('right') ? S.right.value : 150, b = W.isOpen('bottom') ? S.bottom.value : 120; return { left: { x: 0, y: t, w: l, h: H }, right: { x: innerWidth - r, y: t, w: r, h: H }, bottom: { x: l, y: innerHeight - STATUS - b, w: innerWidth - l - r, h: b } }; },
    // Called once per drawn frame, before drawing. Costs nothing while the layout is at rest.
    step(dt) {
      let moving = false; for (const k in S) moving = S[k].step(dt) || moving; if (!moving && !dirty) return; dirty = false;
      const l = Math.round(S.left.value), r = Math.round(S.right.value), b = Math.round(S.bottom.value), t = bare ? 0 : TOP, st = bare ? 0 : STATUS, set = (e, o) => Object.assign(e.style, o);
      set(D.left.dock, { top: t + 'px', bottom: st + 'px', width: full.left + 'px', transform: `translateX(${l - full.left}px)`, visibility: l > .5 ? 'visible' : 'hidden' });
      set(D.right.dock, { top: t + 'px', bottom: st + 'px', width: full.right + 'px', transform: `translateX(${full.right - r}px)`, visibility: r > .5 ? 'visible' : 'hidden' });
      set(D.bottom.dock, { left: l + 'px', right: r + 'px', bottom: st + 'px', height: full.bottom + 'px', transform: `translateY(${full.bottom - b}px)`, visibility: b > .5 ? 'visible' : 'hidden' });
      const area = { x: l, y: t, w: innerWidth - l - r, h: innerHeight - t - st - b }, side = Math.round(S.side.value / 1000 * area.w); set(center, { left: area.x + 'px', top: area.y + 'px', width: area.w + 'px', height: area.h + 'px' });
      onRect({ main: { x: area.x, y: area.y, w: area.w - side, h: area.h }, side, share: L.share, settled: !Object.values(S).some(q => q.moving) });
    },
  };
  addEventListener('resize', () => aim(true)); arrange(); aim(true); return W;
}
