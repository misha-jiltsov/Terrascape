// The Earth view as a whole: what is shown (the globe, the 3D place, or one fading into the other), its settings, and the flights between them.
import * as THREE from '../../three.module.js';
import { clamp } from '../core/util.js';
import { log } from '../core/log.js';
import { h } from '../ui/dom.js';
import { R, DEG, frameAt, distance } from './geo.js';
import { createTiles } from './tiles.js';
import { createGlobe, surfaceOf } from './globe.js';
import { createControl, HOME } from './control.js';
import { createLabels } from './labels.js';
import { ALAMO } from '../data/place.js';
import { createCoverage } from '../coverage/index.js';

const FOV = 42;
// How fine the globe is per quality preset. sharp: how much a map pixel may be stretched before a finer tile is fetched.
const DETAIL = { low: { sharp: 1.6, slots: 260, pictures: 260 }, medium: { sharp: 1.2, slots: 360, pictures: 400 }, high: { sharp: .95, slots: 480, pictures: 560 }, ultra: { sharp: .75, slots: 700, pictures: 900 }, max: { sharp: .55, slots: 1100, pictures: 1400 } };
export const loadEarth = async () => { const get = async f => { const r = await fetch(`earth/${f}`, { cache: 'no-cache' }); if (!r.ok) throw new Error(`earth/${f} could not be loaded (${r.status})`); return r.json(); }; const [sources, names] = await Promise.all([get('sources.json'), get('places.json')]); return { sources, names }; };

