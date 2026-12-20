// Rule: a tree stands beside the street, never in it (0.9.37). Used where trees are planted and where their squares of earth are laid, so that both come to the same spot.
// paved: the streets. sure: somebody measured or mapped this tree, so it is moved as far as it needs and only given up when there is no room at all. Answers [x, y, beside the street?] or null
export function trunkSpot(paved, houseAt, x, y, sure = false) {
  const X = x, Y = y, q = paved.at(x, y); let { R, P, V } = q; if (R > .5 && P > 0 && V > .4) return [x, y, false]; if (sure && R > .5 && P < -.3 && V > .5 && houseAt(x, y, .3) < 0) return [x, y, true];
  // walk away from the street, or towards it, until .9 m from the kerb
  for (let i = 0; i < 12; i++) { if (Math.abs(R - .9) < .15) break; const a = paved.at(x + .2, y).R - paved.at(x - .2, y).R, b = paved.at(x, y + .2).R - paved.at(x, y - .2).R, l = Math.hypot(a, b); if (l < .05 || R > 20) { R = 99; break; } const t = Math.max(-2, Math.min(2, .9 - R)); x += a / l * t; y += b / l * t; R = paved.at(x, y).R; }
  V = paved.at(x, y).V; if (Math.abs(R - .9) < .4 && V > .6 && Math.hypot(x - X, y - Y) < 8 && houseAt(x, y, .8) < 0) return [x, y, true]; if (!sure) return null;
  for (let d = .4; d < 9; d += .6) { const n = Math.max(8, Math.round(d * 4)); for (let k = 0; k < n; k++) { const a = k / n * 6.28318, u = X + Math.cos(a) * d, v = Y + Math.sin(a) * d, e = paved.at(u, v); if (e.R > .5 && e.V > .45 && houseAt(u, v, .35) < 0) return [u, v, e.P < 0]; } } return null; }
