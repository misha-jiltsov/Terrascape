// Draws the main view into one rectangle of the canvas: the original scan left of the divider, the rebuilt place right of it.
import * as THREE from '../../three.module.js';
import { clamp } from '../core/util.js';
import { U } from './materials.js';
import { createHyper } from './hyper.js';
import { lampShadows } from '../scene/lampShadow.js';

// movable: things that follow the viewer. stream: finished pieces waiting for the graphics chip. horizon: what mountains hide, for wide land only
export function createViewer({ stage, camera, sky, place, movable, lands, stream, horizon = null }) {
  const { gl, scene, raw, best } = stage, { pos, cam } = camera, { sun, dome } = sky, { ground, HALF } = place;
  const hyper = createHyper(gl, scene, sky), byLamp = lampShadows(gl, stage), sorted = movable.map(() => new THREE.Vector3(1e9, 0, 0)), wide = place.kind === 'land', step = wide ? 12 : 6; // wide: a place of many kilometres. sorted: where the viewer was when each thing was last arranged
  let redraw = true, near = 1, turn = 0, shaded = 0, stale = false, was = false; // was: whether the last frame was drawn Hyper-real. stale: the shadows are a little behind, which nobody sees in flight. They are drawn again a few times a second, not in every frame. redraw: the shadows are out of date. near: how far full detail reaches, set by the quality preset
  const look = ({ w, h }) => { cam.aspect = w / h; cam.position.copy(pos); cam.position.y += camera.bob; cam.lookAt(cam.position.clone().add(camera.ahead())); if (wide || lands.length) { const up = pos.y - ground(pos.x, -pos.z); cam.near = clamp(up * .025, .15, 12); cam.far = Math.max(14000, 3.2 * Math.max(HALF, ...lands.map(l => l.reach)) + pos.y); } cam.updateProjectionMatrix(); cam.updateMatrixWorld(); U.cam.value.copy(pos); dome.position.copy(pos); };
  // Chooses what stands around the viewer. One thing is arranged per frame, so that the work of a fast flight is spread out. Answers whether something changed.
  const arrange = h => {
    const now = performance.now(), above = Math.max(0, pos.y - ground(pos.x, -pos.z)), moved = step + above * .05, hides = horizon && V.occlusion ? (horizon.from(pos), horizon.hidden) : null; let did = stream.step(now);
    for (let k = 0; k < movable.length; k++) { const i = (turn + k) % movable.length; if (sorted[i].distanceTo(pos) < moved) continue; turn = i + 1; sorted[i].copy(pos); if (horizon) movable[i].horizon = hides; movable[i].update(pos, near); if (!wide) stale = true; did = true; break; }
    const pixels = h * gl.getPixelRatio(); for (const l of lands) l.update(cam, pixels, { hidden: hides }); return did;
  };
  const V = {
    get hyper() { return hyper; }, get byLamp() { return byLamp; }, get fine() { return was; }, // fine: whether the last frame was drawn Hyper-real
    split: .5,
    refresh() { redraw = true; },
    resort() { for (const s of sorted) s.set(1e9, 0, 0); redraw = true; },
    set near(v) { near = v; V.resort(); }, get near() { return near; },
    occlusion: true, // off while a second view looks from somewhere else
    // Waits a moment for what stands around the viewer, for the first picture
    async settle(time = 4000) { cam.position.copy(pos); const t = performance.now(); movable.forEach((m, i) => { sorted[i].copy(pos); m.update(pos, near); }); while (performance.now() - t < time) { stream.step(0, 25); const waiting = movable.some(m => m.nearby?.()); if (!waiting) break; await new Promise(r => setTimeout(r, 10)); } movable.forEach(m => m.update(pos, near)); redraw = true; },
    // Draws everything once, also what is behind the viewer, into a corner that is cleared again. Whatever is seen for the first time has to be sent to the graphics card, and in flight that would be felt
    async warm() {
      const hidden = []; best.traverse(o => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; hidden.push(o); } }); gl.setViewport(0, 0, 8, 8); gl.setScissor(0, 0, 8, 8); raw.visible = false; best.visible = true; gl.shadowMap.needsUpdate = true;
      try { await gl.compileAsync(scene, cam); gl.render(scene, cam); } finally { for (const o of hidden) o.frustumCulled = true; redraw = true; }
    },
    aim({ w, h }) { cam.aspect = w / h; cam.position.copy(pos); cam.lookAt(pos.clone().add(camera.ahead())); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); U.cam.value.copy(pos); },
    // Gets a view ready that will be shown soon, a little per frame. Answers true once it has been drawn, unseen.
    prepare(rect, height0) { look(rect); if (arrange(rect.h) || stream.queue > 0) return false; V.draw(rect, height0); return true; },
    // rect: left, top, width and height in CSS pixels; height0 is the height of the whole canvas
    draw({ x, y, w, h }, height0) {
      if (w < 2 || h < 2) return;
      look({ w, h }); byLamp.update(pos, sun.castShadow, arrange(h));
      // the shadow map covers the ground in front of the viewer, moved in whole steps so shadow edges do not crawl
      const high = Math.max(0, pos.y - ground(pos.x, -pos.z)), finest = U.hyper.value && sun.castShadow && !U.prv.value && !U.seg.value && V.split <= 0, near0 = finest ? 14 : U.realShadows.value ? 36 : 55 /* the realistic look: less ground, sharper */, R = clamp(near0 + high * 1.6, near0, wide ? 620 : 260), f = camera.ahead(); f.y = 0; f.normalize();
      const middle = R => { const c = pos.clone().addScaledVector(f, R * .8), q = R / (wide ? 12 : 18); c.y = ground(clamp(c.x, -HALF, HALF), clamp(-c.z, -HALF, HALF)); c.x = Math.round(c.x / q) * q; c.y = Math.round(c.y); c.z = Math.round(c.z / q) * q; return c; }, c = middle(R);
      if (finest !== was) { was = finest; redraw = true; hyper.shadows(finest); }
      const o = sun.shadow.camera; if (Math.abs(o.right - R) > (U.realShadows.value ? 4 : 8)) { redraw = true; o.left = o.bottom = -R; o.right = o.top = R; o.near = 1; o.far = 400 + R * 2.2; o.updateProjectionMatrix(); }
      const now = performance.now(), away = sun.target.position.distanceTo(c); if (away > 0) stale = true;
      if (stale && (away > R * .3 || now - shaded > 220)) redraw = true; if (redraw) { sun.target.position.copy(c); sun.position.copy(c).addScaledVector(sky.sunDir, 400); shaded = now; stale = false;
        if (finest) { hyper.light(); for (const l of hyper.wider) { const r = Math.min(R * l.k, wide ? 1500 : 700), o = l.shadow.camera; o.left = o.bottom = -r; o.right = o.top = r; o.near = 1; o.far = 800 + r * 2.4; o.updateProjectionMatrix(); l.target.position.copy(middle(r)); l.position.copy(l.target.position).addScaledVector(sky.sunDir, 400 + r); l.updateMatrixWorld(); l.target.updateMatrixWorld(); } } } // the light moves only together with the shadows, or they would slide
      const X = Math.round(V.split * w), bottom = height0 - y - h; gl.setViewport(x, bottom, w, h);
      if (X > 0) { raw.visible = true; best.visible = false; gl.setScissor(x, bottom, X, h); gl.render(scene, cam); }
      if (X < w) { raw.visible = false; best.visible = true; if (redraw) { gl.shadowMap.needsUpdate = true; redraw = false; } if (finest) hyper.draw(cam, { x, bottom, w, h }); else { gl.setScissor(x + X, bottom, w - X, h); gl.render(scene, cam); } }
    },
  };
  return V;
}
