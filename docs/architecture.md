# How the Earth view is built, and why

## The choice: our own globe in the existing Three.js renderer

Three options were compared on this project's development PC (Intel Iris Xe and NVIDIA RTX 4060 Laptop, 165 Hz screen). The two ready-made engines were given the same satellite pictures and heights, and the same scripted 14 second zoom from the whole planet down to a street, at 1600 × 900.

| Frame times in ms: typical / slowest 1% / worst | Intel, first time | Intel, tiles already stored | NVIDIA, first time |
|---|---|---|---|
| CesiumJS 1.148.1 | 11.9 / 72.9 / 121 | 18.6 / 103 / 139 | 6.1 / 24.1 / 127 |
| MapLibre GL JS 6.22.0 | 6.1 / 18.3 / 164 | 6.1 / 12.2 / 42 | 6.1 / 18.4 / 152 |

60 frames a second allows 16.7 ms.

| | CesiumJS | MapLibre GL JS | Our own |
|---|---|---|---|
| Licence | Apache 2.0 | BSD 3 | this project |
| Extra download, compressed | 1.79 MB, plus workers and assets (23 MB folder) | 0.31 MB, plus a worker | about 25 KB of code and 200 KB of names and borders; Three.js is already here |
| Speed on Intel | too slow | good | good, see below |
| Flight into the 3D place | second canvas, second camera, second graphics context | the same | one canvas, one camera, an exact match |
| Upkeep | none | none | **ours** |

Cesium is the most complete, but it missed 60 fps on the Intel chip. MapLibre is fast. It would still be a second renderer beside the 3D place: two graphics contexts holding memory, and two camera models to keep in step during the flight. The flight and the later stages (drawing chosen and generated regions on the globe) are the point of this project, so the globe shares the renderer.

The price is that this code, about 570 lines, has to be maintained here, and that it does less. If it becomes a burden, MapLibre is the fallback: the tile service, the source list, the search and the panels do not depend on the globe.

## Measured result

Moving all the time, at 1584 × 861, frames per second not limited to 60:

| Medium quality | Intel Iris Xe: typical / slowest 1% / worst | work on the chip | NVIDIA RTX 4060: typical / slowest 1% / worst | work on the chip |
|---|---|---|---|---|
| Whole planet | 6.1 / 6.4 / 12 ms | 1.9 ms | 6.1 / 11.8 / 12 ms | 0.3 ms |
| Alps, leaning | 6.1 / 12.1 / 18 ms | 2.2 ms | 6.1 / 12.3 / 36 ms | 0.6 ms |
| City, leaning | 6.1 / 6.2 / 12 ms | 2.5 ms | 6.1 / 12.1 / 18 ms | 0.6 ms |
| Cross-fade into the 3D place | 12.1 / 31 / 31 ms | | 6.1 / 18 / 18 ms | |

With the layer "What can be built here" on (measured later, at about 125 frames a second, so only compare the rows with each other):

| Medium quality, Intel Iris Xe | typical / slowest 1% / worst | work on the chip | the same without the layer |
|---|---|---|---|
| Whole planet | 8.0 / 8.5 / 10 ms | 3.8 ms | 8.0 / 8.3 / 10 ms, 3.7 ms |
| Alps, leaning | 8.0 / 15.9 / 16 ms | 3.2 ms | 8.0 / 16.0 / 23 ms, 3.3 ms |
| City, leaning | 8.0 / 16.1 / 17 ms | 3.3 ms | 8.0 / 8.3 / 9 ms, 3.9 ms |

The NVIDIA chip needs 0.6 to 1.2 ms. Painting a map square takes 9 to 10 ms in the worker, 64 ms at worst. The layer adds about 17 MB of graphics memory and about 130 MB to the app.

- These are single runs. Other runs had single frames of up to 73 ms in the Alps. During the cross-fade both scenes are drawn at once for 0.9 s, which is the one moment the Intel chip can drop below 60 fps.
- Changing the quality while on the globe causes one pause of about half a second, when the hidden 3D place is prepared again.
- A zoom from the planet to a street downloads about 410 tiles, 11 MB. The first view of the planet takes 47 tiles, 0.7 MB.
- The globe holds about 145 MB of graphics memory at Medium and 200 MB at High. It levels off: eight rounds around the world did not raise it.
- The whole app uses about 2 GB of memory, nearly all of it the 3D place, which is loaded at the start also when the app opens on the globe. While the globe is shown the place is not drawn.

## How it works

| File in `web/src/earth` | Job |
|---|---|
| `geo.js` | the ball, map squares, reading and writing coordinates |
| `tiles.js`, `tile-worker.js` | the queue of pictures and heights. Decoding happens in a worker, so the window does not wait for it |
| `globe.js` | which pieces of ground are drawn, and how sharp |
| `air.js` | sky, haze, stars |
| `control.js` | mouse, wheel, keys and flights |
| `labels.js` | names, borders, the pin |
| `search.js` | the search box |
| `index.js` | puts it together, and the flights between globe and place |

