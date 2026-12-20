// Terrascape: loads the data, builds the scene, then puts the studio around it.
import { clamp, pause } from './core/util.js';
import { log, startTask, watchErrors } from './core/log.js';
import { loadPlace } from './data/place.js';
import { createStore, isView } from './state/store.js';
import * as THREE from '../three.module.js';
import { setRegion } from './render/surfaces.js';
import { createSettings, startLight } from './state/settings.js';
import { createStage } from './render/stage.js';
import { shadowFactor, shadowHook } from './render/realistic.js';
import { U } from './render/materials.js';
import { createSolids } from './data/solids.js';
import { createHud } from './ui/hud.js';
import { createCamera, VIEWS } from './render/camera.js';
import { createViewer } from './render/viewer.js';
import { createSecondary } from './render/secondary.js';
import { createCatalogue, createSelection } from './render/selection.js';
import { addScan, addGround } from './scene/terrain.js';
import { addFarCity } from './scene/farCity.js';
import { addBuildings, addManyBuildings } from './scene/buildings.js';
import { addBridges, addLand } from './scene/land.js';
import { S } from './data/streets.js';
import { DETAILS_NOW } from './data/provenance.js';
import { findings } from './data/check.js';
import { finishRules } from './rules/finish.js';
import { addCanopies } from './scene/canopies.js';
import { decksOf } from './data/land.js';
import { addRiverWalls } from './scene/riverside.js';
import { addForest } from './scene/forest.js';
import { addTrees } from './scene/trees.js';
import { closeTrees } from './scene/closeTrees.js';
import { addStreets, streetJob } from './scene/streets.js';
import { addCars } from './scene/cars.js';
import { loadPlayShapes } from './scene/playShapes.js';
import { loadCarShapes } from './scene/carShapes.js';
import { addShrubs } from './scene/shrubs.js';
import { addHedges } from './scene/hedges.js';
import { addRailings } from './scene/railings.js';
import { addGrass, addMeadow } from './scene/grass.js';
import { lookOf } from './scene/styles.js';
import { addSky } from './scene/sky.js';
import { createHorizon } from './scene/horizon.js';
import { createStreaming, landWorkers } from './stream/index.js';
import { shrink } from './stream/textures.js';
import { createQuality } from './perf/quality.js';
import { budgetOf, readHardware } from './perf/hardware.js';
import { createMonitor } from './perf/monitor.js';
import { h, $, item } from './ui/dom.js';
import { createWorkspace, WORKSPACES } from './ui/workspace.js';
import { createViewports } from './ui/viewports.js';
import { createToolbar } from './ui/toolbar.js';
import { createProject } from './ui/project.js';
import { createPhoto } from './ui/photo.js';
import { createScenePanel } from './ui/panels/scene.js';
import { createSourcesPanel } from './ui/panels/sources.js';
import { knowPhotos } from './data/credits.js';
import { createPropertiesPanel, createLegend } from './ui/panels/properties.js';
import { createConsolePanel } from './ui/panels/console.js';
import { createPerformancePanel } from './ui/panels/performance.js';
import { createTasksPanel } from './ui/panels/tasks.js';
import { createLayersPanel, createLayerPanel } from './ui/panels/earth.js';
import { createCoverageLegend, createDataHerePanel } from './ui/panels/coverage.js';
import { createEarth, loadEarth } from './earth/index.js';
import { createSearch } from './earth/search.js';
import { createSelect } from './earth/select.js';
import { createBuilds } from './state/builds.js';
import { appLink, createShelf } from './state/shelf.js';
import { createShare } from './state/share.js';
import { createExport } from './ui/exporting.js';
import { createImport } from './ui/importing.js';
import { createPicks } from './earth/picks.js';
import { createRegenerate } from './ui/regenerate.js';
import { createHelp } from './ui/help.js';
import { createBuildPanel } from './ui/panels/build.js';

