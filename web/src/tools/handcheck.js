// "Check the AI by hand": the user looks at random spots and says what is there. Their answers score both the neural network and the map.
// Only spots the network never trained on are used. Its own answer stays hidden until the end, so it cannot sway anyone.
const TOTAL = 200, VIEW = 36; // spots, and metres shown across
const LABELS = [['building', 'Building'], ['tree', 'Tree or bush'], ['other', 'Neither'], ['unsure', 'Not sure']];
const random = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
const $ = (root, s) => root.querySelector(s);

// Share that is right, with the range that 95 in 100 repeats of this test would fall in (Wilson interval).
export const score = (right, n) => { if (!n) return null; const z = 1.96, p = right / n, d = 1 + z * z / n, mid = (p + z * z / (2 * n)) / d, half = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return { share: p, low: mid - half, high: mid + half, n }; };

export function pickSpots(ai, NN, N, seed) {
  const pool = []; for (let c = 0; c < NN; c++) if (ai[c] !== 255 && ai[NN + c] & 2) pool.push(c);
  const r = random(seed), out = [], apart = 4; // at least 2 m between spots
  for (let t = 0; t < TOTAL * 50 && out.length < TOTAL; t++) { const c = pool[r() * pool.length | 0], i = c % N, j = c / N | 0; if (i > 8 && j > 8 && i < N - 8 && j < N - 8 && out.every(q => Math.hypot(q % N - i, (q / N | 0) - j) >= apart)) out.push(c); }
  return out;
}

export function results(spots, answers, ai, NN) {
  let n = 0, net = 0, map = 0, neither = 0, unsure = 0; const wrong = { treeAsBuilding: 0, buildingAsTree: 0 };
  spots.forEach((c, i) => {
    const a = answers[i]; if (!a) return; if (a === 'unsure') { unsure++; return; } if (a === 'other') { neither++; return; }
    const truth = a === 'building', said = ai[c] > 100, mapped = !!(ai[NN + c] & 1); n++; net += said === truth; map += mapped === truth;
    if (said && !truth) wrong.treeAsBuilding++; if (!said && truth) wrong.buildingAsTree++;
  });
  return { n, neither, unsure, wrong, network: score(net, n), map: score(map, n) };
}

