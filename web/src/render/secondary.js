// Extra 3D views (wireframe and a second camera). Each is drawn into its own small picture a few times a second,
// and that picture is copied to the screen every frame, so the main view keeps its frame rate.
import * as THREE from '../../three.module.js';
import { U } from './materials.js';
import { VIEWS } from './camera.js';

export function createSecondary({ stage, camera, sky, place, buildings, land }) {
  const { gl, scene, raw, best, layers } = stage, { ground } = place;
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), paper = new THREE.Scene(), copy = new THREE.ShaderMaterial({ uniforms: { map: { value: null } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;uniform sampler2D map;void main(){gl_FragColor=texture2D(map,v);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copy); sheet.frustumCulled = false; paper.add(sheet);

  // ---------- wireframe: the triangles of the ground, the houses and the towers
  let wire = null, wired = -1; const wide = place.kind === 'land';
  function buildWire() {
    wire = new THREE.Scene(); wire.background = new THREE.Color(0x0a0a0b); wire.fog = wide ? new THREE.Fog(0x0a0a0b, 300, place.HALF * 1.6) : new THREE.Fog(0x0a0a0b, 60, 420);
    const line = color => new THREE.MeshBasicMaterial({ color, wireframe: true, toneMapped: false }), groups = { terrain: 0x2c5a60, buildings: 0xb4b4bc, skyline: 0x6f6f78 }, solid = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }); // solid: draws nothing but hides the lines behind it
    for (const [k, color] of Object.entries(groups)) { const m = line(color), g = new THREE.Group(); g.name = k; wire.add(g); for (const o of wide ? [] : k === 'buildings' ? buildings.lod[0].concat(buildings.lod[1].filter(o => o.material !== buildings.litMaterial)) : layers[k].children) { const a = new THREE.Mesh(o.geometry, solid), b = new THREE.Mesh(o.geometry, m); a.renderOrder = 0; b.renderOrder = 1; g.add(a, b); } g.line = m; g.solid = solid; }
  }
  // Over wide land the tiles come and go, so the wireframe is put together again from those shown now
  function follow3() { if (!wide || wired === land.turn) return; wired = land.turn; for (const g of wire.children) { if (!g.line) continue; g.clear(); const from = g.name === 'terrain' ? land.root.children.filter(o => o.visible) : g.name === 'buildings' ? buildings.lod[0] : []; for (const o of from) for (const m of [g.solid, g.line]) { const c = new THREE.Mesh(o.geometry, m); c.renderOrder = m === g.line ? 1 : 0; g.add(c); } } }

  // ---------- second camera
  const eye = new THREE.PerspectiveCamera(50, 1, wide ? 1 : .3, Math.max(12000, 3.5 * (land?.reach || 0))), look = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 50 };
  let follow = true;
  const second = {
    get follows() { return follow; }, look,
    set(v) { follow = v === 'follow'; if (follow) return; const q = typeof v === 'string' ? VIEWS[v] || VIEWS.above : v; Object.assign(look, q, { z: q.z ?? ground(q.x, q.y) + q.up }); due('camera'); },
    turn(dx, dy) { follow = false; look.yaw += dx; look.pitch = Math.max(-1.5, Math.min(1.4, look.pitch + dy)); due('camera'); },
    forward(d) { follow = false; const c = Math.cos(look.pitch), lim = place.HALF - 3; look.x = Math.max(-lim, Math.min(lim, look.x + Math.cos(look.yaw) * c * d)); look.y = Math.max(-lim, Math.min(lim, look.y + Math.sin(look.yaw) * c * d)); look.z = Math.max(ground(look.x, look.y) + 1.7, look.z + Math.sin(look.pitch) * d); due('camera'); },
    view: () => ({ x: look.x, y: look.y, z: look.z, yaw: look.yaw, pitch: look.pitch, fov: look.fov }),
  };
  const place2 = () => {
    if (follow) { const a = camera.yaw; look.x = camera.pos.x - Math.cos(a) * 22; look.y = -camera.pos.z - Math.sin(a) * 22; look.z = camera.pos.y + 34; look.yaw = a; look.pitch = -.72; look.fov = 55; }
    eye.position.set(look.x, look.z, -look.y); eye.fov = look.fov; eye.lookAt(eye.position.x + Math.cos(look.yaw) * Math.cos(look.pitch), eye.position.y + Math.sin(look.pitch), eye.position.z - Math.sin(look.yaw) * Math.cos(look.pitch));
  };

  const panes = {}, RATE = { wire: 10, camera: 12 };
  const due = k => { if (panes[k]) panes[k].next = 0; };
  let turnOf = 0;
  return {
    second, due, panes,
    refresh() { for (const k in panes) panes[k].next = 0; },
    open(k) { if (k === 'wire' && !wire) buildWire(); panes[k] ||= { target: new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 2 }), next: 0, ms: 0 }; },
    close(k) { panes[k]?.target.dispose(); delete panes[k]; },
    // At most one extra view is redrawn per frame. slow: the main view is struggling, so wait longer.
    update(rects, now, slow) {
      const open = Object.keys(panes).filter(k => rects[k]); if (!open.length) return; const k = open[turnOf++ % open.length], p = panes[k], r = rects[k]; if (now < p.next || r.w < 8 || r.h < 8) return;
      p.next = now + 1000 / RATE[k] * (slow ? 2.5 : 1);
      const s = Math.min(1, gl.getPixelRatio()), W = Math.max(8, Math.round(r.w * s)), H = Math.max(8, Math.round(r.h * s)); if (p.target.width !== W || p.target.height !== H) p.target.setSize(W, H);
      const scissor = gl.getScissorTest(); gl.setScissorTest(false); gl.setRenderTarget(p.target);
      if (k === 'wire') { follow3(); for (const g of wire.children) g.visible = layers[g.name].visible; camera.cam.aspect = r.w / r.h; camera.cam.updateProjectionMatrix(); gl.render(wire, camera.cam); }
      else { const a = raw.visible, b = best.visible; raw.visible = false; best.visible = true; eye.aspect = r.w / r.h; place2(); eye.updateProjectionMatrix(); U.cam.value.copy(eye.position); sky.dome.position.copy(eye.position); gl.render(scene, eye); raw.visible = a; best.visible = b; U.cam.value.copy(camera.pos); sky.dome.position.copy(camera.pos); }
      gl.setRenderTarget(null); gl.setScissorTest(scissor);
    },
    show(rects, height0) { for (const k in panes) { const r = rects[k]; if (!r || r.w < 2 || r.h < 2) continue; copy.uniforms.map.value = panes[k].target.texture; copy.toneMapped = k !== 'wire'; const y = height0 - r.y - r.h; gl.setViewport(r.x, y, r.w, r.h); gl.setScissor(r.x, y, r.w, r.h); gl.render(paper, flat); } },
  };
}
