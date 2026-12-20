// Automatic updates. Off until update-config.json names the web address (the "feed") where new installers are put.
// Nothing is downloaded or installed unless the user presses the button.
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

function readFeed() {
  try {
    const file = app.isPackaged ? path.join(process.resourcesPath, 'update-config.json') : path.join(__dirname, 'update-config.json');
    const url = new URL(JSON.parse(fs.readFileSync(file, 'utf8')).feed);
    const local = ['localhost', '127.0.0.1'].includes(url.hostname);
    return url.protocol === 'https:' || (local && url.protocol === 'http:') ? url.toString() : null; // plain http only for testing on this computer
  } catch { return null; }
}

// Each call answers { state, version?, message? }. States: off, current, available, ready, error.
function createUpdates(report) {
  const feed = readFeed();
  if (!feed || !app.isPackaged) {
    const off = async () => ({ state: 'off', message: feed ? 'Updates only work in the installed app.' : 'Updates are not configured yet.' });
    return { check: off, download: off, install: off };
  }
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.logger = null;
  autoUpdater.setFeedURL({ provider: 'generic', url: feed });
  autoUpdater.on('download-progress', p => report(Math.round(p.percent)));
  autoUpdater.on('error', () => { /* also thrown by the calls below, which report it */ });
  const tryTo = work => async () => { try { return await work(); } catch (e) { return { state: 'error', message: String(e.message || e).split('\n')[0].slice(0, 200) }; } };
  let found = false, ready = false;
  return {
    check: tryTo(async () => { const r = await autoUpdater.checkForUpdates(); found = !!r?.isUpdateAvailable; return found ? { state: 'available', version: r.updateInfo.version } : { state: 'current', version: app.getVersion() }; }),
    download: tryTo(async () => { if (!found) return { state: 'error', message: 'Check for updates first.' }; await autoUpdater.downloadUpdate(); ready = true; return { state: 'ready' }; }),
    install: tryTo(async () => { if (!ready) return { state: 'error', message: 'Download the update first.' }; setImmediate(() => autoUpdater.quitAndInstall(true, true)); return { state: 'ready' }; }),
  };
}
module.exports = { createUpdates };
