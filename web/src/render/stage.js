// The renderer and the scene. raw: the scan as it came. best: the rebuilt place, one group per layer.
import * as THREE from '../../three.module.js';

export function createStage(canvas) {
  const gl = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.toneMapping = THREE.NeutralToneMapping; gl.setScissorTest(true);
  const scene = new THREE.Scene(), raw = new THREE.Group(), best = new THREE.Group(); scene.add(raw, best); scene.fog = new THREE.Fog(0xffffff, 400, 9000);
  const layers = {}; for (const k of ['terrain', 'streets', 'furniture', 'grass', 'buildings', 'trees', 'cars', 'city', 'skyline']) best.add(layers[k] = new THREE.Group());
  for (const o of [scene, raw, best, ...Object.values(layers)]) o.matrixAutoUpdate = false; // these never move, and while the engine thinks they might, it works out the place of everything in them again in every frame
  return { gl, scene, raw, best, layers };
}
