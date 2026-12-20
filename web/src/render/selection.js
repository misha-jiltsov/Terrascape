// Picks what is under the pointer by following the line of sight through the model, and marks the chosen thing in the 3D view.
import * as THREE from '../../three.module.js';
import { roofAt, roofParts, topOf, wallTop } from '../scene/styles.js';

export const ACCENT = 0xf08a3c;
const area = p => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2);
const middle = p => [p.reduce((s, a) => s + a[0], 0) / p.length, p.reduce((s, a) => s + a[1], 0) / p.length];
const inside = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };

// Everything that can be selected, as { type, index, name, centre: [x, y, z], size }
export function createCatalogue({ D, cars, sky, ground, SEA }) {
  const houses = D.houses.map((h, index) => {
    const c = middle(h.p), top = topOf(h), address = h.no ? `${h.no.replaceAll(';', ', ')} ${h.st}` : '';
    return { type: 'building', index, data: h, name: address || h.name || 'Building without an address', title: h.name && address ? h.name : '', street: h.st || '', number: parseInt(h.no) || 1e9, area: area(h.p), top, centre: [c[0], c[1], (h.g + top) / 2], size: Math.max(Math.sqrt(area(h.p)), top - h.g) };
  });
  const trees = D.trees.map((t, index) => { const e = t.m.elements; return { type: 'tree', index, data: t, name: t.en || (t.h < 4 ? 'Bush or small tree' : 'Tree'), radius: Math.hypot(e[0], e[2]), half: e[5], centre: [t.x, t.y, e[13]], size: Math.max(t.h, t.r * 2) }; });
  const parked = cars.map((c, index) => ({ type: 'car', index, data: c, name: 'Parked car', centre: [c.x, c.y, ground(c.x, c.y) + c.h / 2], size: 6 }));
  const towers = sky.map((b, index) => { const c = middle(b.p); return { type: 'tower', index, data: b, name: b.n || `Tower, ${Math.round(b.h)} m`, centre: [c[0], c[1], b.z + b.h / 2], size: b.h, shown: !!b.drawn }; });
  // One building can be drawn in many pieces, each with a roof of its own: lists and counts name it once, by its largest piece
  const whole = new Map(); for (const x of houses) { const k = x.data.of ?? x.data.id ?? x, o = whole.get(k); if (!o || x.area > o.area) whole.set(k, x); }
  return { houses, buildings: [...whole.values()], trees, cars: parked, towers, roofAt, SEA };
}

