// Finds newer builds of this app in the folders next to its own, such as dist/0.9.8/win-unpacked beside dist/0.9.7/win-unpacked. Looks at this computer only, never online.
const path = require('node:path'), fs = require('node:fs');

const NUMBER = /^\d+\.\d+\.\d+$/;
const newer = (a, b) => { const p = a.split('.').map(Number), q = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (p[i] !== q[i]) return p[i] > q[i]; return false; };

// exe: the program that runs now. A build is named by its folder, and complete once its program and its packed code are there.
function buildsBeside(exe) {
  const own = path.dirname(exe), root = path.dirname(path.dirname(own)); if (path.basename(own) !== 'win-unpacked' || !NUMBER.test(path.basename(path.dirname(own)))) return [];
  return fs.readdirSync(root).filter(v => NUMBER.test(v)).map(v => ({ version: v, exe: path.join(root, v, 'win-unpacked', path.basename(exe)) })).filter(b => fs.existsSync(b.exe) && fs.existsSync(path.join(path.dirname(b.exe), 'resources', 'web', 'index.html')) && fs.existsSync(path.join(path.dirname(b.exe), 'resources', 'app.asar')));
}
function newestBeside(exe, version) {
  try { return buildsBeside(exe).filter(b => newer(b.version, version)).sort((a, b) => newer(a.version, b.version) ? -1 : 1)[0] || null; } catch { return null; }
}
// Only a build from those folders may take over from this one
function siblingOf(exe, other) { try { return buildsBeside(exe).find(b => path.resolve(b.exe).toLowerCase() === path.resolve(String(other)).toLowerCase() && path.resolve(exe).toLowerCase() !== path.resolve(b.exe).toLowerCase()) || null; } catch { return null; } }

module.exports = { newer, newestBeside, siblingOf };
