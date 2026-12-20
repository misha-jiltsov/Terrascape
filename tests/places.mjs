// The rules of this program have to hold everywhere, so the code may not know any single place: no numbers of map objects, no street or building names, no boxes around a city.
// Run: node tests/places.mjs. What is allowed, and why, stands in ALLOWED: countries differ in their data and their street markings, and one ready-made example place comes with the program.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), files = [], walk = d => { for (const f of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const p = `${d}/${f.name}`; if (f.isDirectory()) { if (!/node_modules|dist|vendor|\/data$|coverage$|places$/.test(p) || p === 'web/src/data' || p === 'web/src/coverage') walk(p); } else if (/\.(js|mjs)$/.test(f.name) && !/three\.module/.test(f.name)) files.push(p); } };
for (const d of ['web/src', 'pipeline']) walk(d);
const ALLOWED = {
  'web/src/data/place.js': 'the example place that comes with the program: its position and its views',
  'pipeline/tree-lists.mjs': 'where a city publishes its list of trees, and how to read it', 'pipeline/england.mjs': 'where England publishes its laser heights', 'pipeline/coverage.mjs': 'which country publishes which data', 'web/src/coverage/rules.js': 'which country publishes which data',
};
const RULES = [
  ['the number of a map object', /(?:['"`][wnr]\d{5,}['"`])|\b(?:id|osm)\s*(?:===|!==|==)\s*['"]?\d{5,}/],
  ['a box or a point of a few kilometres', /(?:lat|lon)\s*[<>]=?\s*-?\d+\.\d{2,}[^;]{0,60}(?:lat|lon)\s*[<>]=?\s*-?\d+\.\d{2,}/],
  ['the name of a street, a building or a district', /\b(Steiner|Strand|Haight|Painted Lad|Painted)\b/],
  ['the name of a city in a rule', /(?:test|includes|===|match)\(?\s*['"`/][^'"`/]*\b(London|San Francisco|Los Angeles|Amsterdam|Paris|Berlin|Tokyo|Bern|Rome|New York)\b/],
];
let bad = 0, excused = 0; for (const f of files) fs.readFileSync(path.join(root, f), 'utf8').split('\n').forEach((line, i) => { const code = line.replace(/(^|\s)\/\/.*$/, ''); for (const [what, rule] of RULES) { const m = rule.exec(code); if (!m) continue; if (ALLOWED[f]) { excused++; continue; } bad++; console.log(`${f}:${i + 1}: ${what}: ${code.slice(Math.max(0, m.index - 30), m.index + 70).trim()}`); } });
console.log(bad ? `${bad} places in the code know a single place.` : `${files.length} files: no rule knows a single place (${excused} lines are excused: ${Object.keys(ALLOWED).length} files with lists of data sources and the example).`); process.exitCode = bad ? 1 : 0;
