// How much land lies between the front of a house and the street (0.9.37). Porches, steps, bays and railings have to fit on it; none of them may stand on the pavement or the road.
export const FAR = 9;
// st: the streets. Answers room(x, y, vx, vy): metres from a spot on the wall, straight out, to the back of the pavement or to the road; FAR when none is near
export function roomBefore(st) { return (x, y, vx, vy, most = FAR) => { for (let t = .1; t <= most; t += .2) { const q = st.at(x + vx * t, y + vy * t); if (Math.min(q.P, q.R) < 0) { let a = Math.max(0, t - .2), b = t; for (let i = 0; i < 4; i++) { const m = (a + b) / 2, s = st.at(x + vx * m, y + vy * m); if (Math.min(s.P, s.R) < 0) b = m; else a = m; } return a < .12 ? 0 : a; } } return most; }; }
// The room before a wall f, from three spots along it. roadAt is the older measure, from the middle of the road, for places without street details
export function roomAt(f, L, roadAt, old = 4.6) {
  if (!roadAt) return 1.5; if (!roadAt.room) { const p = f.at(L / 2, 0, 0); return Math.max(.5, roadAt(p[0], p[1]) - old); }
  const a = f.at(0, 0, 0), b = f.at(0, 0, 1), v = [b[0] - a[0], b[1] - a[1]]; let m = FAR; for (const k of L > 3 ? [.15, .5, .85] : [.5]) { const p = f.at(L * k, 0, 0); m = Math.min(m, roadAt.room(p[0], p[1], ...v)); } return m;
}
// The way from a door to the street. ground(w): height w metres before the wall, against the foot of the house. A door never lies lower than the pavement it opens to, and where the ground dips in between (a sunken yard) a landing leads over the dip.
// Answers { level: the height people come from, over: how far the landing has to reach, 0 without a dip }
export function approach(ground, room) {
  const out = Math.min(room + .4, 4.5), level = ground(out); let dip = 0, over = 0; for (let w = .3; w < out; w += .3) { const d = level - ground(w); dip = Math.max(dip, d); if (d > .3) over = w + .3; } return { level, over: dip > .45 && dip < 4 ? Math.min(over, out) : 0 };
}