// The place that was open last may be damaged. Without a way out, every next start would end here too.
function cannotStart(why) {
  const store = createStore(), other = store.get('place') !== 'alamo', button = (text, go) => h('button', { type: 'button', class: 'small', onclick: go }, text);
  $('load').classList.remove('over'); $('load').replaceChildren(h('div', {}, h('p', {}, other ? 'This place could not be opened.' : 'Terrascape could not start.'), h('p', {}, h('small', {}, why)), h('div', { class: 'buttons' }, button('Try again', () => location.reload()), other ? button('Open Alamo Square', () => { store.set('place', 'alamo'); store.set('camera', null); store.save(); location.reload(); }) : null)));
}
const query = new URLSearchParams(location.search), errors = window.placeErrors = []; watchErrors(errors);
for (const k of ['error', 'unhandledrejection']) addEventListener(k, () => { if (!window.place?.ready) cannotStart(errors.at(-1).split('\n')[0].replace(/^(Uncaught )?(Error: )?/, '')); });
// Coming from another place: the last picture of the globe stays up instead of a black page
const arrival = (() => { try { const a = JSON.parse(sessionStorage.getItem('arrive')); sessionStorage.removeItem('arrive'); return a; } catch { return null; } })();
if (arrival?.picture?.startsWith('data:image/jpeg')) { const p = new Image(), r = arrival.rect; p.src = arrival.picture; Object.assign(p.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); $('load').before(h('div', { id: 'arrive' }, p)); $('load').classList.add('over'); }
// One step of starting up: shown on the loading screen, and kept in the Tasks panel with the time it took.
const step = async (name, work) => {
  $('load').textContent = name + '…'; await pause(); const t = startTask(name);
  try { const r = await work(); t.done(); return r; } catch (e) { t.fail(e); cannotStart(e.message); throw e; }
};

// ---------- the place
const store = createStore(), canvas = $('c');
const earthData = await step('Loading names and borders', loadEarth), shelf = createShelf(), places = await shelf.list().catch(e => { log(e.message, 'warning', 'Places'); return []; }), site = !window.desktop; // site: the website, which shows places and never builds any
document.body.classList.toggle('site', site);
knowPhotos(earthData.sources.imagery);
if (store.get('place') !== 'alamo' && !places.some(p => p.id === store.get('place'))) { log('The last place is no longer there. Alamo Square is shown instead.', 'warning'); store.set('place', 'alamo'); store.set('camera', null); }
const place = await step('Loading the place', () => loadPlace(store.get('place'))), { D, cars } = place, stage = createStage(canvas), { gl } = stage, wide = place.kind === 'land';
// Workers prepare pieces of the place in the background: some for the land, and one that knows the houses and forests of a wide place
const stream = createStreaming(), lines = [place.land, place.town?.land, place.ring].filter(Boolean).map(l => ({ path: l.path, sea: place.about.sea, bed: l.bed })), pool = stream.pool(wide || place.town ? landWorkers(stream.cores) : 1, { do: 'land', lands: lines }), things = wide ? stream.pool(1, { do: 'place', bed: place.land.bed && { at: place.land.bed.at, even: place.land.bed.even || place.land.bed.raw }, hard: (place.streetPlan?.flats || []).filter(f => !f.pit && f.k !== S.grass && f.k !== S.earth).map(f => f.outer || f.p), paved: place.streets?.settled(), shops: (place.shops?.houses || []).map(i => [i, D.houses[i].shops, D.houses[i].walls]), sides: D.houses.flatMap((h, i) => h.homes ? [[i, h.homes]] : []), id: place.id, about: place.about, lands: lookOf(place.about) }) : null, townThings = place.town ? stream.pool(1, { do: 'place', id: place.town.id, about: place.town.about, lands: lookOf(place.about) }) : null;
const early = l => { gl.compile(l.sample, eye, stage.scene); pool.started.then(() => l.early(), () => {}); return l; };
for (const p of stream.pools) p.started.catch(e => log(e.message, 'error', 'Loading'));
// A place from a laser scan is drawn whole; land over many kilometres is drawn in tiles that come and go as the viewer moves.
const sky = addSky(stage, place.about); sky.put(startLight(store, query));
// The graphics driver turns each new kind of surface into a program on its own threads, while the next step is worked on
const eye = new THREE.PerspectiveCamera(), prepare = r => { gl.compile(stage.scene, eye); return r; };
const scan = wide ? null : prepare(addScan(stage, place));
const town = place.town, far = wide ? { blocks: 0 } : town ? { blocks: 0, materials: [] } : await step('Placing the skyline', () => prepare(addFarCity(stage, place)));
const terrain = wide ? { textures: [] } : await step('Painting streets and grass', () => prepare(addGround(stage, place))), ring = place.ring ? early(addLand(stage, place.ring, { layer: wide ? 'terrain' : 'city', far: true, stream, pool })) : null, land = wide ? early(addLand(stage, place.land, { around: place.ring, mask: place.mask, stream, pool })) : null, townLand = town ? early(addLand(stage, town.land, { layer: 'city', through: !!place.wet, around: place.ring, stream, pool })) : null, lands = [land, townLand, ring].filter(Boolean);
stage.closeTrees = closeTrees(stage);
const buildings = await step('Rebuilding the houses', () => wide ? addManyBuildings(stage, place, { stream, pool: things }) : prepare(addBuildings(stage, place))), forest = wide ? addForest(stage, place, { stream, pool: things }) : null;
const group = () => { const g = new THREE.Group(); stage.layers.city.add(g); return g; }, around = town ? [addManyBuildings(stage, town, { stream, pool: townThings, into: group() }), addForest(stage, town, { stream, pool: townThings, into: group() })] : []; // the city around a place from a laser scan, or around two such places that became one
if (town && !wide) { addBridges(stage, place.decks); addRiverWalls(stage, place); }
if (wide) addBridges(stage, place.decks ||= decksOf(place));
addCanopies(stage, place); if (place.streets) { finishRules(place, wide ? await things.started.then(() => things.run({ do: 'trunks' })) : undefined); /* the worker has to know the place first */ await loadPlayShapes(); }
const streets = place.streets ? prepare(addStreets(stage, place, { stream, pool: stream.pool(1, streetJob(place)) })) : null;
const trees = wide ? forest : await step(`Growing ${D.trees.length.toLocaleString()} trees`, () => addTrees(stage, place)), parked = addCars(stage, place, await loadCarShapes(), wide ? 650 : 1e9), grass = wide ? addMeadow(stage, place) : addGrass(stage, place, terrain.lawn);
if (place.notCars) log(`${place.notCars.toLocaleString('en')} things beside the road look like no car in the scan, and are left out`);
const shrubs = wide ? null : addShrubs(stage, place), hedges = place.streetPlan && streets ? addHedges(stage, place, place.streetPlan.fences) : null, railings = place.streetPlan && streets ? addRailings(stage, place, place.streetPlan.fences) : null; if (shrubs) log(`${shrubs.count.toLocaleString('en')} bushes made up on the beds of the park`);
sky.lights(wide ? [] : [scan.plainMaterial, far.plainMaterial].filter(Boolean), buildings.litMaterial);
if (land && streets) { const step = streets.update; streets.update = (...a) => { step(...a); land.shared.under.value = stage.layers.streets.visible ? streets.under : 0; }; }
for (const l of lands) l.onError = e => log(e.message, 'warning', 'Land'); for (const t of [...(wide ? [buildings, forest] : around), ...(streets ? [streets] : [])]) { t.onError = e => log(e.message, 'warning', t.name); t.onChange = () => viewer.refresh(); } if (forest) { forest.onReach = v => { for (const l of lands) l.shared.treeReach.value = v; }; forest.onReach(forest.reach); }

