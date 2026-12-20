// node tools/licences.mjs : lists every npm package this project uses with its licence (docs/dependencies.md),
// and collects the licence texts of the packages that travel inside the app (web/third-party.txt).
// Stops with an error when a licence is missing or is not on the list below.
import fs from 'node:fs';

const FINE = /^\(?(MIT|ISC|0BSD|Apache-2\.0|BSD-[23]-Clause|BlueOak-1\.0\.0|Python-2\.0|CC0-1\.0|WTFPL|LGPL-3\.0-or-later|MIT-0)( (AND|OR) (MIT|ISC|Apache-2\.0|LGPL-3\.0-or-later|CC0-1\.0|WTFPL))*\)?$/;
const read = f => JSON.parse(fs.readFileSync(f)), bad = [];
const list = dir => Object.entries(read(`${dir}/package-lock.json`).packages).filter(([k]) => k).map(([k, v]) => {
  const at = `${dir}/${k}`, own = fs.existsSync(`${at}/package.json`) ? read(`${at}/package.json`) : {}, licence = v.license || own.license?.type || own.license || ''; const name = k.split('node_modules/').pop();
  if (!FINE.test(licence)) bad.push(`${name}: ${licence || 'no licence stated'}`); return { name, version: v.version, licence, dev: !!v.dev, optional: !!v.optional, at };
});
const tools = list('.'), desktop = list('desktop'), shipped = desktop.filter(p => !p.dev), making = desktop.filter(p => p.dev), three = tools.find(p => p.name === 'three');
const unique = l => [...new Map(l.map(p => [p.name + p.version, p])).values()].sort((a, b) => a.name.localeCompare(b.name));
const table = l => '| Package | Version | Licence |\n| --- | --- | --- |\n' + unique(l).map(p => `| ${p.name} | ${p.version} | ${p.licence} |`).join('\n');
const count = l => { const n = {}; for (const p of unique(l)) n[p.licence] = (n[p.licence] || 0) + 1; return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} (${v})`).join(', '); };
const electron = desktop.find(p => p.name === 'electron');

fs.writeFileSync('docs/dependencies.md', `# Packages and their licences

Made by \`node tools/licences.mjs\` from the two lock files. Run it again after changing a package: it stops when a licence is missing or is one it does not know.
Data has its own licences, see [data-sources.md](data-sources.md).

## Inside the app

These travel with the installer. Their licence texts are in \`web/third-party.txt\`, which is in the app too.
Electron also brings Chromium, Node.js and their parts; the installer puts \`LICENSE.electron.txt\` and \`LICENSES.chromium.html\` beside the program.

${table([three, electron, ...shipped])}

## Only on a developer's computer

**For making the installer:** ${unique(making).length} packages. ${count(making)}.

**For the command line scripts** in the main folder: ${unique(tools).length} packages, some of them for other systems and never installed here. ${count(tools)}.
The LGPL parts are \`libvips\`, an image library that \`@huggingface/transformers\` brings along for the optional street photo script. They are not in the app and not changed.

The street photo script downloads two AI models when it is run: DETR (Facebook) and OWLv2 (Google), both Apache 2.0.
`);

// Some packages name their licence without holding its text. The Apache licence asks for the text, so it is taken from another package.
const standard = { 'Apache-2.0': './node_modules/@huggingface/transformers/LICENSE' };
const text = p => { const f = fs.existsSync(p.at) ? fs.readdirSync(p.at).find(n => /^(licen[sc]e|copying)/i.test(n)) : null; return f ? fs.readFileSync(`${p.at}/${f}`, 'utf8').trim() : `Licence: ${p.licence}. The package itself holds no licence text.${fs.existsSync(standard[p.licence] || '') ? ' This is the standard one:\n\n' + fs.readFileSync(standard[p.licence], 'utf8').trim() : ''}`; };
fs.writeFileSync('web/third-party.txt', 'Software inside Terrascape that was made by others, with its licences.\nElectron and Chromium: see LICENSE.electron.txt and LICENSES.chromium.html in the folder of the program.\n\n' + unique([three, ...shipped]).map(p => `${'='.repeat(70)}\n${p.name} ${p.version} (${p.licence})\n${'='.repeat(70)}\n${text(p)}\n`).join('\n'));
console.log(`${unique([three, electron, ...shipped]).length} packages in the app, ${unique(making).length} for making it, ${unique(tools).length} for the scripts`); if (bad.length) { console.error('Look at these:\n' + bad.join('\n')); process.exit(1); }
