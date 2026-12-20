// One ground for everything (0.9.39). The land of a wide place is drawn from a grid of its own, and the streets from a finer one that the rules have levelled. Here the land takes over the levelled heights,
// so that a lawn, the pavement beside it, the garden wall on it and the door behind it all start from the same height, and no triangle of the land sticks out of the paving that lies on it.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// The height of a piece of land at a share (a, b) of a square, split along the same diagonal as the drawn triangles
export const onTile = (G, N, o, a, b) => a >= b ? G[o] + (G[o + 1] - G[o]) * a + (G[o + N + 1] - G[o + 1]) * b : G[o] + (G[o + N + 1] - G[o + N]) * a + (G[o + N] - G[o]) * b;
// land: { G, N, C, HALF, wet } with heights at the corners of its squares, changed in place. fine: { base, top, N, C } with heights in the middle of its squares; top: what the land has to stay below there, 1e9 where nothing lies on it
// Answers { at: the corners that changed, z: their heights as drawn, even: the same without giving way to the paving, count }
export function oneGround(land, fine, wetAt = () => false) {
  const { G, N, C, HALF } = land, { base, top, N: n, C: c } = fine, read = (x, y) => { const u = clamp((x + HALF) / c - .5, 0, n - 1.001), v = clamp((y + HALF) / c - .5, 0, n - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * n + i; return (base[o] * (1 - a) + base[o + 1] * a) * (1 - b) + (base[o + n] * (1 - a) + base[o + n + 1] * a) * b; };
  const was = G.slice(), fixed = new Uint8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * N + i, x = i * C - HALF, y = j * C - HALF; if (wetAt(x, y)) { fixed[o] = 1; continue; } G[o] = read(x, y); }
  const even = G.slice(), count = { moved: 0, pressed: 0 }; // the corners round a paved spot give way until the land lies under it
  for (let turn = 0; turn < 4; turn++) { let left = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const t = top[j * n + i]; if (t > 1e8) continue; const u = ((i + .5) * c) / C, v = ((j + .5) * c) / C, a0 = Math.min(N - 2, u | 0), b0 = Math.min(N - 2, v | 0), a = u - a0, b = v - b0, o = b0 * N + a0, over = onTile(G, N, o, a, b) - t; if (over <= .005) continue; left++;
    const w = a >= b ? [[o, 1 - a], [o + 1, a - b], [o + N + 1, b]] : [[o, 1 - b], [o + N, b - a], [o + N + 1, a]], s = w.reduce((m, q) => m + (fixed[q[0]] ? 0 : q[1] * q[1]), 0); if (s < 1e-3) continue; for (const [q, k] of w) if (!fixed[q]) G[q] -= Math.min(.6, over * k / s); } if (!turn) count.pressed = left; if (!left) break; }
  const at = []; for (let o = 0; o < N * N; o++) if (Math.abs(G[o] - was[o]) > .008 || Math.abs(even[o] - was[o]) > .008) at.push(o); count.moved = at.length; return { at: Uint32Array.from(at), z: Float32Array.from(at, o => G[o]), even: Float32Array.from(at, o => even[o]), count };
}