export async function openHandCheck({ S, G, N, C, HALF, photo, path }) {
  const file = await fetch(path + 'ai.bin'); if (!file.ok) throw new Error('ai.bin is missing. Run example/recognise.mjs to make it.');
  const ai = new Uint8Array(await file.arrayBuffer()), NN = N * N;
  const store = window.desktop ? { load: () => desktop.loadHandCheck(), save: d => desktop.saveHandCheck(d) } : { load: async () => { try { return JSON.parse(localStorage.getItem('terrascape-hand-check')); } catch { return null; } }, save: async d => { localStorage.setItem('terrascape-hand-check', JSON.stringify(d)); return null; } };
  const old = await store.load(); let data = old?.version === 1 ? old : { version: 1, seed: 1 + Math.random() * 1e9 | 0, answers: [] }, spots = pickSpots(ai, NN, N, data.seed), at = 0, where = null;
  const next = () => { let i = 0; while (i < spots.length && data.answers[i]) i++; return i; };
  const export_ = () => ({ ...data, spots: spots.map((c, i) => ({ east: (c % N + .5) * C - HALF, north: ((c / N | 0) + .5) * C - HALF, height: +(S[c] - G[c]).toFixed(1), answer: data.answers[i] || null, network: ai[c] > 100 ? 'building' : 'tree', networkSureness: Math.max(ai[c], 200 - ai[c]) / 200, map: ai[NN + c] & 1 ? 'building' : 'not a building' })), results: results(spots, data.answers, ai, NN) });
  const save = async () => { try { where = await store.save(export_()); } catch (e) { where = null; $(box, '.saved').textContent = 'Your answers could not be saved: ' + e.message; } };

  const box = document.createElement('div'); box.className = 'check'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Check the AI by hand'); box.tabIndex = -1;
  box.innerHTML = `<div class="sheet"><header><h2>Check the AI by hand</h2><button class="close">Close</button></header><main></main><footer class="saved"></footer></div>`; document.body.append(box); box.focus();
  const main = $(box, 'main'), percent = v => Math.round(v * 100) + '%';
  const close = () => { box.remove(); };
  $(box, '.close').onclick = close;
  box.addEventListener('keydown', e => { // keep keys away from the 3D view
    e.stopPropagation(); if (e.key === 'Escape') return close(); if (!$(main, '.spot')) return;
    if (e.key >= '1' && e.key <= '4' && !e.repeat) { e.preventDefault(); answer(LABELS[e.key - 1][0]); } if (e.key === 'Backspace') { e.preventDefault(); back(); }
  });
  const answer = a => { data.answers[at] = a; save(); at = next(); at < spots.length ? ask() : finish(); };
  const back = () => { if (at > 0) { at--; ask(); } };

  function ask() {
    const c = spots[at], x = (c % N + .5) * C - HALF, y = ((c / N | 0) + .5) * C - HALF, done = data.answers.filter(Boolean).length;
    main.innerHTML = `<p class="spot">What is at the centre of the cross? It stands <b>${(S[c] - G[c]).toFixed(1)} m</b> above the ground.</p><div class="pair"><figure><canvas width="440" height="440"></canvas><figcaption>Aerial photo, ${VIEW} m across</figcaption></figure><figure><canvas width="440" height="440"></canvas><figcaption>Laser scan: lighter is higher</figcaption></figure></div>
      <div class="answers">${LABELS.map(([k, t], i) => `<button data-a="${k}" aria-pressed="${data.answers[at] === k}"><kbd>${i + 1}</kbd> ${t}</button>`).join('')}</div><div class="row"><button class="back" ${at ? '' : 'disabled'}>Back</button><span>${done} of ${spots.length} answered</span><button class="end">See results so far</button></div>`;
    const [p, l] = main.querySelectorAll('canvas'), cross = g => { g.lineWidth = 4; g.strokeStyle = '#000a'; for (let k = 0; k < 2; k++) { g.beginPath(); for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { g.moveTo(220 + a * 9, 220 + b * 9); g.lineTo(220 + a * 30, 220 + b * 30); } g.stroke(); g.lineWidth = 2; g.strokeStyle = '#ff3b30'; } };
    const q = p.getContext('2d'), k = photo.width / (2 * HALF); q.imageSmoothingQuality = 'high'; q.fillRect(0, 0, 440, 440); q.drawImage(photo, (x + HALF - VIEW / 2) * k, (HALF - y - VIEW / 2) * k, VIEW * k, VIEW * k, 0, 0, 440, 440); cross(q);
    const W = VIEW / C | 0, small = new OffscreenCanvas(W, W), s = small.getContext('2d'), im = s.createImageData(W, W), i0 = (c % N) - (W >> 1), j0 = (c / N | 0) + (W >> 1), h = (i, j) => { const o = Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i)); return S[o] - G[o]; };
    for (let b = 0; b < W; b++) for (let a = 0; a < W; a++) { const i = i0 + a, j = j0 - b, z = h(i, j), slope = (h(i - 1, j) - h(i + 1, j)) * .5 + (h(i, j + 1) - h(i, j - 1)) * .5, v = Math.max(0, Math.min(255, 45 + Math.min(z, 20) * 8 - slope * 22)); im.data.set([v, v * .98, v * .94, 255], (b * W + a) * 4); }
    s.putImageData(im, 0, 0); const g = l.getContext('2d'); g.drawImage(small, 0, 0, 440, 440); cross(g);
    main.querySelectorAll('[data-a]').forEach(b => { b.onclick = () => answer(b.dataset.a); }); $(main, '.back').onclick = back; $(main, '.end').onclick = finish; box.focus();
  }

  function finish() {
    const r = results(spots, data.answers, ai, NN), left = spots.length - data.answers.filter(Boolean).length, line = (name, s) => `<tr><th>${name}</th><td><b>${percent(s.share)}</b></td><td>${percent(s.low)} to ${percent(s.high)}</td></tr>`;
    main.innerHTML = r.n ? `<p>Out of ${r.n} spots you called a building or a tree:</p><table><tr><th></th><th>Right</th><th>Likely true value</th></tr>${line('Neural network', r.network)}${line('OpenStreetMap outlines', r.map)}</table>
      <p>The network took ${r.wrong.treeAsBuilding} tree spots for buildings and ${r.wrong.buildingAsTree} building spots for trees.</p><p class="soft">Left out: ${r.neither} you marked as neither and ${r.unsure} you were not sure about. ${r.n < 50 ? 'This is still a small sample, so the numbers can move a lot. ' : ''}The usual 91.3% score compares the network with OpenStreetMap. This one compares it with you. The scan, the photo and the map may be from different years.</p>`
      : '<p>No spots marked as building or tree yet, so there is nothing to score.</p>';
    main.insertAdjacentHTML('beforeend', `<div class="row">${left ? `<button class="go">Continue, ${left} left</button>` : ''}<button class="copy">Save a copy</button><button class="new">Start again with new spots</button></div>`);
    if (left) $(main, '.go').onclick = () => { at = next(); ask(); };
    $(main, '.copy').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(export_(), null, 1)], { type: 'application/json' })); a.download = 'terrascape-hand-check.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    let sure = false; $(main, '.new').onclick = async e => { if (!sure && data.answers.some(Boolean)) { sure = true; e.target.textContent = 'Erase these answers?'; return; } data = { version: 1, seed: 1 + Math.random() * 1e9 | 0, answers: [] }; spots = pickSpots(ai, NN, N, data.seed); await save(); at = 0; ask(); };
    if (where) $(box, '.saved').textContent = 'Saved in ' + where; box.focus();
  }
  at = next(); at < spots.length ? ask() : finish();
}