// ---------- looking at it
const solids = createSolids(place, k => stage.layers[k].visible), camera = createCamera(canvas, place, solids); camera.how = { ...camera.how, ...store.get('walking') }; camera.active = () => earth?.mode === 'place';
const viewer = createViewer({ stage, camera, sky, place, movable: [trees, stage.closeTrees, ...[shrubs, hedges, railings].filter(Boolean), parked, buildings, ...around, ...(wide ? [grass] : []), ...(streets ? [streets] : [])], lands, stream, horizon: wide ? createHorizon(place) : null }), secondary = createSecondary({ stage, camera, sky, place, buildings, land: land || ring });
setRegion(place.streets?.land || (place.about.imagery === 'dutch' ? 'nl' : 'eu'), place.about.lat);
stage.closeTrees.onChange = () => viewer.refresh();
const catalogue = createCatalogue(place), selection = createSelection(stage, place, catalogue), settings = createSettings({ store, stage, viewer, secondary, buildings, trees, sky, query });
const context = gl.getContext(), info = context.getExtension('WEBGL_debug_renderer_info'), gpuName = info ? context.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
let movedAt = 0, lastSeen = ''; // when the view last changed
let properties = null, earth = null, unready = 1; // unready: the 3D place is not ready for the flight down, so its first picture would be slow
const hardware = await readHardware(gl, gpuName), light = q => { viewer.near = q.near; for (const l of lands) l.error = q.error; if (wide) { buildings.reach = q.houses; forest.reach = q.forest; forest.thick = q.plants; } if (town) { around[0].reach = q.houses; around[1].reach = q.forest; around[1].thick = q.plants; } viewer.refresh(); };
// sun shadows: the size the quality preset chose, larger in the realistic look (render/realistic.js), with soft edges there
let baseShadow = 0; const shadows = () => { if (!baseShadow) return; const [f, top] = shadowFactor(), most = hardware.separate ? top : Math.min(top, 4096) /* a chip that shares the computer's memory never gets High's 8192 */, size = Math.min(baseShadow * f, gl.capabilities.maxTextureSize, Math.max(baseShadow, most)); sky.sun.shadow.radius = f > 1 ? 1.8 : 1; sky.sun.shadow.mapSize.set(size, size); sky.sun.shadow.map?.dispose(); sky.sun.shadow.map = null; gl.shadowMap.needsUpdate = true; };
shadowHook(() => { shadows(); viewer.refresh(); });
const quality = createQuality({
  context, hardware, manual: store.data.manual, light, streaming: () => stream.queue > 0 || !!camera.fly, still: () => performance.now() - movedAt > 1000,
  apply: q => {
    baseShadow = q.shadow; shadows();
    grass.setGrass(q.grass, q.grassSize); light(q); U.cityWindows.value = q.city; earth?.detail(quality.preset); settings.preset(q); viewer.refresh(); unready = performance.now(); measure();
  },
  resize: r => { gl.setPixelRatio(r); gl.setSize(innerWidth, innerHeight, false); },
  onChange: () => { properties?.refresh(); },
});
// A driver update or a crash of the graphics chip takes everything that was handed to it. Pieces keep no second copy, so the page starts again where it was.
canvas.addEventListener('webglcontextlost', () => log('The graphics chip was reset. The view starts again.', 'warning', 'Viewer')); canvas.addEventListener('webglcontextrestored', () => location.reload());
const setQuality = mode => { store.data.byHand = {}; store.set('quality', mode); quality.set(mode); };
const setManual = (k, v) => { quality.setManual(k, v); store.touch(); };
// Graphics memory: what the whole place needs at all times is measured, the rest of the budget is for pieces that come and go
const measure = () => { stream.fixed = monitor ? monitor.memory().fixed : 0; };
const setMemory = (mb, save = true) => { if (save) store.set('memory', mb); const b = budgetOf(hardware); stream.budget = mb ? mb * 2 ** 20 : b.bytes; quality.decide(`Graphics memory: up to ${(stream.budget / 2 ** 20).toFixed(0)} MB`, mb ? 'chosen by hand' : b.why, 'memory'); };
stream.onDecision = (what, why) => quality.decide(what, why, 'memory'); stream.onPressure = () => viewer.resort(); quality.onDecision = d => log(`${d.what}. Why: ${d.why}`, 'info', d.kind === 'memory' ? 'Memory' : 'Quality');
// The driver knows how much memory all programs use. When little is left for others, the budget shrinks.
const spare = async () => { if (store.get('memory') || !window.desktop?.performance) return; const p = await desktop.performance().catch(() => null), most = budgetOf(hardware).bytes; if (!p) return; const left = hardware.separate && p.gpu ? (p.gpu.total - p.gpu.used) * 2 ** 20 : hardware.separate ? 1e12 : p.freeMemory; if (left < 4e8 && stream.budget > 3.5e8) { stream.budget = Math.max(3e8, Math.min(stream.budget, stream.used) * .85); quality.decide(`Graphics memory: up to ${(stream.budget / 2 ** 20).toFixed(0)} MB`, `only ${(left / 2 ** 20).toFixed(0)} MB are left for all programs`, 'memory'); } else if (left > 1.5e9 && stream.budget < most * .99) { stream.budget = Math.min(most, stream.budget * 1.3); quality.decide(`Graphics memory: up to ${(stream.budget / 2 ** 20).toFixed(0)} MB`, 'other programs have let go of memory', 'memory'); } };
let monitor = null; monitor = createMonitor(stage, quality, { globe: () => earth.globe.memory(), shadowSize: () => sky.sun.shadow.mapSize.x, textures: [...terrain.textures, ...grass.textures, ...lands.flatMap(l => l.textures), ...(forest ? forest.textures : [])], stream });
for (const l of lands) { const follow = () => { l.sunlight(sky.sunDir, () => viewer.refresh()); l.setPlain(.16 + .84 * clamp(sky.sun01.up / .25)); }; sky.onChange(follow); follow(); }

