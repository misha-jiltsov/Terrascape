// A repeatable test of speed: the camera flies the same paths every time, by the clock, and every frame is timed.
// Paths are worked out from a place's own viewpoints, so any place can be tested and compared with itself.
const turnTo = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t, pause = ms => new Promise(r => setTimeout(r, ms)), clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Answers the legs of the flight: a name, the seconds it takes, and where the eye is at each moment (0 to 1). z: metres above the ground
export function paths({ views, ground, half }) {
  const wide = half > 1500, lim = half - 8, over = (x, y, up, yaw, pitch) => { x = clamp(x, -lim, lim); y = clamp(y, -lim, lim); return { x, y, z: ground(x, y) + up, yaw, pitch }; };
  const street = views.street, card = views.postcard, above = views.above, along = (v, d) => [v.x + Math.cos(v.yaw) * d, v.y + Math.sin(v.yaw) * d], reach = wide ? 600 : Math.min(160, half * .7), R = wide ? Math.min(900, half * .4) : half * .62;
  const legs = [
    { name: 'Looking around in a street', time: 7, at: t => over(street.x, street.y, 1.7, street.yaw + t * Math.PI * 2, .03) },
    { name: 'Low flight over the roofs', time: 9, at: t => over(...along(card, (t - .25) * reach), wide ? 45 : 22, card.yaw + Math.sin(t * 6.28) * .5, -.16) },
    { name: 'Circle from above', time: 9, at: t => { const a = t * Math.PI * 1.5, x = Math.cos(a) * R, y = Math.sin(a) * R; return over((wide ? street.x : 0) + x, (wide ? street.y : 0) + y, wide ? 260 : 75, a + Math.PI + .25, -.42); } },
  ];
  if (wide) legs.push({ name: 'Fast flight over the land', time: 12, at: t => { const far = Math.min(half * .55, 150 * 6), yaw = card.yaw, d = (t - .5) * 2 * far; return over(...along({ x: 0, y: 0, yaw }, d), 300, turnTo(yaw, yaw + Math.sin(t * 3.14) * .35, 1), -.14); } });
  return legs;
}

const summary = gaps => { const a = [...gaps].sort((p, q) => p - q), n = a.length, sum = a.reduce((s, v) => s + v, 0), tail = a.slice(Math.floor(n * .99)); return { frames: n, fps: 1000 * n / sum, low: 1000 * tail.length / tail.reduce((s, v) => s + v, 0), worst: a[n - 1], over33: a.filter(v => v > 33.4).length }; };

// place: the handles of the running viewer. busy(): is something still loading? extra(): numbers to keep per leg, such as memory
export async function runBench({ place, ground, views, half, busy = () => false, gpu = () => null, extra = () => ({}), onLeg = () => {}, stopped = () => false }) {
  const all = [], legs = [], height = []; let last = 0;
  for (const leg of paths({ views, ground, half })) {
    onLeg(leg.name); const put = t => { const v = leg.at(t); // the height follows the ground softly, as a pilot would
      height.length > 14 && height.shift(); height.push(v.z); const z = Math.max(v.z - 4, height.reduce((s, q) => s + q, 0) / height.length); place.fly = null; place.walk = false; place.pos.set(v.x, z, -v.y); place.yaw = v.yaw; place.pitch = v.pitch; };
    height.length = 0; put(0); await pause(500); for (let i = 0; i < 60 && busy(); i++) await pause(100); await pause(300);
    const gaps = [], chip = [], start = performance.now(); last = 0; height.length = 0;
    await new Promise(done => { const frame = now => { if (last) gaps.push(now - last); last = now; const g = gpu(); if (g) chip.push(g); const t = (now - start) / 1000 / leg.time; if (t >= 1 || stopped()) return done(); put(Math.max(0, t)); requestAnimationFrame(frame); }; requestAnimationFrame(frame); });
    if (stopped()) return null; all.push(...gaps); legs.push({ name: leg.name, ...summary(gaps), gpu: chip.length ? chip.reduce((s, v) => s + v, 0) / chip.length : null, ...extra() });
  }
  return { ...summary(all), legs };
}
