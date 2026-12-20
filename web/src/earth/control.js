// Moving around the globe. The view is described by the spot on the ground in the middle of the picture, how far away the eye is,
// the compass direction at the top (heading) and how far the view leans over (tilt: 0 looks straight down).
import * as THREE from '../../three.module.js';
import { clamp } from '../core/util.js';
import { R, DEG, dirOf, wrap, hitBall } from './geo.js';
import { still } from '../ui/motion.js';

export const MIN = 350, MAX = 3.2e7, HOME = { lat: 25 * DEG, lon: -60 * DEG, range: 1.65e7, heading: 0, tilt: 0 };
const soft = t => t * t * (3 - 2 * t), CURVE = 1.42;
// From far away the view stays upright; close to the ground it may lean over almost to the horizon.
export const leanLimit = range => (8 + 74 * soft(1 - clamp(Math.log(range / 2e5) / Math.log(1.2e7 / 2e5)))) * DEG;

// The smoothest way between two views: climb, travel, descend (van Wijk and Nuij, 2003). width: how much ground the view spans.
function path(w0, w1, u1) {
  const r2 = CURVE * CURVE, r4 = r2 * r2, far = u1 * u1; if (far < 1e-6 * w0 * w1) { const S = Math.log(w1 / w0) / CURVE, k = S < 0 ? -1 : 1; return { length: Math.abs(S), at: s => [1, w0 * Math.exp(k * CURVE * s)] }; }
  const b0 = (w1 * w1 - w0 * w0 + r4 * far) / (2 * w0 * r2 * u1), b1 = (w1 * w1 - w0 * w0 - r4 * far) / (2 * w1 * r2 * u1), r0 = -Math.asinh(b0), end = -Math.asinh(b1), S = (end - r0) / CURVE, c = Math.cosh(r0);
  return { length: S, at: s => [w0 / (r2 * u1) * (c * Math.tanh(CURVE * s + r0) - Math.sinh(r0)), w0 * c / Math.cosh(CURVE * s + r0)] };
}

