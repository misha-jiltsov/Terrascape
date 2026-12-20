// The viewer's eye. Three ways to move: on foot (weight, walls, jumping), flying (as in building games), and free (an overview from above, through everything).
import * as THREE from '../../three.module.js';
import { clamp } from '../core/util.js';
import { BODY } from '../data/solids.js';

export const VIEWS = {}; // postcard, street, above and park of the place being shown
export const EYE = 1.62, HOW = { mouse: 1, invert: false, fov: 70, bob: true }; // HOW: what can be set for walking and flying
const LOW_EYE = 1.2, GRAVITY = 32, JUMP = Math.sqrt(2 * GRAVITY * 1.25), DOUBLE = 300; // jumps are 1.25 m high; two presses within 0.3 s count as a double one
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// surface: the element that receives dragging and the wheel. solids: what stands in the way, see data/solids.js
export function createCamera(surface, { ground, freeSpot, HALF, views }, solids) {
  Object.assign(VIEWS, views);
  const cam = new THREE.PerspectiveCamera(45, 1, .15, 12000), pos = new THREE.Vector3(), keys = {}, v = new THREE.Vector3(), lim = HALF - 3;
  // fly: a flight of the camera to a chosen view. mode: 'walk', 'fly' or 'free'
  const P = { cam, pos, yaw: 0, pitch: 0, mode: 'free', fly: null, how: { ...HOW }, bob: 0, onMode: () => {}, get walk() { return P.mode === 'walk'; }, set walk(on) { P.mode = on ? 'walk' : 'free'; still = true; }, get locked() { return document.pointerLockElement === surface; } };
  let still = true, up = 0, vx = 0, vy = 0, grounded = true, eye = EYE, soft = 0, fast = false, stride = 0; // still: a chosen view stays as it is until someone moves. soft: what is left of a step, so that stairs do not jolt
  const setMode = m => { if (P.mode === m) return; P.mode = m; P.onMode(m); };
  const halt = () => { still = true; vx = vy = up = soft = 0; eye = EYE; grounded = true; fast = false; P.bob = 0; };

  P.go = (n, slow) => {
    const v = typeof n === 'string' ? VIEWS[n] : n, to = new THREE.Vector3(v.x, v.z ?? ground(v.x, v.y) + v.up, -v.y); halt(); P.mode = v.z === undefined ? 'walk' : v.flying ? 'fly' : 'free'; P.onMode(P.mode);
    if (slow && !calm.matches) P.fly = { t: 0, time: clamp(pos.distanceTo(to) / 70, .5, HALF < 1500 ? 1.5 : 2.6), a: pos.clone(), b: to, y0: P.yaw, y1: P.yaw + Math.atan2(Math.sin(v.yaw - P.yaw), Math.cos(v.yaw - P.yaw)), p0: P.pitch, p1: v.pitch, f0: cam.fov, f1: v.fov }; else { P.fly = null; pos.copy(to); P.yaw = v.yaw; P.pitch = v.pitch; cam.fov = v.fov; }
  };
  P.ahead = () => new THREE.Vector3(Math.cos(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), -Math.sin(P.yaw) * Math.cos(P.pitch));
  P.walkHere = () => { const [x, y] = freeSpot(pos.x, -pos.z); P.go({ x, y, up: EYE, yaw: P.yaw, pitch: .02, fov: P.how.fov }, true); };
  P.flyHere = () => { P.fly = null; halt(); setMode('fly'); };
  // Where someone who comes down from the globe stands: where they last stood, or at a good spot of the place
  P.landing = last => last && last.z === undefined ? last : VIEWS.postcard.z === undefined ? 'postcard' : 'street';
  // the present view, in the form go() takes
  P.here = () => ({ x: +pos.x.toFixed(2), y: +(-pos.z).toFixed(2), ...(P.walk ? { up: +Math.max(.5, pos.y - soft - ground(pos.x, -pos.z)).toFixed(2) } : { z: +pos.y.toFixed(2), ...(P.mode === 'fly' ? { flying: true } : {}) }), yaw: +P.yaw.toFixed(4), pitch: +P.pitch.toFixed(4), fov: +cam.fov.toFixed(1) });

  // ---------- keys, mouse and wheel. Letters move the camera unless someone is typing; arrow keys only while the view itself has the focus
  const typing = e => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'checkbox', twice = { Space: 0, KeyW: 0 };
  P.active = () => true; // main.js: is the 3D place being shown?
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || typing(e) || document.querySelector('.check,dialog[open]') || (e.code.startsWith('Arrow') && e.target !== surface && e.target !== document.body)) return;
    if (e.code === 'Space') { if (/^(BUTTON|SUMMARY|A)$/.test(e.target.tagName) || e.target.type === 'checkbox' || document.querySelector('.menu:popover-open')) return; e.preventDefault(); }
    if (!e.repeat && P.active()) {
      const now = performance.now(), again = e.code in twice && now - twice[e.code] < DOUBLE; if (e.code in twice) twice[e.code] = again ? 0 : now;
      if (/^(Key[WASD]|Arrow\w+|Space)$/.test(e.code)) P.fly = null;
      if (e.code === 'KeyW' && again) fast = true;
      if (e.code === 'Space') { if (P.mode === 'free') P.flyHere(); else if (again) { start(); up = 0; grounded = false; setMode(P.mode === 'fly' ? 'walk' : 'fly'); } }
    } keys[e.code] = 1;
  });
  addEventListener('keyup', e => { keys[e.code] = 0; if (e.code === 'KeyW') fast = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; fast = false; });
  let drag = false, lx, ly; const turn = (a, b) => { P.yaw += a; P.pitch = clamp(P.pitch + b, -1.5, 1.5); };
  surface.onpointerdown = e => { if (P.locked || (e.button > 0 && e.button !== 2)) return; drag = true; lx = e.clientX; ly = e.clientY; surface.setPointerCapture(e.pointerId); surface.focus({ preventScroll: true }); };
  surface.onpointermove = e => {
    if (P.locked) { if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; P.fly = null; const k = .0022 * P.how.mouse; turn(-e.movementX * k, e.movementY * k * (P.how.invert ? 1 : -1)); return; } // some systems report one wild jump when the mouse is caught
    if (!drag) return; P.fly = null; turn((e.clientX - lx) * .0032, (e.clientY - ly) * .0028); lx = e.clientX; ly = e.clientY;
  }; surface.onpointerup = surface.onpointercancel = () => { drag = false; };
  // Hands the mouse to the view until Esc. Answers whether that worked: right after Esc browsers refuse for a second.
  P.catchMouse = async () => { drag = false; try { await surface.requestPointerLock(); } catch { return false; } return true; };
  P.freeMouse = () => { if (P.locked) document.exitPointerLock(); };
  surface.addEventListener('wheel', e => { e.preventDefault(); if (P.locked) return; P.fly = null; const a = P.ahead(); if (P.mode === 'free') { roam(a.multiplyScalar(-e.deltaY * .05 * pace())); return; } start(); if (P.walk) { a.y = 0; a.normalize(); } a.multiplyScalar(-e.deltaY * (P.walk ? .006 : .02 * pace())); travel(a.x, -a.z, P.walk ? 0 : a.y, 0); }, { passive: false });

  // ---------- moving
  const height = () => pos.y - ground(pos.x, -pos.z), pace = () => Math.max(1, height() / (P.mode === 'free' ? HALF < 1500 ? 1e9 : 50 : HALF < 1500 ? 40 : 15)); // high up, flying is faster
  const roam = d => { pos.x = clamp(pos.x + d.x, -lim, lim); pos.z = clamp(pos.z + d.z, -lim, lim); pos.y = Math.max(pos.y + d.y, ground(pos.x, -pos.z) + 2); };
  // The closest spot with room for a person. The map of free spots does not know bays and steps.
  const room = (x, y, feet) => { for (let d = 0; d < 40; d += .5) for (let a = 0; a < 6.28; a += d ? .5 : 7) { const q = solids.push(clamp(x + Math.cos(a) * d, -lim, lim), clamp(y + Math.sin(a) * d, -lim, lim), feet); if (q) return q; } return freeSpot(x, y); };
  // From a chosen view to a body that can fall and bump into things
  const start = () => { if (!still) return; still = false; const [x, y] = room(pos.x, -pos.z, pos.y - EYE); pos.x = x; pos.z = -y; grounded = false; };
  // Moves the body by dx, dy, dz in short steps, so that it cannot jump through a wall. dt: time for falling, 0 for none
  const travel = (dx, dy, dz, dt) => {
    const n = clamp(Math.ceil(Math.max(Math.hypot(dx, dy) / .2, dt / .034)), 1, 60), walking = P.walk; let x = pos.x, y = -pos.z, feet = pos.y - eye - soft; dx /= n; dy /= n; dz /= n; dt /= n;
    const tryTo = (a, b) => {
      a = clamp(a, -lim, lim); b = clamp(b, -lim, lim); const q = solids.push(a, b, feet); if (!q) return false; [a, b] = q; const rise = solids.floor(a, b, feet + BODY.step); if (rise > feet + 1e-4) { const w = solids.push(a, b, rise); if (!w || Math.hypot(w[0] - a, w[1] - b) > .05) return false; } // no room for the head up there, such as under a bay window
      if (walking) { const l = Math.hypot(a - x, b - y); if (l > 1e-6 && ground(a + (a - x) / l * .45, b + (b - y) / l * .45) - Math.max(feet, ground(x, y)) > .8) return false; // too steep to walk up: a cliff or a high wall of earth
        if (keys.KeyC && grounded && feet - solids.floor(a, b, feet + BODY.step) > BODY.step) return false; } // crouching, nobody falls off an edge
      x = a; y = b; return true;
    };
    for (let i = 0; i < n; i++) {
      if (dx || dy) tryTo(x + dx, y + dy) || tryTo(x + dx, y) || tryTo(x, y + dy);
      const floor = solids.floor(x, y, feet + BODY.step);
      if (!walking) { feet += dz; if (feet <= floor) { feet = floor; if (dz < 0 && dt) { setMode('walk'); grounded = true; up = 0; break; } } continue; }
      if (grounded && up <= 0 && feet - floor < BODY.step) { if (Math.abs(floor - feet) > .06) soft = clamp(soft + feet - floor, -.8, .8); feet = floor; up = 0; continue; }
      grounded = false; feet += up * dt - GRAVITY * dt * dt / 2; up = Math.max(-78, up - GRAVITY * dt); if (feet <= floor) { feet = floor; up = 0; grounded = true; }
    }
    if (!solids.push(x, y, feet)) { const q = room(x, y, feet); if (Math.hypot(q[0] - x, q[1] - y) < 2) [x, y] = q; } // stepped down into a corner that is too tight: out to the nearest spot with room
    pos.x = x; pos.z = -y; pos.y = feet + eye + soft;
  };
  const body = dt => {
    const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), rise = (keys.Space || keys.KeyE ? 1 : 0) - (keys.ShiftLeft || keys.ShiftRight || keys.KeyQ ? 1 : 0);
    if (still) { if (f || s || keys.Space || (P.mode === 'fly' && rise)) start(); else return; }
    const flying = P.mode === 'fly', low = !flying && keys.KeyC, run = fast || (!flying && (keys.ShiftLeft || keys.ShiftRight)), l = Math.hypot(f, s) || 1, c = Math.cos(P.yaw), n = Math.sin(P.yaw), speed = flying ? 11 * pace() * (run ? 2 : 1) : low ? 1.6 : run ? 7 : 4.3;
    const k = 1 - Math.exp(-dt * (flying ? 5 : grounded ? 13 : 3)); vx += ((c * f + n * s) / l * speed - vx) * k; vy += ((n * f - c * s) / l * speed - vy) * k; if (Math.hypot(vx, vy) < .01) vx = vy = 0;
    if (flying) { up += (rise * 8 * pace() - up) * (1 - Math.exp(-dt * 9)); if (Math.abs(up) < .01) up = 0; } else if (keys.Space && grounded) { up = JUMP; grounded = false; }
    const tall = low ? LOW_EYE : EYE, e = eye + (tall - eye) * (1 - Math.exp(-dt * 14)); pos.y += e - eye; eye = e; const s0 = soft; soft *= Math.exp(-dt * 12); if (Math.abs(soft) < .002) soft = 0; pos.y += soft - s0;
    const ox = pos.x, oz = pos.z; travel(vx * dt, vy * dt, flying ? up * dt : 0, dt); const gone = Math.hypot(pos.x - ox, pos.z - oz); if (dt > 0 && gone < Math.hypot(vx, vy) * dt * .5) { vx = (pos.x - ox) / dt; vy = (oz - pos.z) / dt; } // a wall takes the speed away
    stride += gone; const swing = P.walk && grounded && P.how.bob && !calm.matches ? Math.min(1, gone / dt / 4.3) * .035 : 0; P.bob += (Math.sin(stride * 2.9) * swing - P.bob) * Math.min(1, dt * 14); if (Math.abs(P.bob) < 1e-4) P.bob = 0;
    const w = P.how.fov - cam.fov; cam.fov = Math.abs(w) < .05 ? P.how.fov : cam.fov + w * (1 - Math.exp(-dt * 5));
  };
  P.step = dt => {
    if (P.fly) { const F = P.fly; F.t = Math.min(1, F.t + dt / F.time); const e = F.t * F.t * (3 - 2 * F.t); pos.lerpVectors(F.a, F.b, e); pos.y = Math.max(pos.y, ground(pos.x, -pos.z) + 1.6) + Math.sin(e * Math.PI) * Math.min(30, F.a.distanceTo(F.b) * .15); P.yaw = F.y0 + (F.y1 - F.y0) * e; P.pitch = F.p0 + (F.p1 - F.p0) * e; cam.fov = F.f0 + (F.f1 - F.f0) * e; if (F.t === 1) P.fly = null; return; }
    if (P.mode !== 'free') return body(dt);
    const a = P.ahead(), r = new THREE.Vector3(-a.z, 0, a.x).normalize(); v.set(0, 0, 0); if (keys.KeyW || keys.ArrowUp) v.add(a); if (keys.KeyS || keys.ArrowDown) v.sub(a); if (keys.KeyD || keys.ArrowRight) v.add(r); if (keys.KeyA || keys.ArrowLeft) v.sub(r); if (keys.KeyE) v.y += 1; if (keys.KeyQ) v.y -= 1;
    if (v.lengthSq()) v.normalize().multiplyScalar(dt * 38 * pace() * (keys.ShiftLeft ? 2.6 : 1)); roam(v);
  };
  return P;
}
