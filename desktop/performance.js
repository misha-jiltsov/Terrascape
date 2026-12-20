// Memory and processor use of this app, and of the graphics chip where a trustworthy reading exists (NVIDIA only, from the tool in its driver).
const { app } = require('electron');
const { execFile } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');

let gpu = null, asked = 0, missing = process.platform !== 'win32';
function readGpu() {
  if (missing || Date.now() - asked < 2000) return;
  asked = Date.now();
  // A fixed path and fixed arguments: nothing from the page reaches this command.
  const tool = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'nvidia-smi.exe');
  execFile(tool, ['--query-gpu=utilization.gpu,memory.used,memory.total', '--format=csv,noheader,nounits'], { timeout: 3000, windowsHide: true }, (error, text) => {
    if (error) { gpu = null; if (error.code === 'ENOENT') missing = true; return; }
    const [use, used, total] = text.trim().split('\n')[0].split(',').map(Number);
    gpu = [use, used, total].every(Number.isFinite) ? { use, used, total } : null;
  });
}

// cpu: percent of the whole processor since the last reading. memory: bytes in use by all parts of the app.
function readPerformance() {
  readGpu();
  const parts = app.getAppMetrics(), add = f => parts.reduce((sum, p) => sum + (f(p) || 0), 0);
  return {
    cpu: add(p => p.cpu.percentCPUUsage),
    memory: (add(p => p.memory.privateBytes) || add(p => p.memory.workingSetSize)) * 1024, // private: not counting libraries shared between the parts
    totalMemory: os.totalmem(), freeMemory: os.freemem(), cores: os.cpus().length, gpu,
  };
}
module.exports = { readPerformance };