// rayAt(x, y): direction through a point of the window. active(): whether the globe is what the user is steering.
// tool(): what draws on the globe at the moment, or null. Its down(event) may take over a press.
export function createControl({ surface, globe, cam, rayAt, active, onPick, onDouble, tool = () => null }) {
  const S = { ...HOME, ground: 0 }, goal = { range: HOME.range }, v = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), spin = { lat: 0, lon: 0 };
  let anchor = null, hold = null, fly = null, fingers = new Map(), pinch = null; const keys = {};

  // Puts the camera where the state says
  function place() {
    const up = dirOf(S.lat, S.lon), east = new THREE.Vector3(-Math.sin(S.lon), 0, -Math.cos(S.lon)), north = new THREE.Vector3().crossVectors(up, east), to = north.multiplyScalar(Math.cos(S.heading)).addScaledVector(east, Math.sin(S.heading));
    const ahead = up.clone().multiplyScalar(-Math.cos(S.tilt)).addScaledVector(to, Math.sin(S.tilt)), top = to.multiplyScalar(Math.cos(S.tilt)).addScaledVector(up, Math.sin(S.tilt));
    cam.position.copy(up).multiplyScalar(R + S.ground).addScaledVector(ahead, -S.range); m.makeBasis(v.crossVectors(ahead, top), top, ahead.negate()); cam.quaternion.setFromRotationMatrix(m);
    const d = cam.position.clone().normalize(), h = globe.heightAt(Math.asin(clamp(d.y, -1, 1)), Math.atan2(-d.z, d.x)), floor = Math.max(0, h || 0) * globe.shared.lift.value + 25, low = R + floor - cam.position.length(); if (low > 0) cam.position.addScaledVector(d, low);
    const alt = Math.max(5, cam.position.length() - R), over = Math.max(5, cam.position.length() - R - floor + 25), lift = 9000 * globe.shared.lift.value; cam.near = clamp(over * .1, 2, 1e6); cam.far = Math.sqrt(2 * R * alt + alt * alt) + Math.sqrt(2 * R * lift + lift * lift) + 5000; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  const under = (x, y, radius) => { const ray = rayAt(x, y); return hitBall(cam.position, ray, radius) || cam.position.clone().addScaledVector(ray, -cam.position.dot(ray)).normalize(); };
  // Turns the globe until the held spot is below the given point of the window again
  function pin(h, x, y) { for (let i = 0; i < 2; i++) { place(); const at = under(x, y, h.radius), t = dirOf(S.lat, S.lon); q.setFromUnitVectors(at, h.dir); t.applyQuaternion(q); S.lat = clamp(Math.asin(clamp(t.y, -1, 1)), -85 * DEG, 85 * DEG); S.lon = Math.atan2(-t.z, t.x); } }
  const grab = (x, y) => { const ray = rayAt(x, y), d = globe.pickLand(cam.position, ray); if (!d) return null; const h = globe.heightAt(Math.asin(d.y), Math.atan2(-d.z, d.x)); return { dir: d, radius: R + Math.max(0, h || 0) * globe.shared.lift.value, x, y }; };
  // Ends any motion. Whoever waits for a flight hears that it ended early.
  const halt = () => { const f = fly; fly = null; spin.lat = spin.lon = 0; f?.done(false); }, lean = () => { S.tilt = clamp(S.tilt, 0, leanLimit(S.range)); };

  const C = {
    state: S, place, get flying() { return !!fly; }, stop: halt,
    get view() { return { lat: S.lat / DEG, lon: S.lon / DEG, range: S.range, heading: S.heading / DEG, tilt: S.tilt / DEG }; },
    set(to) { halt(); Object.assign(S, to); S.range = clamp(S.range, 20, MAX); goal.range = S.range; S.ground = C.groundAt(S.lat, S.lon); place(); },
    groundAt: (lat, lon) => Math.max(0, globe.heightAt(lat, lon) || 0) * globe.shared.lift.value,
    // Flies to a view in one smooth arc. Resolves true on arrival, false when the user took over.
    flyTo(to, { time } = {}) {
      halt(); anchor = null; const a = { ...S }, b = { heading: 0, tilt: 0, ...to }, A = dirOf(a.lat, a.lon), B = dirOf(b.lat, b.lon), angle = A.angleTo(B), p = path(a.range, b.range, angle * R), turn = wrap(b.heading - a.heading), fov = cam.fov, seconds = still.matches ? .01 : time ?? clamp(p.length / 1.9, .6, 7);
      globe.prefetch(b.lat, b.lon, 16); return new Promise(done => { fly = { t: 0, seconds, done, step(t) { const [u, w] = t === 1 ? [1, b.range] : p.at(soft(t) * p.length), f = clamp(u), d = angle < 1e-9 ? B.clone() : A.clone().multiplyScalar(Math.sin((1 - f) * angle)).addScaledVector(B, Math.sin(f * angle)).normalize(); S.lat = Math.asin(clamp(d.y, -1, 1)); S.lon = Math.atan2(-d.z, d.x); S.range = goal.range = w; const e = soft(t); S.heading = a.heading + turn * e; S.tilt = a.tilt + (b.tilt - a.tilt) * Math.pow(e, b.range < a.range ? 2 : .7); S.tilt = Math.min(S.tilt, Math.max(leanLimit(w), t * b.tilt)); if (b.fov) cam.fov = fov + (b.fov - fov) * e; } }; });
    },
    step(dt) {
      if (fly) { const f = fly; f.t = Math.min(1, f.t + Math.min(dt, .05) / f.seconds); f.step(f.t); if (f.t === 1) { fly = null; f.done(true); } }
      else {
        if (goal.range !== S.range) { const k = Math.exp(-14 * dt); S.range = goal.range * Math.pow(S.range / goal.range, k); if (Math.abs(S.range / goal.range - 1) < 1e-4) S.range = goal.range; lean(); if (anchor) pin(anchor, anchor.x, anchor.y); } else anchor = hold ? anchor : null;
        if (hold?.kind === 'pan' && hold.spot) { const a = S.lat, b = S.lon; pin(hold.spot, hold.x, hold.y); const k = Math.min(1, dt * 18); spin.lat += ((S.lat - a) / Math.max(dt, .001) - spin.lat) * k; spin.lon += (wrap(S.lon - b) / Math.max(dt, .001) - spin.lon) * k; }
        else if (!hold && (spin.lat || spin.lon)) { const k = Math.exp(-5 * dt); spin.lat *= k; spin.lon *= k; S.lat = clamp(S.lat + spin.lat * dt, -85 * DEG, 85 * DEG); S.lon = wrap(S.lon + spin.lon * dt); if (Math.hypot(spin.lat, spin.lon) * R < S.range * .002) spin.lat = spin.lon = 0; }
        const x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), y = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), z = (keys.KeyE || keys.Minus || keys.NumpadSubtract ? 1 : 0) - (keys.KeyQ || keys.Equal || keys.NumpadAdd ? 1 : 0);
        if (x || y) { const d = Math.min(S.range, 1.2e7) * .75 * dt * (keys.ShiftLeft ? 2.5 : 1) / R, c = Math.cos(S.heading), s = Math.sin(S.heading); S.lat = clamp(S.lat + (y * c - x * s) * d, -85 * DEG, 85 * DEG); S.lon = wrap(S.lon + (x * c + y * s) * d / Math.max(.2, Math.cos(S.lat))); } if (z) goal.range = clamp(goal.range * Math.exp(z * dt * 1.6), MIN, MAX);
      }
      S.ground += (C.groundAt(S.lat, S.lon) - S.ground) * (1 - Math.exp(-(fly ? 3 : 6) * dt)); place();
    },
    zoom(factor) { halt(); goal.range = clamp(goal.range * factor, MIN, MAX); anchor = null; }, north() { C.flyTo({ ...S, heading: 0, tilt: 0 }, { time: .5 }); },
  };

  // ---------- mouse, touch and keys. They are caught before the 3D place sees them, and only while the globe is shown.
  const own = (type, f, target = surface) => target.addEventListener(type, e => { if (!active()) return; f(e); }, { capture: true, passive: false });
  const mine = e => { e.preventDefault(); e.stopImmediatePropagation(); };
  own('pointerdown', e => {
    mine(e); if (e.button > 2) return; const turn = e.button === 2 || e.button === 1 || e.ctrlKey || e.shiftKey; halt(); if (!turn && !fingers.size && tool()?.down?.(e)) return; anchor = null; goal.range = S.range; surface.setPointerCapture(e.pointerId); surface.focus({ preventScroll: true }); fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pinch = { gap: Math.hypot(a[0] - b[0], a[1] - b[1]), range: S.range, turn: Math.atan2(b[1] - a[1], b[0] - a[0]), heading: S.heading }; hold = null; return; }
    place(); hold = { kind: turn ? 'turn' : 'pan', x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at: performance.now(), moved: false, spot: turn ? null : grab(e.clientX, e.clientY) };
  });
  own('pointermove', e => {
    if (!fingers.has(e.pointerId)) return; e.stopImmediatePropagation(); fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && fingers.size === 2) { const [a, b] = [...fingers.values()]; S.range = goal.range = clamp(pinch.range * pinch.gap / Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), MIN, MAX); S.heading = pinch.heading - wrap(Math.atan2(b[1] - a[1], b[0] - a[0]) - pinch.turn); lean(); return; }
    if (!hold) return; if (Math.hypot(e.clientX - hold.x0, e.clientY - hold.y0) > 4) hold.moved = true; if (hold.kind === 'turn') { S.heading = wrap(S.heading + (e.clientX - hold.x) * .005); S.tilt -= (e.clientY - hold.y) * .005; lean(); } hold.x = e.clientX; hold.y = e.clientY; hold.time = performance.now();
  });
  const end = e => { if (!fingers.delete(e.pointerId)) return; e.stopImmediatePropagation(); if (pinch) { if (!fingers.size) pinch = null; return; } const h = hold; hold = null; if (!h) return; if (performance.now() - (h.time || 0) > 80) spin.lat = spin.lon = 0; if (!h.moved) { spin.lat = spin.lon = 0; if (e.type === 'pointerup' && (h.kind === 'pan' || (!e.button && (e.ctrlKey || e.shiftKey || e.metaKey))) && performance.now() - h.at < 500) { place(); onPick?.(h.spot || grab(e.clientX, e.clientY), e); } } };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) own(t, end);
  own('dblclick', e => { mine(e); if (tool()) { tool().double?.(); return; } place(); const g = grab(e.clientX, e.clientY); if (g && onDouble?.(g)) return; if (g) C.flyTo({ lat: Math.asin(g.dir.y), lon: Math.atan2(-g.dir.z, g.dir.x), range: Math.max(MIN, S.range / 3), heading: S.heading, tilt: S.tilt }, { time: .8 }); });
  own('wheel', e => { mine(e); halt(); goal.range = clamp(goal.range * Math.exp(clamp(e.deltaY * (e.deltaMode === 1 ? 30 : 1), -300, 300) * .0016), MIN, MAX); if (!anchor || Math.hypot(anchor.x - e.clientX, anchor.y - e.clientY) > 2) { place(); anchor = grab(e.clientX, e.clientY); } });
  own('contextmenu', e => e.preventDefault());
  const typing = e => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'checkbox';
  own('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || typing(e) || document.querySelector('.check,dialog[open]') || (e.code.startsWith('Arrow') && e.target !== surface && e.target !== document.body)) return; if (/^(Key[WASDQE]|Arrow|Equal|Minus|Numpad(Add|Subtract)|Shift)/.test(e.code)) { keys[e.code] = 1; if (!/^Shift/.test(e.code)) { if (fly) halt(); e.stopImmediatePropagation(); } } else if (e.code === 'KeyN') { e.stopImmediatePropagation(); C.north(); } else if (e.code === 'KeyF') e.stopImmediatePropagation();
  }, window);
  addEventListener('keyup', e => { keys[e.code] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
  return C;
}
