// Street photos are kept on this computer so that they need not be fetched twice, but only up to a limit: the ones not used for longest go first. They can always be fetched again.
import fs from 'node:fs'; import path from 'node:path';
export function capPhotos(root, keep, limit = 2e9) {
  const list = []; const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/[\\/]photos[\\/](mapillary|commons|panoramax)-[^\\/]+\.jpg$/.test(p)) { const s = fs.statSync(p); list.push({ p, size: s.size, at: Math.max(s.atimeMs, s.mtimeMs) }); } } };
  if (fs.existsSync(root)) walk(root); let sum = list.reduce((s, f) => s + f.size, 0), gone = 0; for (const f of list.sort((a, b) => a.at - b.at)) { if (sum <= limit) break; if (path.resolve(f.p).startsWith(path.resolve(keep))) continue; fs.rmSync(f.p, { force: true }); sum -= f.size; gone++; } return { bytes: sum, gone };
}