| File in `web/src/coverage` | Job |
|---|---|
| `providers/*.js` | one description per data source: name, colour, file, licence, what it counts for. A new source is a new description and a new file; the globe does not change |
| `rules.js` | the tiers of "What can be built here" |
| `worker.js` | loads the files, paints map squares, answers "what is here" |
| `index.js` | which layers are on, and the painted squares in memory |
| `buildings.js` | counts mapped buildings in one map square |

**Coverage layers.** A worker paints the outlines into pictures of 256 × 256 pixels for the same map squares the globe uses, so the globe only adds one more picture to the ground. Painting per zoom level is also what simplifies the outlines: points closer than half a pixel are skipped. One-colour squares share a single pixel. Nothing is loaded until a layer is switched on.

**Precision.** The Earth is 6,378 km in radius and the graphics chip counts with about 7 digits, so positions measured from its centre would shake by half a metre. Every piece of ground is stored relative to its own middle, and the positions relative to the camera are worked out in JavaScript, which counts with 16 digits.

**Pieces.** The surface is a tree of map squares. A square is split in four while its picture would look blurred on the screen. Each is a grid of 33 × 33 points, lifted by the height data, with a skirt that hides cracks between neighbours of different size. Squares behind the horizon or outside the view are skipped. Until a sharp picture arrives, a coarser one is shown and then faded over.

**Being polite to servers.** At most 16 requests at once and 25 (EOX) or 60 a second. A tile must stay in view for 0.13 s before it is asked for, so a flight does not request everything it passes; this cut the requests of a zoom from 710 to 410. If a server says no, it is left alone for 10 to 20 seconds, then longer each time.

**The flight to Alamo Square.** The globe camera flies to a fixed point beside the square. The same point and direction, in the local metres of the 3D place, is where the local camera starts. Both are drawn and cross-faded, then the local camera continues to where you last stood. The street plan on the flat photo and the model line up, but the photo is flat, so houses rise out of it during the fade.

**Tiles in the desktop app.** The page asks its own address, `/tiles/<source>/<level>/<column>/<row>`. The main process (`desktop/tiles.js`) checks the request against `sources.json`, looks in the `tile-cache` folder in the user data folder, and only then asks the provider. The folder has a size limit (256 MB to 4 GB, 1 GB at first); the tiles unused for longest go first. Stored tiles are refreshed after 30 days, and still used when there is no internet. In the web version the page asks the providers directly and the browser keeps the copies.

## Known limits

- The Earth is a perfect ball here, not slightly flattened. Places are where their coordinates say, but distances can be off by up to 0.3%.
- Between 85° and the poles there are no map tiles, so the edge pictures are stretched to the pole and no height is shown.
- Light is the same everywhere: no day and night. Sky, haze and stars are drawn, not data.
- Outside the United States the sharpest picture is 10 m: towns and fields, no houses.
- Buildings are flat in the pictures, except in the rebuilt place.

## Places and terrain

| File in `web/src/scene` | Job |
|---|---|
| `land.js` | terrain as a tree of tiles, with ground kinds, rock on cliffs, snow and water. Used for terrain places and for the far land around detailed ones |
| `forest.js` | trees where the land cover says forest, only near the viewer |
| `horizon.js` | which pieces are hidden behind mountains |
| `plainHouses.js`, `styles.js` | many thousands of buildings: simple shells everywhere, full houses near the viewer; the look per region |
| `sky.js` | sky, sun and haze |

**Sky.** A simplified model of how air scatters light gives the colour of the sky, the sun and the haze from one calculation, so far hills fade into the sky behind them. The sun stands where it really is at that place, date and time. Clouds are invented.

**Water** reflects that sky, more at flat angles, with small moving waves. Waves are invented, the outline is not.

| Medium quality, Intel Iris Xe, 1584 × 861 | Street or ground | From above (the slowest view) |
|---|---|---|
| Mountain valley, 8 km | 126 fps | 114 fps |
| Harbour town, 8 km | 125 fps | 76 fps |
| Old town, terrain with 30,000 buildings | 126 fps | **59 fps** |
| Old town, full detail | 126 fps | 80 fps |
| City centre | 125 fps | 103 fps |
| Hill suburb | 126 fps | 126 fps |
| Alamo Square | 92 fps | 93 fps |

126 is about the most the screen allows. These are single runs of version 0.7.0, standing still. How places are streamed, and newer numbers in motion: [performance.md](performance.md).

## No place-specific code

Streets, buildings and cities that somebody used as an example are test cases, never triggers. No rule may look for a name, an address, a map number or the coordinates of one spot. A rule works from data (laser scan, map tags, photos, the slope of the ground) or, where data is missing, from a table of regions, and then its result is marked as predicted. The only place with code of its own is the one that comes with the app, because its files lie in another folder.

`node tests/names.mjs` checks every file for names that were never declared or imported, and loads every part of the pipeline. Run it before packing a version.
