# Terrascape

> **This is an early-stage side project, not a finished product.** Expect bugs: odd roofs, strange walls, things in the wrong place, builds that fail. It is something I work on for fun, it changes often, and a new version can break what worked before. If you find something broken, an issue with a picture helps.

Terrascape rebuilds real locations as 3D scenes you can walk around, from open laser scans, aerial photos, satellite data and maps. You start on a globe, draw a region, and the Windows app downloads the data and builds the place on your own computer. Building needs no account, key or payment.

## What it makes

On the left is the input: laser heights with a picture from above laid over them. On the right is what the app builds from that and the street map. Both are seen from the same spot.

**Alamo Square, San Francisco** (the example that the app opens on)

| Before: the data | After: the rebuilt place |
| --- | --- |
| ![A row of houses as blurred columns of laser heights](docs/pictures/alamo-square-scan.jpg) | ![The same row rebuilt, with gables, windows, trees and parked cars](docs/pictures/alamo-square-rebuilt.jpg) |
| ![The park and the streets around it as raw heights](docs/pictures/alamo-square-above-scan.jpg) | ![The same park rebuilt, with paths, trees, cars and the city behind](docs/pictures/alamo-square-above-rebuilt.jpg) |

**The Strand, London.** There is no open sharp aerial photo here, so the input has only blurred satellite colours.

| Before: the data | After: the rebuilt place |
| --- | --- |
| ![Large buildings as rough blocks of laser heights](docs/pictures/strand-scan.jpg) | ![The same buildings with roofs, courtyards, windows and the Thames beside them](docs/pictures/strand-rebuilt.jpg) |

| From the street | From high above |
| --- | --- |
| ![A street between tall stone buildings, with trees and a parked car](docs/pictures/strand-street.jpg) | ![The Strand, the Thames and the city around it](docs/pictures/strand-river.jpg) |

**It is still changing.** The same roofs near the Strand in two versions, one after the other. In the newer one, the white building in front has one clean roof instead of scraps. Plenty of other buildings still look like the left picture.

| Version 0.9.40 | Version 0.9.41 |
| --- | --- |
| ![A roof broken into slanted scraps](docs/pictures/strand-roofs-0.9.40.jpg) | ![The same roof, flat and whole](docs/pictures/strand-roofs-0.9.41.jpg) |

<sub>Pictures made with the app. Alamo Square: scan USGS, photo USDA NAIP, map © OpenStreetMap contributors. The Strand: scan © Environment Agency 2022 (OGL v3), picture EOxCloudless by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0, map © OpenStreetMap contributors, Overture Maps Foundation.</sub>

## Where it works