// ---------- the studio around it
const center = h('div', { id: 'center' }); document.body.append(center);
const frame = () => { if (selection.current) camera.go(selection.viewOf(selection.current, camera), true); };
const globeBox = h('div', { class: 'globebox', hidden: true }); center.append(globeBox);
// Opens another place: keeps a picture of the globe, starts the page again with the other place, and shows that picture until it is ready
const open = async r => {
  for (const [k, v] of Object.entries({ place: r.id, camera: null, secondCamera: 'follow', workspace: home, split: 0 })) store.data[k] = v; store.save();
  try { sessionStorage.setItem('arrive', JSON.stringify({ id: r.id, picture: capture().toDataURL('image/jpeg', .8), rect: viewports.main })); } catch { /* only the picture is missing then */ } location.reload(); await new Promise(() => {});
};
earth = createEarth({ stage, canvas, camera, viewer, place, places, open, store, box: globeBox, rect: () => viewports.main, data: earthData }); earth.detail(quality.preset);
const search = createSearch({ data: earthData.names, service: earthData.sources.search, regions: earth.regions, go: earth.go, goRegion: r => earth.visit(r) });
const select = createSelect({ earth, surface: canvas, box: globeBox, rect: () => viewports.main }), builds = createBuilds({ earth, shelf }), again = createRegenerate({ earth, builds, place, open }), share = createShare(), exporting = createExport({ earth, share, place, selection }), picks = earth.picks = createPicks({ earth, builds, again, place, box: globeBox, rect: () => viewports.main, exporting });
const importing = createImport({ earth, share, shelf, builds, place, open, changed: (r, isNew) => { earth.addRegion(r); if (!isNew) builds.renew(r.id); } });
// A place that was built while the map service was busy has no pavements and courts: they are asked for now
const oldMap = place.streets && (place.streets.details.v || 0) < DETAILS_NOW; if (!site && place.id !== 'alamo' && (!place.streets || oldMap)) builds.details(place.about, oldMap).then(ok => { if (ok) document.body.append(h('button', { class: 'came', onclick: () => open(place) }, oldMap ? 'Newer map details have arrived: schools, petrol stations, shops. Show them' : 'Pavements, courts and street lamps have arrived. Show them')); });
// The right button on the pin of a place
const pinMenu = h('div', { class: 'menu', popover: 'auto' }); document.body.append(pinMenu);
earth.onMenu = (r, x, y) => { const own = r.id !== 'alamo' && builds.possible, close = f => () => { pinMenu.hidePopover(); f(); }; pinMenu.replaceChildren(item('Fly there', close(() => earth.visit(r))), ...(own ? [item('Export…', close(() => exporting.show([r]))), item('Regenerate…', close(() => again.show([r])), { note: r.pipeline < r.latest ? 'outdated' : '' }), item('Rename', close(() => { picks.pick(r); picks.startRename(r.id); })), item(again.picked.has(r.id) ? 'Unselect' : 'Select', close(() => picks.pick(r, { more: true })), { note: again.picked.size ? `${again.picked.size} selected` : '' }), again.picked.size ? item('Regenerate the selected…', close(() => again.show(earth.regions.filter(q => q.id !== 'alamo' && again.picked.has(q.id))))) : null] : []).filter(Boolean)); pinMenu.style.left = Math.min(x, innerWidth - 260) + 'px'; pinMenu.style.top = Math.min(y, innerHeight - 160) + 'px'; pinMenu.showPopover(); };
// Choosing a workspace also chooses between the globe and the 3D place. A flight that ends in the other world brings its workspace along.
let home = store.get('workspace') === 'earth' ? 'inspect' : store.get('workspace');
const useWorkspace = k => { if (earth.busy) return toolbar.show(); if (k !== 'earth') home = k; else selection.select(null); workspace.use(k); earth.swap(k === 'earth' ? 'earth' : 'place'); };
earth.onSwap = to => workspace.use(to === 'earth' ? 'earth' : home);
const choose = (item, from) => { selection.select(item, from); frame(); };
const counts = wide ? {
  terrain: `${(D.half / 500).toFixed(1)} × ${(D.half / 500).toFixed(1)} km`, grass: 'near you', buildings: catalogue.buildings.length.toLocaleString(), trees: place.scan ? place.scan.trees.length.toLocaleString() : 'where satellites saw forest', ...(cars.length ? { cars: cars.length.toLocaleString() } : {}),
} : {
  terrain: `${D.half * 2} × ${D.half * 2} m${land ? `, then ${(place.ring.half / 500).toFixed(0)} km of land` : ''}`, grass: 'near you', ...(streets ? { streets: `${(streets.plan.km).toFixed(1)} km`, furniture: streets.plan.props.length.toLocaleString() } : {}), buildings: catalogue.buildings.length.toLocaleString(), trees: D.trees.length.toLocaleString(), cars: cars.length.toLocaleString(),
  city: town ? `${town.D.houses.length.toLocaleString()} buildings` : `${far.blocks.toLocaleString()} blocks`, skyline: `${catalogue.towers.filter(t => t.shown).length} towers`,
};
const buildPanel = createBuildPanel({ photos: earthData.sources.imagery, earth, select, builds, names: earthData.names, gpuName, memoryOf: e => [500 + 40 * e.cells, 1080 + 60 * e.cells, 1250 + 75 * e.cells], show: () => workspace.show('build'), visit: id => earth.visit(earth.regions.find(r => r.id === id)) });
properties = createPropertiesPanel({ place, selection, settings, quality: () => quality, setQuality, setManual, memory: () => store.get('memory'), setMemory: v => { setMemory(v); properties.refresh(); }, frame, catalogue, camera, saveWalking: () => store.set('walking', { ...camera.how }) });
const viewports = createViewports({ center, store, place, camera, selection, secondary, viewer, onViews: v => workspace.setViews(v) });
properties.only = 'place';
const dataHere = createDataHerePanel({ coverage: earth.coverage, earth, show: () => workspace.show('here') }); if (!site) earth.onSpot = dataHere.open; createCoverageLegend({ coverage: earth.coverage, earth, box: globeBox });
const panels = {
  scene: createScenePanel({ settings, catalogue, selection, counts, choose, city: place.id === 'alamo' ? 'downtown' : 'around it' }), layers: createLayersPanel({ earth, place, builds, again }), sources: createSourcesPanel({ place, satellite: earthData.sources.imagery.satellite }), properties, layer: createLayerPanel({ earth }), ...(site ? {} : { build: buildPanel, here: dataHere.panel }),
  console: createConsolePanel(), performance: createPerformancePanel({ monitor, quality, gpuName, canvas, earth, stream, hardware, place, camera, views: VIEWS }), tasks: createTasksPanel(),
};
const workspace = createWorkspace({ store, panels, center, onRect: r => viewports.layout(r) }); viewports.connect(workspace); center.append(createLegend({ settings, place }));
const capture = () => { draw(); const r = viewports.main, k = canvas.width / innerWidth, c = h('canvas'); c.width = Math.round(r.w * k); c.height = Math.round(r.h * k); c.getContext('2d').drawImage(canvas, r.x * k, r.y * k, c.width, c.height, 0, 0, c.width, c.height); return c; };
const project = createProject({ store, workspace, capture, place, camera, help: () => help.toggle(), photo: k => photo.take(k), exporting, importing });
const photo = createPhoto({ settings, viewer, camera, viewports, ready: () => { const ok = earth.mode === 'place' && !earth.busy && !camera.fly; if (!ok) log('A photo needs a place that is open in the 3D view.', 'warning'); return ok; } });
const toolbar = createToolbar({ workspace, split: () => viewer.split, settings, store, camera, quality: () => quality, setQuality, setSplit: viewports.setSplit, earth, search, useWorkspace, place, select, startSelect: buildPanel.start, chosen: () => workspace.show('build'), project });
// ---------- help: the card for newcomers, and the sheet of shortcuts
const toGlobe = then => { if (earth.mode !== 'earth') useWorkspace('earth'); setTimeout(then, earth.mode === 'earth' ? 0 : 450); };
const help = createHelp({ box: center, seen: store.get('welcomed') || query.has('clean') || query.has('view'), onSeen: () => store.set('welcomed', true), steps: [
  ...(place.kind === 'land' ? [] : [[`Walk through ${place.about.name}`, 'Click the view, then look with the mouse and walk with W A S D. Space jumps, Space twice flies, Esc frees the mouse.', () => { if (earth.mode === 'earth') useWorkspace(home); camera.go('street', true); }]]),
  ['Ask what is real', 'Colours show which shapes were measured, worked out or invented.', () => { if (earth.mode === 'earth') useWorkspace(home); settings.set('overlay', 'shape'); }],
  ['Find a place on Earth', 'Fly the globe, or type a name in the search field.', () => toGlobe(() => search.focus())],
  ...(window.desktop ? [['Build a place of your own', 'Draw a rectangle on the globe. The app fetches open data and builds it on this computer.', () => toGlobe(() => buildPanel.start('rect'))]] : [['Open a place file', 'Places are made in the desktop app and saved as small .place files. Open one here, or drop it on this page. It stays in this browser and is sent nowhere.', () => importing.ask()], ['Build a place of your own', `That needs the free desktop app for Windows: building takes open laser scans and maps, and the power of a whole computer. ${appLink() ? 'Click to get it.' : 'What it builds can be exported and opened here.'}`, () => { if (appLink()) window.open(appLink(), '_blank', 'noopener'); else importing.ask(); }]]),
] });

