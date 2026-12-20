// Everything that stands in a place, in the metres of another one. t: see between() in frame.js. lift(x, y): how much higher the ground is there than it was, at a spot given in the new metres.
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
export function movers(t, lift = () => 0) {
  const at = p => { const q = t.to(p[0], p[1]); return [r2(q[0]), r2(q[1])]; }, line = p => p.map(at);
  const house = h => {
    const p = line(h.p), mx = p.reduce((s, q) => s + q[0], 0) / p.length, my = p.reduce((s, q) => s + q[1], 0) / p.length, dz = t.dz + lift(mx, my), o = { ...h, p }, R = o.roof = { ...h.roof }, up = v => r2(v + dz); o.g = up(h.g);
    if (R.k === 'plane') { R.z = Math.round((R.z + dz - R.gx * t.tx - R.gy * t.ty) * 1e4) / 1e4; } else if (R.z !== undefined) R.z = up(R.z); if (R.r !== undefined) R.r = up(R.r);
    if (R.v0 !== undefined) R.v0 = r2(R.v0 * t.s + t.tx * R.nx + t.ty * R.ny); if (R.u0 !== undefined) R.u0 = r2(R.u0 * t.s + t.tx * R.ny - t.ty * R.nx); if (R.c) R.c = at(R.c); if (R.rings) R.rings = R.rings.map(([z, k]) => [up(z), k]);
    if (h.shops) o.shops = h.shops.map(q => Array.isArray(q) ? at(q) : q); if (h.wells) o.wells = h.wells.map(w => ({ ...w, p: line(w.p), top: r3(w.top + dz) })); if (h.gear) o.gear = h.gear.map(g => { const q = at([g[1], g[2]]); return [g[0], q[0], q[1], g[3], g[4], g[5], up(g[6]), up(g[7]), ...g.slice(8)]; }); return o;
  };
  const front = f => { const p = at(f.p), dz = t.dz + lift(p[0], p[1]), up = v => r2(v + dz), o = { ...f, p, q: at(f.q) }; for (const k of ['z0', 'top']) if (o[k] !== undefined) o[k] = up(o[k]); if (o.parts) o.parts = o.parts.map(a => a.z ? { ...a, z: a.z.map(up) } : a); return o; };
  const thing = o => { const r = { ...o }; if (typeof o.x === 'number') [r.x, r.y] = at([o.x, o.y]); if (Array.isArray(o.p)) r.p = typeof o.p[0] === 'number' ? at(o.p) : line(o.p); if (Array.isArray(o.o) && Array.isArray(o.o[0])) r.o = line(o.o); return r; };
  const row = a => { const q = at(a); return [q[0], q[1], ...a.slice(2)]; };
  const view = v => { const q = at([v.x, v.y]); return { ...v, x: q[0], y: q[1], ...(v.z !== undefined ? { z: r2(v.z + t.dz) } : {}) }; };
  return { at, line, house, front, thing, row, view, rings: w => w.map(line) };
}