It has been tested on one Windows laptop. See [known limits](#known-limits).

| | Full detail | Terrain |
| --- | --- | --- |
| Where | United States, England, the Netherlands, Switzerland, France, Flanders and Brussels, North Rhine-Westphalia: wherever open laser data exists there | nearly all land on Earth |
| Size | 120 m to 5 km along a side (tested up to 2 km) | 500 m to 30 km along a side |
| What you get | houses with measured heights and roofs, single trees, parked cars, streets | land, water, forests, roads and simpler buildings |

## What is real, and what is invented

Click anything in a place, and its data says **measured**, **estimated** or **invented**, with the source. "Colours" in the top bar paints the whole scene that way.

| | Full detail | Terrain |
| --- | --- | --- |
| **Measured** | the ground, outlines of houses (from the map), roof and ground colours where there is a sharp aerial photo | the ground (every 30 m in most countries), water, outlines of buildings, the picture from above |
| **Estimated**, worked out from the data | roof shapes and wall heights fitted to the scan, the place and size of each tree and car | ground under towns, heights of most buildings, widths of roads |
| **Invented**, made up by a rule | most windows and doors, trimmings, most wall colours, lane lines, grass | most trees, windows and doors, most colours of walls and roofs, the height of bridges |

![The example coloured by where each shape comes from: blue measured, yellow estimated, red invented](docs/pictures/what-is-real.jpg)

Where each shape comes from: blue is measured, yellow estimated, red invented. Purple is predicted, which means usual for a street like this but seen by nobody.

The shape of a place is close to the real one. Its house fronts are mostly a plausible guess, so do not use a scene as a record of what a building looks like. Comparisons with published heights are in [docs/results.md](docs/results.md) and [docs/generation.md](docs/generation.md).

## Run it

You need Windows and [Node.js](https://nodejs.org) 22 or newer.

**1. Make the example place.** The app opens on Alamo Square in San Francisco and does not start without it. Its files are made from public downloads (about 400 MB on disk), so they are not in this repository. In the main folder:

```
npm install
npm run example
```

This fetches the laser scan, photo and map, finds the houses, trees and cars, and adds the wider city and its towers. It uses the public Overpass map servers, which are sometimes busy. If a step fails, run that script and the ones after it again; their order is in `package.json`.

**2. Start the app.**

```
cd desktop
npm install
npm start
```

`npm run dist` in the same folder makes an installer in `desktop/dist`. More in [desktop/README.md](desktop/README.md).

**In a browser** you can look at the example, but not build places:

```
python -m http.server 8124 --directory web
```

Then open http://localhost:8124.

## Using it

- **Build a place**: draw a rectangle or polygon on the globe. The Build panel shows which data exists there and estimates the time, download, memory and disk space. Nothing starts until you press "Build this place".
- **See where data exists**: switch on "What can be built here" in the Layers panel.
- **Walk**: click the view to look around (Esc frees the mouse), W A S D to walk, Shift to run, C to crouch, Space to jump. Press Space twice to fly.
- **Inspect**: click a building, tree or car for its facts and their sources.
- **Share**: "Export…" and "Import…" in the Project menu, see below.
- **F1** lists all shortcuts.

The places you build, downloads and settings stay in `%APPDATA%\Terrascape` on your computer. The map services you use do see which area you ask them for.

### Share places

"Export…" in the Project menu saves whole places, squares drawn on the map or single buildings, from one or several places, in one small `.place` file. One building takes 8 to 79 KB, a place with the land around it up to about 10 MB. "Import…", or dropping the file on the window, adds it. Where it overlaps with something you already have, the two are merged, and the old version goes to the Recycle Bin.

Data whose licence does not allow sharing is left out, and every file carries the credits of its sources. More in [docs/sharing.md](docs/sharing.md).

### A website that only shows places

`node tools/make-site.mjs` writes the viewer to `site/` as plain files for any web host. It shows the example, the globe and any `.place` file a visitor opens, but it cannot build places. Opened files stay in the visitor's browser. Make the example place first (see [Run it](#run-it)). There is no public site yet. More in [docs/website.md](docs/website.md).

### Real house fronts from street photos

"Real windows from street photos" in the Build panel reads windows, doors and wall colours from openly licensed 360° photos. The models run on your computer; the first run downloads about 0.7 GB. Panoramax needs no key. Mapillary is optional and needs your own free token, entered in the app, or as `MAPILLARY_TOKEN=...` in a file called `.env` for the command line. Git ignores `.env`.

### Command line

```
node tools/build-place.mjs "Alamo Square" 37.7764 -122.4334 420
```

Name, latitude, longitude and width in metres. The result goes to `data/places`, which the app does not read; it is meant for testing.

## How it works

1. **Choose.** The region is checked against an index of where open data exists.
2. **Fetch.** `pipeline/` downloads laser data or heights, a picture from above and the street map for that region.
3. **Recognise.** For laser points, a small neural network trained on the spot, with the map's building outlines as its teacher, separates houses, trees and the rest. Roofs, trees and cars are then fitted to the data.
4. **Save.** The result is a folder of compact files. A stopped build never leaves half a place.
5. **Show.** `web/` builds the scene from those files with Three.js, piece by piece around you.

| Folder | What is in it |
| --- | --- |
| `web/` | the viewer: plain JavaScript modules, no build step |
| `desktop/` | the Windows app around the viewer (Electron) |
| `pipeline/` | turns a region into a 3D place |
| `photos/` | reads real house fronts from street photos |
| `example/` | makes the Alamo Square example |
| `tools/` | building from the command line, the data indexes, the car and playground models |
| `tests/` | checks to run with Node; most take the folder of a built place |
| `docs/` | how it works, measurements, data sources |

Two checks need no data: `node tests/names.mjs` and `node tests/places.mjs`.

More detail: [architecture](docs/architecture.md), [building places](docs/generation.md), [performance](docs/performance.md), [the rules a place has to obey](docs/plausibility-rules.md).

## Known limits

- Building works on Windows only, and the installer is not signed, so Windows warns about it.
- Tested on one computer. AMD and older graphics chips were not tried.
- Terrain is coarse where heights come every 30 m: cliffs become slopes, and waterfalls are missing.
- Spires and other thin shapes can come out too low.
- In England and other places without an open sharp photo, roof colours are a usual colour for the country.
- Trees in terrain places, fences and bridges are not solid.
- The public servers can be slow or closed. The place search allows one question a second for all users of the app together, so a widely used version would need its own search server.

## Data sources and credits

The terms, links and exact credit lines for every source are in **[docs/data-sources.md](docs/data-sources.md)**. The Sources panel in the app lists what each place used. If you share a place or pictures of it, keep those credits; map data also stays under the ODbL.

**Maps and buildings**
- © OpenStreetMap contributors (ODbL), also through Overpass, Nominatim and OpenFreeMap © OpenMapTiles
- © OpenStreetMap contributors, Overture Maps Foundation (ODbL); the sources inside its buildings are listed in the data document
- 3DBAG by the 3D geoinformation research group (TU Delft) and 3DGI (CC BY 4.0)
- © swisstopo, swissBUILDINGS3D 3.0 Beta
- 国土交通省 PLATEAU, Japan (Public Data License 1.0), data changed
- Geobasis NRW (dl-de/zero-2-0)
- Historic England, National Heritage List: © Crown Copyright 2026. Contains Ordnance Survey data © Crown copyright and database right 2026. Released under OGL
- Building heights: GHS-BUILT-H R2023A, European Commission, Joint Research Centre (CC BY 4.0)
- Names and borders: Natural Earth (public domain)

**Laser scans and heights**
- U.S. Geological Survey, 3D Elevation Program (public domain)
- Environment Agency, England: LIDAR Composite and National LIDAR Programme (Open Government Licence v3)
- AHN, Rijkswaterstaat, Netherlands (CC0)
- © swisstopo: swissSURFACE3D and swissALTI3D
- IGN, France: LiDAR HD (Licence Ouverte 2.0) and RGE ALTI
- Digitaal Vlaanderen: DHMV II (Modellicentie Gratis Hergebruik)
- Geospatial Information Authority of Japan (地理院タイル)
- Copernicus DEM: © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved
- Terrain Tiles by Mapzen on AWS ([full credits](https://github.com/tilezen/joerd/blob/master/docs/attribution.md))

**Pictures and land cover**
- USDA NAIP and USGS The National Map (public domain)
- EOxCloudless by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0
- NASA GIBS / ESDIS
- © ESA WorldCover project 2021, contains modified Copernicus Sentinel data (CC BY 4.0)
- National and city aerial photos, each with its own credit: [list by country](docs/data-sources.md#sharp-photos-by-country)
- Street trees: Greater London Authority and GiGL (OGL v3), San Francisco (PDDL), Paris (ODbL)
- Street photos: Wikimedia Commons, Panoramax and Mapillary contributors, credited per photo in the app. No photos are included here, only a few measurements from them

**Included in this repository**
- Surface textures from [ambientCG](https://ambientcg.com) (CC0)
- [Three.js](https://threejs.org) (MIT, `web/three-LICENSE.txt`); other packages are in [docs/dependencies.md](docs/dependencies.md) and `web/third-party.txt`
- Indexes of where data exists (`web/coverage`), made from the providers' own lists

The photo reader uses DETR (Facebook), OWLv2 (Google), Grounding DINO (IDEA Research) and, if you turn it on, Qwen3-VL 2B (Qwen team), all Apache 2.0.

## Licence

The code is under the [MIT licence](LICENSE). Maps, scans, photos and everything derived from them, including the data files in this repository, keep the licences of their sources. Software by others keeps its own licence.

See [CONTRIBUTING.md](CONTRIBUTING.md) if you want to help.
