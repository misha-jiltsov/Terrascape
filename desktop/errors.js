// Unexpected errors in the main process go into a file, not into a window in front of the user. Only a start that fails is told, because nothing else would be seen then.
const fs = require('node:fs'), path = require('node:path');
const LIMIT = 200000;
// file(): where to write. failed(error): called for an error before started() was called
function catchErrors({ file, failed }) {
  let running = false; for (const s of [process.stdout, process.stderr]) s?.on?.('error', () => {}); // whoever was reading the output has gone: nothing is lost
  const write = e => { try { const f = file(); fs.mkdirSync(path.dirname(f), { recursive: true }); if ((fs.statSync(f, { throwIfNoEntry: false })?.size || 0) > LIMIT) fs.renameSync(f, f + '.old'); fs.appendFileSync(f, `${new Date().toISOString()} ${e?.stack || e}\n`); } catch { /* nowhere to write */ } };
  const take = e => { if (e?.code === 'EPIPE') return; write(e); if (!running) failed?.(e); }; process.on('uncaughtException', take); process.on('unhandledRejection', take);
  return { started() { running = true; }, write };
}
module.exports = { catchErrors };