const hud = createHud(camera);

// ---------- choosing things in the 3D view: a press that did not turn into a drag
let press = null;
canvas.addEventListener('pointerdown', e => { press = e.button ? null : [e.clientX, e.clientY, performance.now()]; });
canvas.addEventListener('pointermove', e => { if (press && Math.hypot(e.clientX - press[0], e.clientY - press[1]) > 4) press = null; });
const rayAt = (x, y) => { const r = viewports.main, c = camera.cam, t = Math.tan(c.fov * Math.PI / 360); return camera.ahead().set(((x - r.x) / r.w * 2 - 1) * t * r.w / r.h, (1 - (y - r.y) / r.h * 2) * t, -1).normalize().applyQuaternion(c.quaternion); };
canvas.addEventListener('pointerup', e => { if (!press || performance.now() - press[2] > 600) return; press = null;
  const r = viewports.main, caught = camera.locked, [x, y] = caught ? [r.x + r.w / 2, r.y + r.h / 2] : [e.clientX, e.clientY], choose = () => selection.select(selection.pick(camera.pos, rayAt(x, y)), { x, y });
  // On foot and while flying, the first click hands the mouse to the view; from then on a click inspects what is at the cross.
  if (caught || camera.mode === 'free' || e.pointerType === 'touch' || earth.mode !== 'place') choose(); else camera.catchMouse().then(ok => { if (!ok) choose(); });
});
addEventListener('keydown', e => {
  if (e.key === 'F1') { e.preventDefault(); camera.freeMouse(); help.toggle(); return; } if (document.querySelector('.check,dialog[open]') || e.altKey) return; const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'checkbox' && e.target.type !== 'range';
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.code === 'KeyS' || e.code === 'KeyO')) { e.preventDefault(); if (!e.repeat) project[e.code === 'KeyS' ? 'save' : 'open'](); return; }
  if (!typing && !e.ctrlKey && !e.metaKey && !e.repeat) { const n = /^(Digit|Numpad)([1-5])$/.exec(e.code); if (n && !e.shiftKey) { useWorkspace(Object.keys(WORKSPACES)[n[2] - 1]); return; } if (e.code === 'KeyH') { workspace.setBare(!workspace.bare); return; } if (e.key === 'Escape' && workspace.bare) { workspace.setBare(false); return; } }
  if (e.code === 'Slash' && earth.mode === 'earth' && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) { e.preventDefault(); search.focus(); return; }
  if (earth.mode === 'earth' || e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || document.querySelector('.check,dialog[open]')) return;
  if (e.code === 'KeyF') frame(); else if (e.key === 'Escape' && !document.querySelector('.menu:popover-open')) selection.select(null);
});

