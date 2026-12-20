// What stands behind a mountain need not be drawn. Follows lines from the eye to the top of a thing across the heights of the land.
// Careful on purpose: it takes the lowest height of every square, and only says "hidden" when all lines are blocked.
export function createHorizon({ G, N, HALF }) {
  const K = Math.min(256, N - 1), k = Math.floor((N - 1) / K), n = Math.floor((N - 1) / k), cell = 2 * HALF * k / (N - 1), low = new Float32Array(n * n), eye = { x: 0, y: 0, z: 0 }; let top = -1e9;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let m = 1e9; for (let b = 0; b <= k; b++) for (let a = 0; a <= k; a++) m = Math.min(m, G[(j * k + b) * N + i * k + a]); low[j * n + i] = m; if (m > top) top = m; }
  const blocked = (x, y, z) => { const dx = x - eye.x, dy = y - eye.y, d = Math.hypot(dx, dy), steps = Math.floor(d / cell); if (steps < 3) return false; const ux = dx / d * cell, uy = dy / d * cell, uz = (z - eye.z) / d * cell; let X = eye.x, Y = eye.y, Z = eye.z; for (let s = 1; s < steps - 1; s++) { X += ux; Y += uy; Z += uz; if (Z > top) { if (uz >= 0) return false; continue; } const i = (X + HALF) / cell | 0, j = (Y + HALF) / cell | 0; if (i < 0 || j < 0 || i >= n || j >= n) continue; if (low[j * n + i] > Z + 4 + s * cell * .003) return true; } return false; };
  return {
    from(p) { eye.x = p.x; eye.y = -p.z; eye.z = p.y; },
    // A square with half width h around x, y, nowhere higher than z
    hidden(x, y, h, z) { const d = Math.hypot(x - eye.x, y - eye.y); if (d < 900 || h * 2 > d * .6) return false; z += 3; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (!blocked(x + a * h, y + b * h, z)) return false; return true; },
  };
}
