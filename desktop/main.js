// Terrascape desktop app: shows the same viewer as the web version in its own window, with no web server. The 3D place works without internet; the Earth view streams its maps.
const { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, session, shell } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { catchErrors } = require('./errors.js');
const errors = catchErrors({ file: () => path.join(app.getPath('userData'), 'errors.log'), failed: e => { dialog.showErrorBox('Terrascape could not start', String(e?.message || e)); app.exit(1); } });
const { createUpdates } = require('./updates.js');
const { readPerformance } = require('./performance.js');
const { readDisk, readHardware } = require('./hardware');
const { createTiles } = require('./tiles.js');
const { createBuilder, ID } = require('./builder.js');
const { createPhotos } = require('./photos.js');
const { newestBeside, siblingOf } = require('./versions.js');

const WEB = app.isPackaged ? path.join(process.resourcesPath, 'web') : path.join(__dirname, '..', 'web');
const HOME = 'app://place/index.html';

// Set here because Windows can be configured to report the wrong type for .js, which would stop the viewer loading.
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.bin': 'application/octet-stream',
};
const POLICY = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; frame-src 'none'";

app.commandLine.appendSwitch('force_high_performance_gpu'); // laptops with two graphics chips use the faster one
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

// The scripts that build places: beside the app's own files when installed, in the project folder while developing
const PIPELINE = app.isPackaged ? path.join(__dirname, 'pipeline', 'worker.mjs') : path.join(__dirname, '..', 'pipeline', 'worker.mjs');

let tiles = null, builder = null, photos = null;
async function serve(request) {
  const url = new URL(request.url);
  if (url.host === 'place' && url.pathname.startsWith('/tiles/')) return tiles.tile(url);
  if (url.host === 'place' && url.pathname.startsWith('/buildings/')) return tiles.buildings(url);
  if (url.host === 'place' && url.pathname === '/search') return tiles.find(url);
  if (url.host === 'place' && url.pathname === '/where') return tiles.where(url);
  // Places the user built are served from their own folder: /places/<id>/<file>, with land in /land and /tiles
  let file, root = WEB, name = url.pathname; const own = name.match(/^\/places\/([^/]+)\/((?:land\/|town\/)?(?:tiles\/\d+-\d+-\d+|[a-z]+(?:-[a-z]+)?)\.(?:bin|json|jpg))$/);
  if (own) { if (!ID.test(own[1])) return new Response('Not allowed', { status: 403 }); root = path.join(builder.places, own[1]); name = '/' + own[2]; }
  try { file = path.resolve(root, '.' + decodeURIComponent(name)); } catch { return new Response('Bad request', { status: 400 }); }
  const inside = path.relative(root, file);
  if (url.host !== 'place' || !inside || inside.startsWith('..') || path.isAbsolute(inside)) return new Response('Not allowed', { status: 403 });
  try {
    const found = await net.fetch(pathToFileURL(file).toString());
    return new Response(found.body, {
      status: found.status,
      headers: { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Security-Policy': POLICY },
    });
  } catch { return new Response('Not found', { status: 404 }); }
}

function openOutside(url) {
  if (/^https?:\/\//i.test(url)) shell.openExternal(url);
}

let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 1024, minHeight: 640,
    title: `Terrascape ${app.getVersion()}`, backgroundColor: '#0a0a0b', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.js') },
  });
  win.on('page-title-updated', event => event.preventDefault());
  win.on('closed', () => { win = null; });

  // Links such as the OpenStreetMap credit open in the normal browser; the app window never leaves the viewer.
  win.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', event => {
    if (event.url.startsWith('app://place/')) return;
    event.preventDefault();
    openOutside(event.url);
  });

  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.isAutoRepeat) return;
    if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); event.preventDefault(); }
    if (input.key === 'F12' && !app.isPackaged) { win.webContents.toggleDevTools(); event.preventDefault(); }
  });

  win.loadURL(HOME);
}

// Requests from the viewer. Only our own page may make them.
function answer(name, work) {
  ipcMain.handle(name, (event, ...args) => {
    if (!event.senderFrame?.url.startsWith('app://place/')) throw new Error('Not allowed');
    return work(...args);
  });
}
function setUpRequests() {
  const updates = createUpdates(percent => win?.webContents.send('update:progress', percent));
  answer('version', () => app.getVersion());
  answer('version:newer', () => newestBeside(process.execPath, app.getVersion())?.version || null);
  answer('version:open', () => { const b = newestBeside(process.execPath, app.getVersion()); if (b && !builder.busy()) switchTo(b); return !!b && !builder.busy(); });
  answer('performance', readPerformance);
  answer('machine', readHardware);
  answer('disk', readDisk);
  answer('update:check', updates.check);
  answer('update:download', updates.download);
  answer('update:install', updates.install);

  answer('cache:info', tiles.info);
  answer('cache:limit', tiles.setLimit);
  answer('cache:clear', tiles.clear);

  answer('places:list', builder.list);
  answer('places:details', builder.details);
  answer('places:remove', builder.remove);
  answer('places:rename', builder.rename);
  answer('places:put', builder.put);
  answer('places:hardware', builder.hardware);
  answer('build:plan', builder.plan);
  answer('build:start', builder.build);
  answer('build:again', builder.rebuild);
  answer('build:unqueue', builder.unqueue);
  answer('build:cancel', builder.cancel);
  answer('build:cancel-plan', builder.cancelPlan);
  answer('build:status', builder.status);
  answer('photos:state', photos.state);
  answer('photos:key', photos.setKey);
  answer('photos:start', photos.start);
  answer('photos:cancel', photos.cancel);
  answer('photos:estimate', photos.estimate);
  answer('photos:reader', photos.setReader);
  answer('photos:reader-stop', photos.cancelReader);

  // The user's answers from "Check the AI by hand".
  const file = path.join(app.getPath('userData'), 'hand-check.json');
  answer('handcheck:load', async () => { try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return null; } });
  answer('handcheck:save', async data => {
    const text = JSON.stringify(data, null, 1);
    if (text.length > 1e6) throw new Error('Too large');
    await fs.writeFile(file + '.new', text); await fs.rename(file + '.new', file); // never leaves a half-written file
    return file;
  });
}

// Closes this build and opens another one
function switchTo(build) { app.relaunch({ execPath: build.exe, args: [] }); app.quit(); }

if (!app.requestSingleInstanceLock({ exe: process.execPath })) {
  app.quit();
} else {
  app.on('second-instance', (_event, _argv, _folder, other) => {
    if (!win) return;
    // Somebody opened another build while this one runs: that is the one they want, unless a place is being built here
    const build = siblingOf(process.execPath, other?.exe); if (build && !builder?.busy()) { switchTo(build); return; }
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    session.defaultSession.setPermissionRequestHandler((_contents, permission, answer) => answer(permission === 'pointerLock'));
    tiles = createTiles({ session: session.fromPartition('tiles', { cache: false }), folder: path.join(app.getPath('userData'), 'tile-cache'), web: WEB });
    builder = createBuilder({ folder: app.getPath('userData'), web: WEB, script: PIPELINE, send: message => win?.webContents.send('build', message) });
    app.on('before-quit', () => { tiles.save(); builder.stop(); photos.stop(); });
    photos = createPhotos({ folder: app.getPath('userData'), root: app.isPackaged ? process.resourcesPath : path.join(__dirname, '..'), places: builder.places, ID, building: builder.busy, send: message => win?.webContents.send('build', message) });
    protocol.handle('app', serve);
    setUpRequests();
    createWindow();
    errors.started();
  });
}
