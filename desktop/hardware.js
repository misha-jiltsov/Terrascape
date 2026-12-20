// What this computer has, read once from Windows: processor, memory, graphics chips with their memory, and the kind of disk. Nothing is sent anywhere.
const { app } = require('electron');
const { execFile } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');

const system = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
const ask = (file, args, timeout) => new Promise(done => execFile(file, args, { timeout, windowsHide: true, maxBuffer: 4e6 }, (error, text) => done(error ? '' : text)));
let known = null;

async function read() {
  const out = { cores: os.cpus().length, processor: os.cpus()[0]?.model.trim() || '', ram: os.totalmem(), gpus: [], disk: '' };
  if (process.platform !== 'win32') return out;
  // The list of graphics drivers holds the exact size of their memory. Reading it needs no special rights.
  const text = await ask(path.join(system, 'reg.exe'), ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}', '/s', '/f', 'HardwareInformation.qwMemorySize', '/v'], 4000);
  for (const part of text.split(/\r?\n(?=HKEY)/)) {
    const key = part.match(/^\s*(HKEY\S.*?)\s*$/m)?.[1], size = part.match(/qwMemorySize\s+REG_QWORD\s+(0x[0-9a-f]+)/i)?.[1]; if (!key || !size) continue;
    const name = (await ask(path.join(system, 'reg.exe'), ['query', key, '/v', 'DriverDesc'], 4000)).match(/DriverDesc\s+REG_SZ\s+(.+?)\s*$/m)?.[1]; if (name) out.gpus.push({ name, memory: Number(size) });
  }
  return out;
}
// The kind of disk takes a second or two to find out, so it is asked for on its own.
let disk = null;
function readDisk() {
  const letter = app.getPath('userData').match(/^([A-Za-z]):/)?.[1]; if (process.platform !== 'win32' || !letter) return Promise.resolve('');
  return disk ||= ask(path.join(system, 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', `$d=Get-Partition -DriveLetter ${letter}|Get-Disk|Get-PhysicalDisk;"$($d.MediaType) $($d.BusType)"`], 15000).then(t => t.trim());
}
module.exports = { readHardware: () => known ||= read(), readDisk };
