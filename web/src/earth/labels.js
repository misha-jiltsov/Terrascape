// Names of towns and countries, borders, and the marks for places that exist in 3D. Names are ordinary page text laid over the globe, so they stay sharp.
import * as THREE from '../../three.module.js';
import { clamp } from '../core/util.js';
import { h } from '../ui/dom.js';
import { R, DEG, dirOf, frameAt } from './geo.js';

const MOST = 46;
export function createLabels({ box, globe, cam, control, data, regions, onRegion, onDouble, picks, onMenu }) {
  const layer = h('div', { class: 'names', 'aria-hidden': 'true' }), marks = h('div', { class: 'marks' }), pool = []; box.append(layer, marks); let names = true, shown = [], next = 0;
  const all = [...data.nations.map(([name, lat, lon, rank]) => ({ name, lat, lon, nation: true, near: rank <= 2 ? 2.5e6 : rank <= 3 ? 1.2e6 : 4e5, far: rank <= 2 ? 3e7 : rank <= 3 ? 1.3e7 : 6e6, order: rank - 3 })), ...data.places.map(([name, , lat, lon, rank, people]) => ({ name, lat, lon, near: 3000, far: 1.5e7 / 1.75 ** rank, order: rank, people }))].map(p => ({ ...p, dir: dirOf(p.lat * DEG, p.lon * DEG) })).sort((a, b) => a.order - b.order);

  // ---------- borders: lines on the sea-level ball, hidden behind the planet and faded out close up, where they are too coarse
  const points = []; for (const l of data.borders) for (let i = 2; i < l.length; i += 2) for (const k of [i - 2, i]) { const d = dirOf(l[k + 1] / 100 * DEG, l[k] / 100 * DEG); points.push(d.x * R, d.y * R, d.z * R); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points), 3)); const ink = { value: 0 };
  const lines = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { ink }, vertexShader: 'uniform float ink;varying float a;void main(){vec4 m=modelViewMatrix*vec4(position,1.);vec3 up=normalize(mat3(modelViewMatrix)*position);a=ink*smoothstep(0.,.12,dot(up,-normalize(m.xyz)));gl_Position=projectionMatrix*m;}', fragmentShader: 'varying float a;void main(){if(a<.01)discard;gl_FragColor=vec4(1.,.93,.8,a);}' })); lines.frustumCulled = false; lines.renderOrder = 5; globe.scene.add(lines);

  // ---------- places that exist in 3D: a pin, and close up the outline of the rebuilt ground
  const outline = r => { const s = 24; return [0, 1, 2, 3].flatMap(q => Array.from({ length: s }, (_, i) => { const a = -1 + 2 * i / s; return [[a, -1], [1, a], [-a, 1], [-1, -a]][q].map(v => v * r.half); })); };
  const pins = [], addPin = r => {
    const b = h('button', { type: 'button', class: 'pin', title: `${r.name}: rebuilt in 3D. Click to choose it, double-click to enter.`, onclick: e => onRegion(r, e), ondblclick: e => { e.stopPropagation(); onDouble(r); }, onpointerenter: () => picks()?.point(r.id), onpointerleave: () => picks()?.point(''), oncontextmenu: e => { e.preventDefault(); e.stopPropagation(); onMenu(r, e.clientX, e.clientY); } }, h('i', {}), h('span', {}, r.name, h('small', {}, 'rebuilt in 3D'))); marks.append(b);
    const corners = outline(r), loop = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xf08a3c, transparent: true, depthTest: false, toneMapped: false })); loop.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(corners.length * 3), 3)); loop.frustumCulled = false; loop.renderOrder = 6; loop.matrixAutoUpdate = false; globe.scene.add(loop);
    // a chosen place is filled, and its outline is drawn a second time a little further out, because lines are always one pixel wide
    const fill = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffb066, transparent: true, opacity: .3, depthTest: false, side: THREE.DoubleSide, toneMapped: false })), edge = []; corners.forEach((_, i) => edge.push(i, (i + 1) % corners.length, corners.length)); fill.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((corners.length + 1) * 3), 3)); fill.geometry.setIndex(edge); fill.frustumCulled = false; fill.renderOrder = 5; fill.matrixAutoUpdate = false; fill.visible = false;
    const rims = [1, 2, 3].map(k => { const o = new THREE.LineLoop(loop.geometry, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false, toneMapped: false })); o.frustumCulled = false; o.renderOrder = 6; o.matrixAutoUpdate = false; o.visible = false; o.k = k; return o; }); globe.scene.add(fill, ...rims);
    pins.push({ fill, rims, r, b, loop, corners, dir: dirOf(r.lat * DEG, r.lon * DEG), drawn: -1 });
  };
  const sync = () => { for (const n of [...pins]) if (!regions.includes(n.r)) { n.b.remove(); globe.scene.remove(n.loop, n.fill, ...n.rims); n.loop.geometry.dispose(); n.fill.geometry.dispose(); pins.splice(pins.indexOf(n), 1); } for (const r of regions) if (!pins.some(n => n.r === r)) addPin(r); }; sync();
  const spot = { b: h('div', { class: 'spot', hidden: true }), dir: null, lat: 0, lon: 0 }; marks.append(spot.b);
  const p = new THREE.Vector3(), q = new THREE.Vector3(); let rim = .03; // how flat a spot may be seen: from far away, names at the very edge of the globe would pile up and hang over it
  // Where a spot appears, in pixels from the left top of the view; null when it is behind the planet or outside
  const project = (dir, height, w, hh, margin = 0) => { p.copy(dir).multiplyScalar(R + height); q.copy(cam.position).sub(p); if (q.dot(dir) < q.length() * rim) return null; p.project(cam); if (p.z > 1) return null; const x = (p.x + 1) / 2 * w, y = (1 - p.y) / 2 * hh; return x > -margin && y > -margin && x < w + margin && y < hh + margin ? [x, y] : null; };

  return {
    sync, // after places were added or removed
    // Where a spot on the ground (in radians) appears, in pixels from the left top of the view of the given size
    where: (lat, lon, w, hh) => project(dirOf(lat, lon), control.groundAt(lat, lon), w, hh, 1e5),
    // Marks a chosen spot, in degrees
    mark(lat, lon) { spot.lat = lat * DEG; spot.lon = lon * DEG; spot.dir = dirOf(spot.lat, spot.lon); },
    show(v) { layer.hidden = marks.hidden = !v; }, setNames(v) { names = v; next = 0; }, setBorders(v) { lines.visible = v; },
    update(w, hh, now) {
      const range = control.state.range; rim = .03 + .17 * clamp((range - 5e5) / 2.5e6); ink.value = .5 * clamp((Math.log(range) - Math.log(6e4)) / 1.2);
      if (now > next) { // which names fit: the important ones first, never two on top of each other
        next = now + 140; const taken = [], list = []; for (const n of pins) { const at = project(n.dir, 0, w, hh); if (at) taken.push([at[0] - 12, at[1] - 34, at[0] + 130, at[1] + 4]); }
        if (names) for (const n of all) { if (range < n.near || range > n.far) continue; const at = project(n.dir, 0, w, hh); if (!at) continue; const half = n.name.length * (n.nation ? 4.4 : 3.4) + 6, r = n.nation ? [at[0] - half, at[1] - 10, at[0] + half, at[1] + 10] : [at[0] - 6, at[1] - 10, at[0] + half * 2 + 6, at[1] + 10]; if (taken.some(t => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1])) continue; taken.push(r); list.push(n); if (list.length >= MOST) break; }
        const keep = new Set(list), spare = []; shown = shown.filter(s => { if (keep.has(s.n)) { keep.delete(s.n); return true; } spare.push(s); return false; });
        for (const s of spare) { s.e.classList.remove('on'); s.n = null; pool.push(s); } for (const n of keep) { const i = pool.findIndex(s => !s.e.isConnected || now - s.off > 250), s = i >= 0 ? pool.splice(i, 1)[0] : { e: h('div') }; if (!s.e.isConnected) layer.append(s.e); s.n = n; s.height = 0; s.e.textContent = n.name; s.e.className = n.nation ? 'nation' : 'town'; requestAnimationFrame(() => { if (s.n) s.e.classList.add('on'); }); shown.push(s); } for (const s of spare) s.off = now;
        for (const s of shown) s.height = control.groundAt(s.n.lat * DEG, s.n.lon * DEG);
      }
      for (const s of shown) { const at = project(s.n.dir, s.height, w, hh, 200); s.e.style.visibility = at ? 'visible' : 'hidden'; if (at) s.e.style.transform = `translate(${at[0].toFixed(1)}px,${at[1].toFixed(1)}px)`; }
      if (spot.dir) { const at = project(spot.dir, control.groundAt(spot.lat, spot.lon), w, hh); spot.b.hidden = !at; if (at) spot.b.style.transform = `translate(${at[0].toFixed(1)}px,${at[1].toFixed(1)}px)`; }
      const P = picks(), some = P && (P.size || P.hover);
      for (const n of pins) {
        const on = P?.has(n.r.id), lit = on || P?.hover === n.r.id; n.b.classList.toggle('chosen', !!on); n.b.classList.toggle('lit', !!lit); n.b.classList.toggle('dim', !!some && !lit); n.b.setAttribute('aria-pressed', String(!!on));
        const height = control.groundAt(n.r.lat * DEG, n.r.lon * DEG), at = project(n.dir, height, w, hh); n.b.hidden = !at; if (at) n.b.style.transform = `translate(${at[0].toFixed(1)}px,${at[1].toFixed(1)}px)`; n.b.classList.toggle('low', range < 4000);
        n.loop.visible = range < (lit ? 4e5 : 4e4); n.fill.visible = n.loop.visible && lit; n.fill.material.opacity = on ? .34 : .2; n.loop.material.color.set(lit ? 0xffffff : 0xf08a3c); n.loop.material.opacity = some && !lit ? .35 : 1; for (const o of n.rims) { o.visible = n.fill.visible && on; if (o.visible) { o.matrix.copy(n.loop.matrix).scale(p.setScalar(1 + o.k * range * 7e-4 / n.r.half)); o.matrixWorldNeedsUpdate = true; } } if (n.loop.visible && Math.abs(height - n.drawn) > .5) { n.drawn = height; frameAt(n.r.lat * DEG, n.r.lon * DEG, 0, n.loop.matrix); const a = n.loop.geometry.attributes.position, k = Math.cos(n.r.lat * DEG); n.corners.forEach(([x, y], i) => a.setXYZ(i, x, control.groundAt(n.r.lat * DEG + y / R, n.r.lon * DEG + x / R / k) + 2, -y)); a.needsUpdate = true; const f = n.fill.geometry.attributes.position; f.array.set(a.array); f.setXYZ(n.corners.length, 0, height + 2, 0); f.needsUpdate = true; n.fill.matrix.copy(n.loop.matrix); n.fill.matrixWorldNeedsUpdate = true; n.loop.matrixWorldNeedsUpdate = true; }
      }
    },
  };
}
