// Trunks. The crowns of trees and the bushes grow in crown.js. The pictures of leaves are in leafPictures.js.
const random = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;

// A trunk. It stands from 0 to 1 high and is 1 wide at the foot; a tree makes it as many metres high and thick as it needs, about TALL times higher than thick.
// The foot spreads into roots, the trunk gets thinner upwards and bends a little; its top stands straight over its foot, where the limbs of the crown (crown.js) leave it. uv: how far around, and how far along in trunk heights.
const TALL = 24;
export function makeTrunk(THREE, { seed = 3, straight = false, palm = false, rings = 9, sides = 8 } = {}) {
  const r = random(seed), P = [], Nn = [], Uv = [], Ix = [], bx = straight ? 0 : 1.1 * (r() - .5), bz = straight ? 0 : 1.1 * (r() - .5), middle = y => [bx * Math.sin(y * Math.PI) * (1.5 - 1.5 * y), bz * Math.sin(y * Math.PI) * (1.5 - 1.5 * y)], thick = y => Math.max(.1, palm ? .8 - .2 * y : straight ? 1 - .88 * y : .82 - .55 * y);
  // a tube along points [x, y, z, radius, how lobed]; x and z in trunk widths, y in trunk heights
  const tube = (pts, n, v0, u0 = 0) => {
    const base = P.length / 3; let v = v0; pts.forEach((p, k) => {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], d = new THREE.Vector3(b[0] - a[0], (b[1] - a[1]) * TALL, b[2] - a[2]).normalize(), s = new THREE.Vector3(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0), u = new THREE.Vector3().crossVectors(s, d).normalize(), w = new THREE.Vector3().crossVectors(d, u); if (k) v += Math.hypot(p[0] - pts[k - 1][0], (p[1] - pts[k - 1][1]) * TALL, p[2] - pts[k - 1][2]) / TALL;
      for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2, q = p[3] * (1 + (p[4] || 0) * Math.cos(t * 5 + seed)), o = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t)); P.push(p[0] + o.x * q, p[1] + o.y * q / TALL, p[2] + o.z * q); const l = Math.hypot(o.x, o.y * TALL, o.z); Nn.push(o.x / l, o.y * TALL / l, o.z / l); Uv.push(u0 + i / n, v); } // stretching the trunk to its height bends this back to the true direction
    });
    for (let k = 0; k + 1 < pts.length; k++) for (let i = 0; i < n; i++) { const o = base + k * (n + 1) + i; Ix.push(o, o + 1, o + n + 1, o + 1, o + n + 2, o + n + 1); }
  };
  tube(Array.from({ length: rings }, (_, k) => { const y = (k / (rings - 1)) ** 1.9, foot = Math.exp(-y * 32), [x, z] = middle(y); return [x, y, z, thick(y) + .75 * foot, .22 * foot]; }), sides, 0);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Uv, 2)); g.setIndex(Ix); return g;
}
