// Numbers for the Performance panel. Counted values come from the renderer; video memory is worked out from the sizes of what was uploaded.
const SIZE = 240;

export function createMonitor(stage, quality, { shadowSize, textures: extra, globe, stream }) {
  const { gl, scene } = stage, gaps = new Float32Array(SIZE), gpu = new Float32Array(SIZE), samples = gl.getContext().getParameter(gl.getContext().SAMPLES) || 1; let at = 0, full = false, counts = { calls: 0, triangles: 0 };
  gl.info.autoReset = false; // several views are drawn per frame; count them together
  const recent = n => { const a = [], len = full ? SIZE : at; for (let i = Math.max(0, len - n); i < len; i++) a.push(gaps[(full ? at + i : i) % SIZE]); return a; };

  const texel = t => { const bytes = { 1009: 1, 1015: 4, 1016: 2 }[t.type] ?? 1, parts = { 1028: 1, 1030: 2 }[t.format] ?? 4; return bytes * parts; };
  function memory() {
    const textures = new Map(), buffers = new Set(); let tex = 0, geo = 0;
    const addTexture = t => { if (!t?.isTexture || textures.has(t)) return; const i = t.image || t.source?.data; if (!i?.width) return; const b = t.bytes || i.width * i.height * texel(t) * (t.generateMipmaps && t.minFilter > 1007 ? 4 / 3 : 1); textures.set(t, b); tex += b; };
    const addBuffer = a => { const b = a?.data || a; if (b?.array && !buffers.has(b)) { buffers.add(b); geo += b.array.byteLength; } };
    const walk = (o, f) => { if (o.streamed) return; f(o); for (const c of o.children) walk(c, f); }; // streamed: counted by the thing itself
    walk(scene, o => {
      if (o.geometry) { for (const k in o.geometry.attributes) addBuffer(o.geometry.attributes[k]); addBuffer(o.geometry.index); } if (o.isInstancedMesh) { addBuffer(o.instanceMatrix); addBuffer(o.instanceColor); }
      for (const m of [o.material].flat()) if (m) { for (const k of ['map', 'alphaMap', 'normalMap']) addTexture(m[k]); }
    });
    for (const t of extra) addTexture(t);
    const c = gl.domElement, pixels = c.width * c.height, screen = pixels * 4 * 2 + pixels * 8 * samples, shadow = shadowSize(); // front and back picture, then colour and depth for each sample
    const e = globe(); tex += e.textures; geo += e.geometry; const pieces = stream.parts.reduce((s, p) => s + p.used, 0), fixed = tex + geo + screen + shadow * shadow * 4;
    return { fixed, pieces, textures: tex, geometry: geo, screen, shadow: shadow * shadow * 4, total: fixed + pieces };
  }
  return {
    SIZE, gaps, gpu, get at() { return at; }, get full() { return full; }, memory,
    beginFrame() { counts = { calls: gl.info.render.calls, triangles: gl.info.render.triangles, lines: gl.info.render.lines }; gl.info.reset(); },
    frame(gap) { gaps[at] = gap; gpu[at] = quality.lastGpuMs() ?? 0; at = (at + 1) % SIZE; if (!at) full = true; },
    stats() {
      const a = recent(120).sort((p, q) => p - q), n = a.length; if (!n) return null; const mean = a.reduce((s, v) => s + v, 0) / n, slow = a.slice(Math.floor(n * .99));
      return { fps: 1000 / mean, frame: a[n >> 1], slowest: a[n - 1], low: 1000 / (slow.reduce((s, v) => s + v, 0) / slow.length), gpu: quality.gpuMs(), ...counts, geometries: gl.info.memory.geometries, textures: gl.info.memory.textures, programs: gl.info.programs?.length ?? 0 };
    },
  };
}