export function createSelection(stage, place, catalogue) {
  const { houseAt, HALF, ground } = place, reach = place.kind === 'land' ? 3 * HALF : 900, { layers } = stage, mark = new THREE.Group(), listeners = new Set(); mark.renderOrder = 5; stage.scene.add(mark);
  const fill = new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const edge = new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 1, depthWrite: false, fog: false, toneMapped: false });
  const hidden = new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: .22, depthTest: false, depthWrite: false, fog: false, toneMapped: false }); // the same edges where something stands in front
  let current = null, shown = 1;

  // direction d must have length 1. Returns the nearest visible thing on the line, or null.
  function pick(o, d) {
    const x = o.x, y = -o.z, z = o.y, dx = d.x, dy = -d.z, dz = d.y; let best = null, far = 1e9;
    const hit = (item, t) => { if (t > .3 && t < far) { far = t; best = item; } };
    for (let t = .3; t < reach; t += Math.max(.2, t * .003)) { // walk along the line until it meets a wall, a roof or the ground
      const X = x + dx * t, Y = y + dy * t, Z = z + dz * t; if (X < -HALF || Y < -HALF || X >= HALF || Y >= HALF) { if (Math.abs(x) < HALF && Math.abs(y) < HALF) break; continue; }
      const k = houseAt(X, Y); if (k >= 0 && layers.buildings.visible && Z <= catalogue.roofAt(place.D.houses[k], [X, Y])) { hit(catalogue.houses[k], t); break; }
      if (Z < ground(X, Y)) { far = Math.min(far, t); break; }
    }
    if (layers.trees.visible) for (const t of catalogue.trees) { // crowns are egg shapes
      const r = t.radius * .85, h = t.half * .9, ax = (x - t.centre[0]) / r, ay = (y - t.centre[1]) / r, az = (z - t.centre[2]) / h, bx = dx / r, by = dy / r, bz = dz / h, a = bx * bx + by * by + bz * bz, b = ax * bx + ay * by + az * bz, c = ax * ax + ay * ay + az * az - 1, q = b * b - a * c;
      if (q > 0) hit(t, (-b - Math.sqrt(q)) / a);
    }
    if (layers.cars.visible) for (const c of catalogue.cars) { // cars are boxes
      const v = c.data, cs = Math.cos(v.a), sn = Math.sin(v.a), px = x - c.centre[0], py = y - c.centre[1], O = [px * cs + py * sn, -px * sn + py * cs, z - c.centre[2]], V = [dx * cs + dy * sn, -dx * sn + dy * cs, dz], H = [v.l / 2, .95, v.h / 2]; let a = -1e9, b = 1e9;
      for (let i = 0; i < 3; i++) { const u = (-H[i] - O[i]) / V[i], w = (H[i] - O[i]) / V[i]; a = Math.max(a, Math.min(u, w)); b = Math.min(b, Math.max(u, w)); } if (a < b) hit(c, a);
    }
    if (far === 1e9 && layers.skyline.visible) for (const b of catalogue.towers) { // towers stand upright, so test their outline from above
      if (!b.shown) continue; const p = b.data.p; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const ex = p[i][0] - p[j][0], ey = p[i][1] - p[j][1], det = dx * ey - dy * ex; if (Math.abs(det) < 1e-9) continue; const t = ((p[j][0] - x) * ey - (p[j][1] - y) * ex) / det, u = ((p[j][0] - x) * dy - (p[j][1] - y) * dx) / det, Z = z + dz * t; if (t > 0 && u >= 0 && u <= 1 && Z < b.data.z + b.data.h && Z > b.data.z - 5) hit(b, t); }
    }
    return best;
  }
  // The building or tree at a point on the map
  function pickAt(x, y) {
    if (x < -HALF || y < -HALF || x >= HALF || y >= HALF) return null;
    const car = layers.cars.visible && catalogue.cars.find(c => { const px = x - c.data.x, py = y - c.data.y, cs = Math.cos(c.data.a), sn = Math.sin(c.data.a); return Math.abs(px * cs + py * sn) < c.data.l / 2 && Math.abs(py * cs - px * sn) < 1; }); if (car) return car;
    const k = houseAt(x, y); if (k >= 0 && layers.buildings.visible) return catalogue.houses[k];
    let best = null, d = 1; if (layers.trees.visible) for (const t of catalogue.trees) { const q = Math.hypot(t.centre[0] - x, t.centre[1] - y) / t.radius; if (q < d) { d = q; best = t; } } return best;
  }

  function shapeOf(item) {
    const P = [], L = [], tri = (a, b, c) => { for (const q of [a, b, c]) P.push(q[0], q[2], -q[1]); }, line = (a, b) => L.push(a[0], a[2], -a[1], b[0], b[2], -b[1]);
    if (item.type === 'building' || item.type === 'tower') {
      const h = item.data, house = item.type === 'building', pitched = house && h.roof.k !== 'flat', lo = house ? (h.low ? h.g + h.low : h.g - .3) : h.z, top = p => house ? roofAt(h, p) + (pitched ? .14 : .6) : h.z + h.h, c = item.centre;
      h.p.forEach((a, i) => {
        const b = h.p[(i + 1) % h.p.length], A = [...a, lo], B = [...b, lo];
        if (h.s === 'pyramidal') { const t = [c[0], c[1], h.z + h.h]; tri(A, B, t); line(A, B); line(A, t); return; }
        const T = house ? wallTop(h, a, b).map(([t, z]) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z + (pitched ? .14 : .6)]) : [[...a, top(a)], [...b, top(b)]]; line(A, B); line(A, T[0]); tri(A, B, T.at(-1)); for (let i = 1; i < T.length; i++) { tri(A, T[i], T[i - 1]); line(T[i - 1], T[i]); }
      });
      if (pitched) for (const q of roofParts(h)) q.forEach((a, i) => line([...a, top(a)], [...q[(i + 1) % q.length], top(q[(i + 1) % q.length])]));
      if (h.s !== 'pyramidal') for (const q of house ? roofParts(h) : [h.p]) if (q.length > 2) for (const t of THREE.ShapeUtils.triangulateShape(q.map(p => new THREE.Vector2(...p)), [])) tri(...t.map(i => [...q[i], top(q[i])]));
    } else if (item.type === 'car') {
      const v = item.data, cs = Math.cos(v.a), sn = Math.sin(v.a), z = ground(v.x, v.y), at = (i, j, k) => { const a = (i - .5) * (v.l + .3), b = (j - .5) * 2.2; return [v.x + a * cs - b * sn, v.y + a * sn + b * cs, z + k * (v.h + .2)]; }, face = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); line(a, b); line(b, c); line(c, d); line(d, a); };
      face(at(0, 0, 1), at(1, 0, 1), at(1, 1, 1), at(0, 1, 1)); for (const [a, b, c, d] of [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]]) face(at(a, b, 0), at(c, d, 0), at(c, d, 1), at(a, b, 1));
    } else {
      const [x, y, z] = item.centre, r = item.radius * 1.04, h = item.half * 1.04, g = ground(x, y) + .15, n = 48;
      for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832; line([x + Math.cos(a) * r, y + Math.sin(a) * r, g], [x + Math.cos(b) * r, y + Math.sin(b) * r, g]); for (const s of [0, 1]) { const q = a => s ? [x + Math.cos(a) * r, y, z + Math.sin(a) * h] : [x, y + Math.cos(a) * r, z + Math.sin(a) * h]; line(q(a), q(b)); } }
      line([x, y, g], [x, y, z - h]);
    }
    const f = new THREE.BufferGeometry(), l = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); l.setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); return [f, l];
  }

  const S = {
    get current() { return current; }, pick, pickAt, inside,
    onChange: f => listeners.add(f),
    // from: where on the screen the choice was made, for the transition
    select(item, from = null) {
      if (item === current) return; current = item; for (const o of [...mark.children]) { o.geometry.dispose(); mark.remove(o); }
      if (item) { const [f, l] = shapeOf(item), a = new THREE.Mesh(f, fill), b = new THREE.LineSegments(l, edge), c = new THREE.LineSegments(l, hidden); for (const o of [a, b, c]) { o.frustumCulled = false; o.renderOrder = 5; mark.add(o); } shown = matchMedia('(prefers-reduced-motion: reduce)').matches ? .999 : 0; }
      for (const fn of listeners) fn(item, from);
    },
    // Prepares the graphics chip for the marks, so the first choice does not stutter
    warm: cam => stage.gl.compileAsync(new THREE.Group().add(new THREE.Mesh(new THREE.BufferGeometry(), fill), new THREE.LineSegments(new THREE.BufferGeometry(), edge), new THREE.LineSegments(new THREE.BufferGeometry(), hidden)), cam, stage.scene),
    // A height from which the camera at x, y stands clear of the ground and of any roof
    clearOf(x, y) { const k = houseAt(x, y); return Math.max(ground(x, y), k >= 0 ? catalogue.houses[k].top : -1e9) + 2; },
    step(dt) { if (shown >= 1) return; shown = Math.min(1, shown + dt / .18); const e = 1 - (1 - shown) ** 3; fill.opacity = .55 - .42 * e; edge.opacity = e; hidden.opacity = (current?.type === 'tree' ? .75 : .22) * e; },
    // A viewpoint that shows the whole thing: from the street for buildings, otherwise from the side the viewer is on
    viewOf(item, camera) {
      const [x, y, z] = item.centre; let dir = [camera.pos.x - x, -camera.pos.z - y]; const l = Math.hypot(...dir) || 1; dir = dir.map(v => v / l); let low = .32;
      if (item.type === 'building') { const h = item.data; let best = 0; h.p.forEach((p, i) => { const q = h.p[(i + 1) % h.p.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (h.walls[i] === 2 && L > best) { best = L; dir = [(q[1] - p[1]) / L, -(q[0] - p[0]) / L]; } }); low = .3; }
      const dist = item.type === 'tower' ? Math.min(l, item.size * 4) : Math.max(8, item.size * (item.type === 'car' ? 1.3 : 2.1)), pitch = -Math.atan(low);
      if (item.type === 'tower') return { ...camera.here(), z: camera.pos.y, up: undefined, yaw: Math.atan2(y + camera.pos.z, x - camera.pos.x), pitch: Math.atan2(z - camera.pos.y, l), fov: Math.max(8, Math.min(50, item.size * 1.8 / l * 57.3)) };
      const clampXY = v => Math.max(4 - HALF, Math.min(HALF - 4, v)), px = clampXY(x + dir[0] * dist), py = clampXY(y + dir[1] * dist), d = Math.hypot(px - x, py - y), pz = Math.max(S.clearOf(px, py), z + d * low);
      return { x: px, y: py, z: pz, yaw: Math.atan2(y - py, x - px), pitch: Math.atan2(z - pz, d), fov: 45 };
    },
  };
  return S;
}