// ---------- drawing
const draw = () => earth.draw(innerHeight);
const fit = () => { gl.setPixelRatio(quality.ratio()); gl.setSize(innerWidth, innerHeight, false); secondary.refresh(); }; addEventListener('resize', fit);
let last = performance.now(), beat = 0;
const tick = now => {
  requestAnimationFrame(tick); if (photo.busy) { last = now; return; } const gap = Math.max(0, now - last), dt = Math.min(.1, gap / 1000); last = now; quality.frame(gap, now); monitor.beginFrame(); monitor.frame(gap); U.time.value += dt;
  const ground = earth.showsPlace; if (ground) { camera.step(dt); selection.step(dt); } else camera.freeMouse(); hud.update(ground && earth.mode === 'place', viewports.main); workspace.step(dt); earth.step(dt); if (earth.mode === 'earth') select.draw();
  // Under the globe the 3D place is got ready unseen, so that the flight down does not stop for it. The shaders are made in the background first.
  if (ground) unready = now; else if (unready > 0 && now - unready > 300 && !earth.busy && !earth.control.flying) { unready = -1; gl.compileAsync(stage.scene, camera.cam).then(() => { if (unready < 0) unready = -2; }); } else if (unready === -2 && !earth.busy && !earth.control.flying && earth.rehearse(innerHeight)) unready = 0;
  { const k = JSON.stringify(camera.here()); if (k !== lastSeen) { lastSeen = k; movedAt = performance.now(); } } viewer.occlusion = !secondary.panes.camera; if (!ground) quality.hold(); quality.begin(); draw(); if (ground) { secondary.update(viewports.rects, now, quality.frameMs() > 20); secondary.show(viewports.rects, innerHeight); } quality.end(); if (ground) viewports.draw();
  if (beat % 4 === 0) toolbar.track();
  if (beat++ % 30 === 0) { earth.remember(); toolbar.status(monitor.stats(), camera.mode, camera.pos.y - place.ground(camera.pos.x, -camera.pos.z)); const v = camera.here(); if (earth.mode === 'place' && !earth.busy && !camera.fly && !query.has('view') && JSON.stringify(v) !== JSON.stringify(store.get('camera'))) store.set('camera', v); }
};

