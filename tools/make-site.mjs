// Makes the website: the viewer alone, as plain files that any web host can serve. It shows the example and the .place files a visitor opens; it never builds anything.
// Run: node tools/make-site.mjs [--app <address where the desktop app can be downloaded>]      The result is site/. Nothing is uploaded. See docs/website.md.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), WEB = path.join(root, 'web'), OUT = path.join(root, 'site'), i = process.argv.indexOf('--app'), app = i < 0 ? '' : process.argv[i + 1] || ''; if (app && !/^https:\/\/[^\s"'<>]+$/.test(app)) throw new Error('The address of the app must begin with https://');
const LEFT_OUT = new Set(['ai.bin', 'src/tools']); // only for checking the recognition by hand, in the desktop app
const all = []; { const walk = at => { for (const f of fs.readdirSync(path.join(WEB, at), { withFileTypes: true })) { const n = at ? `${at}/${f.name}` : f.name; if (LEFT_OUT.has(n) || f.name.startsWith('.')) continue; if (f.isDirectory()) walk(n); else all.push(n); } }; walk(''); }
for (const n of ['place.json', 'details.json', 'ground.bin', 'surface.bin', 'aerial.jpg', 'far.bin', 'far.jpg', 'far.json', 'skyline.json', 'cars.json']) if (!all.includes(n)) throw new Error(`The example place is not complete: web/${n} is missing. See README.md for how to make it.`);
fs.rmSync(OUT, { recursive: true, force: true }); let total = 0; for (const n of all) { const to = path.join(OUT, n), size = fs.statSync(path.join(WEB, n)).size; if (size > 25 * 1024 * 1024) throw new Error(`${n} is larger than the 25 MB that free hosts allow`); total += size; fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(WEB, n), to); }
{ const f = path.join(OUT, 'index.html'), t = fs.readFileSync(f, 'utf8'), n = t.replace('<meta name="get-app" content="">', `<meta name="get-app" content="${app}">`).replace('</title>', '</title>\n<meta name="description" content="Real locations rebuilt in 3D from open map and laser data, to look at in the browser.">'); if (n === t) throw new Error('web/index.html has changed'); fs.writeFileSync(f, n); }

// The page may talk to the map services of the Earth view and to nobody else
const hosts = new Set(['https://tiles.openfreemap.org']), look = v => { if (v && typeof v === 'object') for (const k in v) { if (k === 'url' && typeof v[k] === 'string') hosts.add(new URL(v[k].replace(/[{}]/g, '')).origin); else look(v[k]); } }; look(JSON.parse(fs.readFileSync(path.join(WEB, 'earth/sources.json'), 'utf8')));
const maps = [...hosts].sort().join(' '), rules = `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; worker-src 'self'; connect-src 'self' blob: data: ${maps}; img-src 'self' data: blob: ${maps}; object-src 'none'; frame-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`;
fs.writeFileSync(path.join(OUT, '_headers'), `/*
  Content-Security-Policy: ${rules}
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Cache-Control: no-cache
/textures/*
  ! Cache-Control
  Cache-Control: public, max-age=604800
/coverage/*
  ! Cache-Control
  Cache-Control: public, max-age=86400
`);
const longest = Math.max(...fs.readFileSync(path.join(OUT, '_headers'), 'utf8').split('\n').map(l => l.length)); if (longest > 2000) throw new Error(`A line of _headers has ${longest} characters, more than the 2,000 that some web hosts read`);
console.log(`site/: ${all.length + 1} files, ${(total / 1e6).toFixed(1)} MB, ${hosts.size} map services${app ? `, the app at ${app}` : '. No address for the app was given, so the page only says that it exists'}`);