// camera, viewer, place: those of the 3D place. box: the page element over the view. rect(): the rectangle of the window being drawn.
// places: the places the user built. open(region): shows another place, which starts the page again.
export function createEarth({ stage, canvas, camera, viewer, place, places, open, store, box, rect, data }) {
  const ENTRY = place.entry; // the view in which globe and 3D place are swapped: the whole rebuilt square from the south, high enough that a flat photo and real houses look alike
  const { gl } = stage, { sources, names } = data, all = { ...sources.imagery, ...sources.elevation }, opts = store.data.earth, listeners = new Set(), tell = () => { store.touch(); for (const f of listeners) f(); };
  if (!sources.imagery[opts.layer]) opts.layer = 'auto';
  // "Best available" is the satellite picture from afar and, where a country or city publishes better ones, its aerial photos close up. The whole view changes
  // at once, because the two differ in colour and a mixture would look like patchwork.
  const photos = Object.entries(sources.imagery).filter(([, s]) => s.boxes), nothing = new Set(); // nothing: squares of about 5 km where a source turned out to have no photo, as beyond a border
  const choose = (lat, lon, range) => {
    if (opts.layer !== 'auto') return opts.layer; const a = lat / DEG, o = lon / DEG;
    for (const [k, s] of photos) {
      if (range > (E.layer === k ? 2.2e4 : 1.7e4) || !s.boxes.some(([w, b, e, n]) => o > w && o < e && a > b && a < n)) continue; const at = z => [Math.floor((o + 180) / 360 * 2 ** z), Math.floor((1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2 * 2 ** z)], key = `${k}/${at(13)}`; if (nothing.has(key)) continue;
      if (E.layer === k) { let gone = false; for (let z = s.max; z >= 12; z--) { const t = tiles.peek(k, z, ...at(z)); if (t?.state === 'ready') { gone = false; break; } if (t?.state === 'missing') gone = true; } if (gone) { nothing.add(key); continue; } } return k;
    } return 'satellite';
  };
  const regions = [ALAMO, ...places], region = regions.find(r => r.id === place.id);
  const date = s => new Date(Date.now() - s.daysAgo * 864e5).toISOString().slice(0, 10), tiles = createTiles({ sources: all, gl, date }), globe = createGlobe({ tiles, sources: all }), cam = new THREE.PerspectiveCamera(FOV, 1, 10, 1e8);
  const coverage = createCoverage({ gl, opts, changed: () => tell() }); globe.overlay = coverage;
  const rayAt = (x, y) => { const r = rect(), t = Math.tan(cam.fov * DEG / 2); return new THREE.Vector3(((x - r.x) / r.w * 2 - 1) * t * r.w / r.h, (1 - (y - r.y) / r.h * 2) * t, -1).normalize().applyQuaternion(cam.quaternion); };
  // mode: 'place', 'earth', 'climb' (place, rising before it is swapped) or 'fade'. blend: the fade that is running
  let mode = 'place', blend = null, lift = 1, pointer = null, busy = false, slowTo = null; const turns = { place: 0 };
  // The place whose ground holds a spot (in radians). Where several overlap, the smallest one, which could not be reached otherwise.
  const placeAt = (lat, lon) => control.state.range > 4e4 ? null : regions.filter(r => Math.abs(lat - r.lat * DEG) * R < r.half && Math.abs(lon - r.lon * DEG) * R * Math.cos(lat) < r.half).sort((a, b) => a.half - b.half)[0] || null;
  const control = createControl({ surface: canvas, globe, cam, rayAt, active: () => mode === 'earth', tool: () => E.tool, onDouble: spot => { const r = placeAt(Math.asin(spot.dir.y), Math.atan2(-spot.dir.z, spot.dir.x)); if (r) E.visit(r); return !!r; }, onPick: (spot, e) => { if (!spot) { E.picks?.clear(); return; } const lat = Math.asin(spot.dir.y), lon = Math.atan2(-spot.dir.z, spot.dir.x); if (E.tool) return E.tool.click(lat / DEG, lon / DEG); const r = placeAt(lat, lon); if (r) return E.picks.pick(r, { more: e.ctrlKey || e.shiftKey || e.metaKey }); if (e.ctrlKey || e.shiftKey || e.metaKey) return; E.picks?.clear(); if (coverage.active) E.onSpot?.(lat / DEG, lon / DEG); } });
  const labels = createLabels({ box, globe, cam, control, data: names, regions, onRegion: (r, e) => E.picks.pick(r, { more: e.ctrlKey || e.shiftKey || e.metaKey }), onDouble: r => E.visit(r), picks: () => E.picks, onMenu: (r, x, y) => E.onMenu?.(r, x, y) });

  // ---------- the same view in both worlds
  const frame = frameAt(region.lat * DEG, region.lon * DEG, region.sea), turnOf = new THREE.Quaternion().setFromRotationMatrix(frame);
  const follow = () => { cam.position.copy(camera.pos).applyMatrix4(frame); camera.cam.lookAt(camera.pos.clone().add(camera.ahead())); cam.quaternion.copy(turnOf).multiply(camera.cam.quaternion); cam.fov = camera.cam.fov; cam.near = 5; cam.far = 1.5e5; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
  // A view of a 3D place, described the way the globe describes views
  const stateOf = (v, region = place.about) => {
    const ground = region.id === place.id ? place.ground : (x, y) => { const h = globe.heightAt(region.lat * DEG + y / R, region.lon * DEG + x / R / Math.cos(region.lat * DEG)); return h === null ? 0 : h - region.sea; };
    const z = v.z ?? ground(v.x, v.y) + v.up, pitch = Math.min(-.06, v.pitch), k = Math.cos(region.lat * DEG); let range = 200, x = v.x, y = v.y;
    for (let i = 0; i < 6; i++) { x = v.x + Math.cos(v.yaw) * Math.cos(pitch) * range; y = v.y + Math.sin(v.yaw) * Math.cos(pitch) * range; range = Math.max(20, (z - ground(x, y)) / Math.sin(-pitch)); }
    return { lat: region.lat * DEG + y / R, lon: region.lon * DEG + x / R / k, range, heading: Math.PI / 2 - v.yaw, tilt: Math.PI / 2 + pitch };
  };

  // ---------- drawing the globe over the fading place
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), paper = new THREE.Scene(), glass = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { map: { value: null }, seen: { value: 1 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;uniform sampler2D map;uniform float seen;void main(){gl_FragColor=vec4(texture2D(map,v).rgb,1.);\n#include <colorspace_fragment>\ngl_FragColor.a=seen;}' });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), glass); sheet.frustumCulled = false; paper.add(sheet); let target = null, kept = '', age = 0;
  const paint = ({ x, y, w, h }, height0, seen) => {
    const bottom = height0 - y - h;
    if (seen < 1) {
      const k = gl.getPixelRatio(), W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k)); target ||= new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }); if (target.width !== W || target.height !== H) { target.setSize(W, H); kept = ''; }
      // both worlds are drawn during a fade. While the view stands still, the last picture of the globe is good for a few more frames.
      const view = [...cam.matrixWorld.elements, cam.fov].join(); if (view !== kept || ++age > 5) { kept = view; age = 0; gl.setScissorTest(false); gl.setRenderTarget(target); gl.render(globe.scene, cam); gl.setRenderTarget(null); gl.setScissorTest(true); } glass.uniforms.map.value = target.texture; glass.uniforms.seen.value = seen;
    }
    gl.setViewport(x, bottom, w, h); gl.setScissor(x, bottom, w, h); if (seen < 1) { const auto = gl.autoClear; gl.autoClear = false; gl.render(paper, flat); gl.autoClear = auto; } else gl.render(globe.scene, cam);
  };
  const credit = h('div', { class: 'mapcredit' }); box.append(credit); let credited = '';
  const giveCredit = () => { const key = E.layer + globe.usesFallback + opts.terrain; if (key === credited) return; credited = key; credit.replaceChildren(...E.credits().flatMap((c, i) => [i ? ' | ' : '', ...c.map(([t, u]) => u ? h('a', { href: u, target: '_blank', rel: 'noopener' }, t) : t)])); };
  const show = m => { mode = m; const globeOn = m === 'earth'; box.hidden = !E.showsGlobe; labels.show(globeOn); document.body.classList.toggle('earth', globeOn || (m === 'fade' && blend.to === 'earth')); canvas.setAttribute('aria-label', globeOn ? 'Globe. Drag to move, wheel to zoom.' : '3D view of the place'); tell(); };
  const fade = (to, time, track) => new Promise(done => { kept = ''; blend = { to, time, track, t: 0, done }; show('fade'); });

  const E = {
    control, tiles, globe, labels, coverage, regions, sources, cam, opts, rayAt, onChange: f => { listeners.add(f); f(); },
    layer: 'satellite', get mode() { return mode; }, get showsPlace() { return mode !== 'earth'; }, get showsGlobe() { return mode === 'earth' || mode === 'fade'; }, get busy() { return busy; },
    set(k, v) { opts[k] = v; apply(k); tell(); },
    picks: null, // which places are chosen; see picks.js
    tool: null, // what draws a region on the globe, while it is in use: { click(lat, lon), down(event), double() }
    addRegion(r) { const i = regions.findIndex(q => q.id === r.id); if (i >= 0) regions.splice(i, 1, r); else regions.push(r); labels.sync(); tell(); },
    removeRegion(id) { const i = regions.findIndex(r => r.id === id); if (i > 0) { regions.splice(i, 1); labels.sync(); tell(); } },
    spotAt(x, y) { const d = globe.pickLand(cam.position, rayAt(x, y)); return d && [Math.atan2(-d.z, d.x) / DEG, Math.asin(clamp(d.y, -1, 1)) / DEG]; }, // [longitude, latitude] under a point of the window
    arrive() { camera.go(ENTRY); viewer.resort(); camera.go(camera.landing(), true); },
    detail: name => globe.detail(DETAIL[name]),
    // While the globe is shown and nothing moves: gets the first picture of the flight down ready, unseen, so that the flight does not stop for it. Answers true when it is done.
    rehearse(height0) {
      const r = rect(), { pos, yaw, pitch, mode: way, fly } = camera, at = pos.clone(), fov = camera.cam.fov; if (r.w < 2 || r.h < 2) return true;
      camera.pos.set(ENTRY.x, ENTRY.z ?? place.ground(ENTRY.x, ENTRY.y) + ENTRY.up, -ENTRY.y); Object.assign(camera, { yaw: ENTRY.yaw, pitch: ENTRY.pitch, walk: false, fly: null }); camera.cam.fov = ENTRY.fov;
      const ready = viewer.prepare(r, height0); if (ready) paint(r, height0, .5); camera.pos.copy(at); Object.assign(camera, { yaw, pitch, mode: way, fly }); camera.cam.fov = fov; return ready;
    },
    // ---------- flights
    // Down into a place that exists in 3D: fly to its edge, fade to the real model at exactly the same view, then on to where the user last was
    async visit(r = region) {
      if (busy || mode !== 'earth' || E.tool) return;
      if (r.id !== place.id) { busy = true; lift = 1; tell(); try { if (await control.flyTo({ ...stateOf(r.entry, r), fov: r.entry.fov })) await open(r); } finally { busy = false; apply('terrain'); tell(); } return; } busy = true; const back = store.get('camera'); lift = 1; tell();
      try { if (!await control.flyTo({ ...stateOf(ENTRY), fov: ENTRY.fov })) return; camera.go(ENTRY); slowTo = camera.landing(back); await fade('place', .9, true); show('place'); E.onSwap?.('place'); log(`Flew down to ${r.name}`, 'info', 'Earth'); } finally { busy = false; apply('terrain'); tell(); }
    },
    // Back out: rise to the same edge, fade to the globe, then climb to the last view of the Earth
    async leave() {
      if (busy || mode !== 'place') return; busy = true; tell();
      try {
        store.set('camera', camera.here()); globe.shared.lift.value = lift = 1; globe.prefetch(region.lat * DEG, region.lon * DEG, 16); camera.go(ENTRY, true); show('climb'); await new Promise(done => { turns.climbed = done; });
        camera.go(ENTRY); await fade('earth', .9, true); control.set(stateOf(ENTRY)); show('earth'); E.onSwap?.('earth'); const v = opts.view, out = v && v.range > 2e4 ? { lat: v.lat * DEG, lon: v.lon * DEG, range: v.range, heading: v.heading * DEG, tilt: v.tilt * DEG } : { lat: region.lat * DEG, lon: region.lon * DEG, range: 1.35e7 }; apply('terrain'); control.flyTo({ ...out, fov: FOV });
      } finally { busy = false; tell(); }
    },
    // Changing the workspace only cross-fades; nobody should have to wait for a flight
    async swap(to) { if (busy || mode === to) return; busy = true; try { if (to === 'earth') { cam.fov = FOV; apply('terrain'); globe.shared.lift.value = lift; const v = opts.view; control.set(v ? { lat: v.lat * DEG, lon: v.lon * DEG, range: v.range, heading: v.heading * DEG, tilt: v.tilt * DEG } : HOME); } else { control.stop(); viewer.resort(); } await fade(to, .35, false); show(to); } finally { busy = false; tell(); } },
    start(to) { if (to === 'earth') { const v = opts.view; globe.shared.lift.value = lift; control.set(v ? { lat: v.lat * DEG, lon: v.lon * DEG, range: v.range, heading: v.heading * DEG, tilt: v.tilt * DEG } : HOME); } show(to); },
    go(lat, lon, range, name) { control.flyTo({ lat: lat * DEG, lon: lon * DEG, range, heading: 0, tilt: range < 1.5e5 ? .6 : 0, fov: FOV }); if (name) log(`Flying to ${name}`, 'info', 'Earth'); },

    // Called once per frame. Returns whether the camera of the 3D place should move as well.
    step(dt) {
      const r = rect(), u = globe.shared.lift; u.value += (lift - u.value) * (1 - Math.exp(-8 * dt)); if (Math.abs(u.value - lift) < .002) u.value = lift; if (mode === 'place') return; cam.aspect = r.w / Math.max(1, r.h);
      if (mode === 'earth') control.step(dt); else if (mode === 'climb' || blend?.track) follow(); else if (mode === 'fade') control.place();
      const wish = mode === 'earth' ? choose(control.state.lat, control.state.lon, control.state.range) : choose(region.lat * DEG, region.lon * DEG, 0); if (wish !== E.layer) { E.layer = wish; globe.setLayer(wish); tell(); }
      globe.update(cam, r.h * gl.getPixelRatio(), dt); if (mode === 'earth') { labels.update(r.w, r.h, performance.now()); E.picks?.update(); } giveCredit();
      if (mode === 'climb' && !camera.fly) { const f = turns.climbed; turns.climbed = null; f?.(); }
      if (mode === 'fade') { blend.t = Math.min(1, blend.t + Math.min(dt, .04) / blend.time); if (slowTo && blend.t > .7) { camera.go(slowTo, true); slowTo = null; } if (blend.t === 1) { const b = blend; blend = null; if (b.to === 'place') { target?.dispose(); target = null; kept = ''; } b.done(); } }
    },
    draw(height0) { const r = rect(); if (r.w < 2 || r.h < 2) return; if (mode !== 'earth') viewer.draw(r, height0); if (mode === 'earth') paint(r, height0, 1); else if (blend) { const e = blend.t * blend.t * (3 - 2 * blend.t); paint(r, height0, Math.min(.999, blend.to === 'earth' ? e : 1 - e)); } },

    // ---------- what the status line and the panels show
    readout() {
      const r = rect(), [x, y] = pointer && pointer[0] >= r.x && pointer[0] < r.x + r.w && pointer[1] >= r.y && pointer[1] < r.y + r.h ? pointer : [r.x + r.w / 2, r.y + r.h / 2], d = globe.pickLand(cam.position, rayAt(x, y)); if (!d) return { text: 'Sky' };
      const lat = Math.asin(clamp(d.y, -1, 1)), lon = Math.atan2(-d.z, d.x), v = globe.heightAt(lat, lon), land = v === null ? null : surfaceOf(v, lat, lon); return { lat: lat / DEG, lon: lon / DEG, height: v, sea: v !== null && v < 0 && land === 0, eye: cam.position.length() - R - Math.max(0, globe.heightAt(Math.asin(cam.position.y / cam.position.length()), Math.atan2(-cam.position.z, cam.position.x)) || 0) * globe.shared.lift.value };
    },
    scale() { const r = rect(), perPixel = control.state.range * 2 * Math.tan(cam.fov * DEG / 2) / r.h, want = 110 * perPixel, p = 10 ** Math.floor(Math.log10(want)), v = [5, 2, 1].find(q => q * p <= want) * p; return { width: v / perPixel, text: distance(v) }; },
    credits() { const l = sources.imagery[E.layer], used = [l]; if (l.fallback && globe.usesFallback) used.push(sources.imagery[l.fallback]); if (opts.terrain) used.push(sources.elevation.terrain); return used.map(s => s.credit); },
    remember() { if (mode === 'earth' && !control.flying && !busy) { const v = control.view; if (JSON.stringify(v) !== JSON.stringify(opts.view)) { opts.view = v; store.touch(); } } },
  };
  function apply(k) { if (k === 'terrain' || k === 'lift') { globe.setTerrain(opts.terrain); lift = opts.terrain ? opts.lift : 0; } else if (k === 'names') labels.setNames(opts.names); else if (k === 'borders') labels.setBorders(opts.borders); }
  for (const k of ['terrain', 'names', 'borders']) apply(k); globe.choose = choose;
  canvas.addEventListener('pointermove', e => { pointer = [e.clientX, e.clientY]; }, true); canvas.addEventListener('pointerleave', () => { pointer = null; });
  return E;
}
