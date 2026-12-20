// Lists the builds in dist that are older than the newest two. With --remove it deletes them; they can be built again from the Git history.
//   node old-builds.mjs            only lists
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist'), num = v => v.split('.').reduce((s, n) => s * 1000 + +n, 0), all = fs.readdirSync(dist).filter(d => /^\d+\.\d+\.\d+$/.test(d)).sort((a, b) => num(b) - num(a)), old = all.slice(2);
console.log(`kept: ${all.slice(0, 2).join(', ')}`); for (const d of old) { if (process.argv.includes('--remove')) { fs.rmSync(path.join(dist, d), { recursive: true, force: true }); console.log(`removed ${d}`); } else console.log(`could go: ${d}`); }