// The same handles the browser console and the tests use
const P = window.place = Object.assign(camera, {
  errors, facts: () => ({ steps: place.whole?.steps, mansards: place.laserBanded?.even, listed: place.uses?.listed, loose: place.check?.level?.loose, sameStone: place.check?.sameStone, passages: place.passages?.spots, left: place.passages?.left, shore: place.shore, terraces: place.levelled?.terraces, indoors: place.indoors, railed: place.check?.railed, overYards: place.check?.overYards, pits: place.check?.level?.pits, cut: place.passages?.cut, ways: place.passages?.ways, floodlights: place.streetPlan?.count?.floodlights }), benchGround: place.ground, benchHalf: place.HALF, streaming: () => stream.queue > 0, stream, hardware, monitor, setManual, setMemory, blocked: place.blocked, solids, gpu: () => gpuName, triangles: () => monitor.stats()?.triangles, fps: () => Math.round(monitor.stats()?.fps || 0), stats: monitor.stats, quality, setQuality, set: (k, v) => settings.set(k, v),
  showOrigin: v => settings.set('overlay', v), setSplit: viewports.setSplit, setClean: workspace.setBare, workspace, viewports, secondary, selection, catalogue, settings, choose, rayAt, draw, earth, search, useWorkspace, select, builds, buildPanel, again, photo, exporting, importing, share, shelf, cars: place.cars, streetAt: place.streets?.at, hedges, shrubs, plan: place.streetPlan, about: place.about, land, ring, forest, sky, stage, viewer, buildings, streets,
});
viewer.split = clamp(query.has('split') ? +query.get('split') || 0 : store.get('split')); quality.set(query.get('quality') || store.get('quality')); fit(); workspace.setBare(query.has('clean')); toolbar.show(); properties.refresh();
const arriving = arrival?.id === place.id, start = query.get('view') || store.get('camera'); camera.go(typeof start === 'string' ? (VIEWS[start] ? start : 'postcard') : isView(start) ? start : 'postcard');
log(wide ? `${(D.half / 500).toFixed(1)} km of land and ${catalogue.buildings.length.toLocaleString()} buildings, from ${place.scan ? 'laser scans, pictures' : 'world-wide heights, pictures, land cover'} and the map` : `${catalogue.buildings.length} buildings, ${D.trees.length.toLocaleString()} trees and bushes and ${cars.length} parked cars, rebuilt from a laser scan, an aerial photo and a street map`); log(gpuName || 'Graphics chip unknown', 'info', 'Viewer');
quality.hold(); setMemory(query.has('memory') ? +query.get('memory') : store.get('memory'), false);
prepare();
await step('Loading the land', async () => { await Promise.all(stream.pools.map(p => p.started)); viewer.aim(viewports.main); const px = innerHeight * gl.getPixelRatio(); for (const l of lands) await l.ready(camera.cam, px); await viewer.settle(); await viewer.warm(); });
viewer.draw(viewports.main, innerHeight); // once, so that the first flight down does not have to wait for the 3D place to be prepared
earth.start(workspace.name === 'earth' && !query.has('view') ? 'earth' : 'place'); toolbar.show();
for (const [text, level] of findings(place)) log(text, level, 'Check');
requestAnimationFrame(tick); P.ready = true; document.body.classList.add('ready'); if (arriving) { earth.arrive(); log(`Opened ${place.about.name}`, 'info', 'Earth'); }
setTimeout(() => { selection.warm(camera.cam); viewports.warm(); }, 1500);
// Large pictures of a laser-scanned place get their small form once the place is shown
setTimeout(async () => { try { if (!wide) { await shrink(gl, pool, [scan.plainMaterial]); await shrink(gl, pool, far.materials); await shrink(gl, pool, terrain.soils || [terrain.groundMesh.material]); } } catch (e) { log(`A picture stays at full size. ${e.message}`, 'warning', 'Memory'); } measure(); }, 600); setInterval(spare, 20000);
