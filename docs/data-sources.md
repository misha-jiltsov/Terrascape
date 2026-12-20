# Map data for the Earth view

Every provider below was checked on 15 December 2026, on its own pages and by fetching real tiles. Nothing used here needs a key, an account or a payment.
"EPSG:3857 tiles" means the usual web map squares of 256 pixels, addressed by zoom level, column and row.

## In use

| | Satellite, whole world | Aerial photos, United States | Blue Marble, night lights, yesterday's Earth | Heights | Place search |
|---|---|---|---|---|---|
| Provider | EOX IT Services, EOX::Maps | U.S. Geological Survey, The National Map | NASA GIBS | Mapzen Terrain Tiles on AWS Open Data | Nominatim, OpenStreetMap Foundation |
| Licence | **CC BY 4.0** (the 2016 picture only) | Public domain | Free and open | Open data; about a dozen surveys, each with its own credit | ODbL for the answers |
| Credit shown | EOxCloudless by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0, served by EOX::Maps | USGS The National Map: Orthoimagery, USDA | NASA GIBS / ESDIS, plus the product | Terrain Tiles, the main surveys by name, link to the full list | © OpenStreetMap contributors |
| May be passed on | Yes, with credit | Yes | Yes | Yes, with the credits | Yes, under the same licence |
| Limits | "Feel free to use them"; as is, no guarantee; heavy users are slowed down | None published | None published for normal use | None published | **At most 1 question a second for all users together**, no search while typing, answers must be kept |
| Covers | All land; the open sea is a drawn colour | United States and territories; other places stop at level 8 | World | World, and the sea floor | World |
| Sharpness | 10 m, level 14 | 1 m photos served to level 16 | 500 m (level 8); daily picture 375 m (level 9) | 3 to 10 m in the USA, about 30 m elsewhere, levels 0 to 15 | Addresses |
| Date | 2016 | Mostly 2017 to 2021 | 2004; 2016; two days ago | Surveys from 2000 to 2017 | Live |
| Address | `tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg` | `basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}` | `gibs.earthdata.nasa.gov/wmts/epsg3857/best/...` | `s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png` | `nominatim.openstreetmap.org/search` |
| Source of these facts | [EOX::Maps](https://maps.eox.at), the licence text in its [service description](https://tiles.maps.eox.at/wmts/1.0.0/WMTSCapabilities.xml) | [service description](https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer), [USGS terms](https://www.usgs.gov/faqs/what-are-terms-uselicensing-map-services-and-data-national-map) | [GIBS documentation](https://nasa-gibs.github.io/gibs-api-docs/) | [AWS registry](https://registry.opendata.aws/terrain-tiles/), [credits](https://github.com/tilezen/joerd/blob/master/docs/attribution.md), [sources](https://github.com/tilezen/joerd/blob/master/docs/data-sources.md) | [usage policy](https://operations.osmfoundation.org/policies/nominatim/) |

The exact addresses are in [web/earth/sources.json](../web/earth/sources.json). The desktop app refuses to fetch from anywhere else.

Names and borders come from **Natural Earth** ([public domain](https://www.naturalearthdata.com/about/terms-of-use/), credit not required but given). They are stored in the app, made by `tools/fetch-labels.mjs`.

Things worth knowing:

- **Only the 2016 EOX picture is free enough.** The pictures of 2018 to 2025 are CC BY-NC-SA: no commercial use, and anything made from them must carry the same licence. The 2017 picture is also CC BY, but the server returned blank white land for it when tested.
- The USGS page could not be read directly by a script (it blocks them), so its terms were confirmed through a search engine's copy. The service description was read directly.
- NASA GIBS, USGS and AWS publish no request limit. That is not a promise that there is none, which is one reason for the disk cache.
- The height data was put together between 2013 and 2017 and is not updated often.

## Where data exists (coverage)

Checked on 16 December 2026 on the providers' own pages. None needs a key or an account. `tools/fetch-coverage.mjs` downloads the providers' own lists and outlines (about 150 MB in all) and shrinks them to 5 MB of files in `web/coverage` (1.3 MB zipped), which ship with the app. **They are a snapshot with a date, not live data.** Three reasons: several providers do not let a web page read their lists directly, the lists of France and of the U.S. photos take over 100 requests each, and this way the layers also work without internet. Run the script again to refresh them.

| Layer | What the outlines are | Sharpness | Date | Licence | Index |
|---|---|---|---|---|---|
| USGS 3DEP laser scans | 2,287 scans in the open bucket, with their number of points | points ÷ area, 0.2 to over 40 per m² | per scan | Public domain | [boundaries](https://github.com/hobu/usgs-lidar), joined with the [USGS project list](https://index.nationalmap.gov/arcgis/rest/services/3DEPElevationIndex/MapServer) |
| NAIP aerial photos | 220,480 photos, each a quarter of a map sheet | 30 cm, 60 cm or 1 m | per state | Public domain | [USGS index](https://index.nationalmap.gov/arcgis/rest/services/USGSNAIPImageryIndex/MapServer) |
| IGN LiDAR HD, France | 524,280 published squares of 1 km | 20 to 29 points per m², the middle value per year | 2021 to 2026 | Licence Ouverte 2.0 | [IGN map service](https://data.geopf.fr/wfs/ows) |
| AHN, Netherlands | 1,373 map sheets | heights every 0.5 m; AHN states at least 10 points per m² | not in the index | CC0 | [PDOK](https://service.pdok.nl/rws/actueel-hoogtebestand-nederland/atom/index.xml) |
| National LIDAR Programme, England | 7,139 surveyed areas | 1 m; points per m² not listed | per area | Open Government Licence | [Environment Agency](https://environment.data.gov.uk/explore/9f0fa3fc-a860-4729-adc9-47fe53f658d0) |
| Copernicus DEM | 26,450 one-degree squares at 30 m, 25 only at 90 m (around Armenia and Azerbaijan) | 30 or 90 m | list of May 2022 | Free, with a required notice | [file list](https://copernicus-dem-30m.s3.amazonaws.com/readme.html) |
| 10 m satellite pictures | the 3-degree squares of ESA WorldCover, which is made from Sentinel-2 | 10 m | 2021 | CC BY 4.0 | [ESA WorldCover](https://esa-worldcover.org/en/data-access) |
| Heights on this globe | 38,197 survey outlines inside Terrain Tiles, merged on a grid of about 5 km | 2 to 930 m | 2017 | per survey | [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/data-sources.md) |

Checked against the originals: 1,500 random points (USGS scans), 3,000 points (England), all 64,800 squares of the world (Copernicus), 40 points asked live (NAIP) and 120 squares asked live (France). No differences. The Netherlands was checked with four known places only.

### What can be built here: the rules

They are in one file, `web/src/coverage/rules.js`.

| Tier | Rule |
|---|---|
| High | a laser scan with 2 or more points per m², **and** an aerial photo of 1 m or sharper |
| Good | any other laser scan: thin, of unlisted density, or without a sharp photo in these indexes |
| Medium | no scan, but 30 m heights and 10 m pictures: terrain, with buildings only from a street map |
| Low | only 90 m heights, or no 10 m picture listed |
| Nothing listed | land that is in none of these indexes |

The limit of 2 points per m² is this project's choice: it is the USGS quality level 2, the usual standard for new American scans. The scan used for Alamo Square is far denser.

The tier says that the data exists. It does not promise a good result. The app can build in full detail in the United States, England, the Netherlands, Switzerland, France, Flanders with Brussels and North Rhine-Westphalia, and as terrain nearly everywhere else.

### Gaps you should know

- **Only the United States can be High**, because NAIP is the only sharp aerial photo index included. France, the Netherlands and England have open aerial photos too, but their indexes are not included, so they show as Good.
- **Good laser scans are missing elsewhere.** Known, but not included yet: Switzerland (swissSURFACE3D; its list has about 40,000 entries to fetch one by one), Scotland (outlines exist, not checked), Denmark (needs an account), OpenTopography (its catalogue gives areas without outlines). Many other countries were not looked at. Blue on the map means "not in these indexes", not "nobody has scanned it".
- The public USGS bucket does not hold every USGS scan. Density is an average for a whole scan; 31 of the 2,287 scans could not be matched with the USGS list, so they show no quality level.
- NAIP: none for Alaska, Hawaii and the territories. A few photos have no stated sharpness; they do not count as sharp.
- France: overseas regions are left out. Squares IGN has not published yet show as holes.
- Whole squares (Copernicus, WorldCover) also contain sea. The combined view hides open sea with the Natural Earth coast, drawn 1.5 km too wide so that no coast is lost. Very small islands can be missing.
- WorldCover leaves out Antarctica, and the satellite source was blank white on the inland squares tried there, so it is Low.
- Outlines are rounded to about 11 m.

### Counting mapped buildings

No file says where OpenStreetMap has buildings, so there is no layer for it. Instead, "Count them" in the panel "Data here" loads one map square (about 2 km wide) from [OpenFreeMap](https://openfreemap.org/), which is free without a key or a limit on requests, and counts its buildings. The answer is kept for 30 days. Credit: OpenFreeMap © OpenMapTiles, data from OpenStreetMap. The map joins some touching buildings, so it is a rough count.

The usual service for this question, Overpass, was not used: every test request was refused because it was full, and its operators ask apps not to rely on the public servers. The ohsome service now needs a key.

## Used for building a place

All free, without an account or key. Only the installed app's builder uses them, and only after a click.

| Data | Source | Terms |
| --- | --- | --- |
| Laser points | USGS 3DEP on AWS Open Data (`s3-us-west-2.amazonaws.com/usgs-lidar-public`) | Public domain, credit asked |
| Sharp aerial photo | USGS NAIPPlus image service (`imagery.nationalmap.gov`). Sometimes slow or overloaded | Public domain, credit asked |
| Aerial photo, about 2 m | USGS The National Map tiles (`basemap.nationalmap.gov`). For the surroundings, and as the fallback | Public domain, credit asked |
| Satellite picture, 10 m | EOxCloudless 2016, on request | CC BY 4.0 |
| Street trees: kind, sometimes height | London: Public Realm Trees of the Greater London Authority and GiGL. San Francisco: Street Tree Inventory. Paris: Les arbres | Open Government Licence v3, PDDL, ODbL, in that order. The pages of New York and Amsterdam name no licence, so their lists are not used |
| Photo textures of surfaces (from 0.9.25) | ambientCG (`ambientcg.com`): Bricks085, Bricks086, Bricks093, Bricks094, Bricks105, Plaster001, Concrete034, Concrete047A, RoofingTiles011A, RoofingTiles014B, RoofingTiles015A, Asphalt033, PavingStones070, PavingStones129, Grass004 and (from 0.9.26) Bark014, made smaller and kept in `web/textures` (from 0.9.27 also in 2048 pixels, in `web/textures/2k`). They come with the program; nothing is asked from ambientCG while it runs | CC0, no credit required, given anyway |
| Widths of streets, pavements, courts, fences, lamps, benches | OpenStreetMap through the Overpass service (`overpass-api.de`), run by volunteers and often busy. Asked once per place when it is built; from 0.9.24 also when a place that was saved without these details is opened. Kept for 30 days | ODbL, credit required |
| Outlines, streets, parks | OpenFreeMap vector tiles, © OpenMapTiles, data from OpenStreetMap | ODbL, credit required |
| Heights of the surroundings, and of terrain in the United States | Terrain Tiles on AWS | Mixed open terms, credit required |
| Heights of terrain elsewhere | Copernicus DEM GLO-30, GLO-90 as fallback, on AWS Open Data (`copernicus-dem-30m`, `copernicus-dem-90m`) | Free, with a required credit |
| Land cover, 10 m | ESA WorldCover 2021 on AWS Open Data (`esa-worldcover`) | CC BY 4.0 |
| Buildings and their parts, with facts | Overture Maps on AWS Open Data (`overturemaps-us-west-2`) | ODbL for the whole buildings theme; everyone below must be credited |
| Dutch heights every 0.5 m | AHN, Rijkswaterstaat, served by PDOK | CC0 |
| All-round street photos, for real house fronts (from 0.9.15; only when you start reading street photos) | Panoramax (`api.panoramax.xyz`, its STAC search; photos from the storage it names). Only photos that look all round, have a compass direction and an open licence | Each photo has its own: Licence Ouverte 2.0 (Etalab) for IGN and most French towns, CC BY-SA 4.0 for most people. The author (the "producer") is credited per building and in Sources |
| Swiss heights every 0.5 m (from 0.9.14) | swissSURFACE3D Raster (everything on it) and swissALTI3D (bare ground), swisstopo, one GeoTIFF of 1 km² per square, read in parts from `data.geo.admin.ch` through its STAC catalogue; only the newest file of each square is used | Open Government Data of swisstopo, free also commercially, credit: © swisstopo |
| Heights of North Rhine-Westphalia every 1 m (from 0.9.14) | DOM1 (everything on it) and DGM1 (bare ground), Geobasis NRW, one GeoTIFF of 1 km² per square, listed in the `index.json` of `www.opengeodata.nrw.de/produkte/geobasis/hm/` | Data licence Germany – zero – 2.0 (no conditions) |
| French heights every 0.5 m (from 0.9.14) | LiDAR HD MNS and MNT, IGN, cut out on request as raw numbers by the Géoplateforme map service (`data.geopf.fr/wms-r`, layers `IGNF_LIDAR-HD_MNS_…` and `IGNF_LIDAR-HD_MNT_…`). Where LiDAR HD is not flown yet, it answers no value and the builder says so | Licence Ouverte 2.0 (Etalab), credit: IGN |
| Heights of Flanders and Brussels every 1 m (from 0.9.14) | DHMV II DSM and DTM, Digitaal Vlaanderen, cut out on request in Lambert 72 by its coverage service (`geo.api.vlaanderen.be/DHMV/wcs`). Laser flown 2013 to 2015, so newer buildings are missing | Modellicentie Gratis Hergebruik (free, also commercially, with credit) |
| Borders of countries, German states and Belgian regions | Natural Earth 1:10 m, in `pipeline/borders.json` (364 KB), to decide which laser and roof model a place can use | Public domain |
| Dutch aerial photo, 25 cm | Beeldmateriaal Nederland, served by PDOK (`service.pdok.nl`) | CC BY 4.0 for the recent years listed on [data.overheid.nl](https://data.overheid.nl/en/dataset/54436-luchtfoto-beeldmateriaal-2024-25cm-rgb-open-data). The service itself states no fee and no access limits. No fixed wording for the credit was found, so the app names the makers, the service and the licence |

### Sharp photos by country

The globe (close up) and the builder take the first of these that covers the spot. Each server was asked for real tiles on 16 December 2026; none needs a key. Before building, five spots of the region are looked at, because a server sends blank squares beyond its border. The list is in `web/earth/sources.json`.

| Covers | One pixel | Credit | Licence |
|---|---|---|---|
| The city of Helsinki | 5 cm, 2024 | © City of Helsinki, City Survey Services, CC BY 4.0 | [CC BY 4.0](https://hri.fi/data/en_GB/dataset/helsingin-ortoilmakuvat) |
| The city of Toronto | 8 cm | Contains information licensed under the Open Government Licence – Toronto | [Open Government Licence, Toronto](https://open.toronto.ca/) |
| Berlin | 20 cm, 2024 | Geoportal Berlin, truedop 2024, dl-de/zero-2-0 | [Data licence Germany, zero 2.0](https://gdi.berlin.de/) |
| Luxembourg | 10 cm | Administration du cadastre et de la topographie, Luxembourg, CC0 | [CC0](https://data.public.lu/en/datasets/bd-l-ortho-webservices-wms-et-wmts/) |
| The Netherlands | 8 cm | Beeldmateriaal.nl, CC BY 4.0, served by PDOK | [CC BY 4.0](https://www.pdok.nl/) |
| Switzerland and Liechtenstein | 10 cm, 25 cm in high mountains | © swisstopo | [Free to use with credit, also commercially](https://www.swisstopo.admin.ch/en/orthoimage-swissimage-10) |
| North Rhine-Westphalia | 10 cm | Geobasis NRW, dl-de/zero-2-0 | [Data licence Germany, zero 2.0](https://www.opengeodata.nrw.de/) |
| Brandenburg | 20 cm | © GeoBasis-DE/LGB, dl-de/by-2-0 | [Data licence Germany, attribution 2.0](https://geobasis-bb.de/) |
| Lower Saxony | 20 cm | LGLN, CC BY 4.0 | [CC BY 4.0](https://opengeodata.lgln.niedersachsen.de/) |
| Baden-Württemberg | 20 cm | LGL-BW, Datenlizenz Deutschland - Namensnennung - Version 2.0, www.lgl-bw.de | [Data licence Germany, attribution 2.0](https://www.lgl-bw.de/) |
| Bavaria | 20 cm | Bayerische Vermessungsverwaltung, www.geodaten.bayern.de, CC BY 4.0 | [CC BY 4.0](https://geodaten.bayern.de/opengeodata/) |
| Austria | about 30 cm | Datenquelle: basemap.at, CC BY 4.0 | [CC BY 4.0](https://basemap.at/) |
| Czechia | 12.5 cm | © ČÚZK, CC BY 4.0 | [CC BY 4.0](https://geoportal.cuzk.gov.cz/) |
| Slovakia | sharpness not stated | ÚGKK SR, CC BY 4.0 | [CC BY 4.0](https://www.geoportal.sk/) |
| Estonia | 10 to 40 cm | Orthophoto, Republic of Estonia Land and Spatial Development Board | [Open data licence of the board, with credit](https://geoportaal.maaruum.ee/) |
| Poland | 25 cm, cities 10 cm or finer | GUGiK, geoportal.gov.pl | [Free for any purpose](https://www.geoportal.gov.pl/en/data/orthophotomap-orto/) |
| Spain with the Canary and Balearic Islands | 15 to 25 cm | CC BY 4.0 scne.es | [CC BY 4.0](https://pnoa.ign.es/) |
| France | 20 cm | IGN, BD ORTHO, Licence Ouverte 2.0 | [Licence Ouverte 2.0 (Etalab)](https://cartes.gouv.fr/) |
| Japan | about 50 cm | 地理院タイル (Geospatial Information Authority of Japan) | [Free to use with credit (PDL 1.0)](https://maps.gsi.go.jp/development/ichiran.html) |

**London and most of the United Kingdom have no sharp photo that is open to everyone.** Colours there come from the 10 m satellite picture of 2016, so roof colours are a usual colour for the country and not the real one.

Left out: places whose terms could not be confirmed (Flanders, Wallonia, Slovenia, Portugal, Catalonia, New South Wales, New York City 2024, Washington DC, Massachusetts), Hong Kong (a logo must be shown), and Denmark, Finland and New Zealand (a key is needed).

### Official 3D city models

| Country | Data | Licence | What is used |
|---|---|---|---|
| Japan, about 300 cities | [Project PLATEAU](https://www.mlit.go.jp/plateau/), Ministry of Land, Infrastructure, Transport and Tourism | Public Data License 1.0 (compatible with CC BY 4.0), commercial use allowed. Credit: 国土交通省 PLATEAU, and say that the data was changed | Shapes of buildings and roofs, floors, rooftop equipment, streets, and pictures of walls taken from the air |
| Netherlands, every building | [3DBAG](https://3dbag.nl/) v2025.09.03, 3D geoinformation research group (TU Delft) and 3DGI, made from the BAG and AHN | **CC BY 4.0**. Credit: 3DBAG by the 3D geoinformation research group (TU Delft) and 3DGI | The roof faces of LoD 2.2, the ground height and the year built, in places with laser detail |

**Roof models (from 0.9.13).** 3DBAG is read from its tile index (`data.3dbag.nl/api/BAG3D/wfs`) and the CityJSON tiles it names (`3dbag.fsn1.your-objectstorage.com`); a place of 300 m needs a few tiles of 1 to 5 MB. swissBUILDINGS3D comes as one CityGML zip per map sheet of 1:25,000 from the swisstopo STAC catalogue (`data.geo.admin.ch`); a sheet is 20 to 170 MB and is read as a stream, so only the buildings inside the place are kept. Both are kept in the cache. Where a laser scan exists too, a model roof is used only where it agrees with the laser to within 1.2 m; otherwise the laser's roof stays (the model is older, or the building was pulled down or rebuilt). The panel and the "shape source" colours mark model roofs as measured.
| Switzerland and Liechtenstein | [swissBUILDINGS3D 3.0 Beta](https://www.swisstopo.admin.ch/en/landscape-model-swissbuildings3d-3-0-beta), swisstopo | Open Government Data of swisstopo: free to use, also commercially, with credit. Credit: © swisstopo, swissBUILDINGS3D 3.0 Beta | The roof faces (overhangs included) and the ground outline, in places built from worldwide data |

Downloaded while a place is built, through the PLATEAU data catalogue. No key is needed. Its pages state no limit for requests, so files are asked for one at a time and kept.

| Germany, North Rhine-Westphalia (from 0.9.14) | [LoD2 building model of NRW](https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/), Geobasis NRW, CityGML of the AdV, one file per km² | Data licence Germany – zero – 2.0. Credit asked: Geobasis NRW | The roof faces, used only where they agree with the laser within 1.2 m after the model's heights are lined up with the laser's (the model counts from sea level, the laser from the ground) |

**Which German states have a roof model here.** Only North Rhine-Westphalia in 0.9.14. Bavaria, Berlin and Hamburg also publish LoD2 for free in the same CityGML form, but their files come per county or per district (tens to hundreds of MB, or one ZIP for the whole city), which is too heavy to download for a place of a few hundred metres without a cut-out service. They stay for later; the reader (`readMember` in `pipeline/roofmodels.mjs`) already understands their files.

### Average building heights, for the whole world

[GHS-BUILT-H R2023A](https://human-settlement.emergency.copernicus.eu/ghs_buH2023.php), European Commission, Joint Research Centre, CC BY 4.0 (read on 16 December 2026 in `copyright.txt` beside the files). One height for every 100 m, for 2018. It is used only for buildings whose height nobody knows and that have too few measured neighbours; such a height is marked as estimated. A file covers 10 degrees and has 40 to 70 MB; it is read once and a piece of 1 degree is kept.

Typical error of those buildings, compared with laser heights, before and after, in four cities: 11.7 and 6.3 m, 3.6 and 3.0 m, 3.3 and 2.8 m, 2.6 and 2.1 m (the version that mixes it with the usual height).

Not used: **GlobalBuildingAtlas** (one height for each building, CC BY-NC 4.0). Its page asks programs not to query its service automatically, and the files are 1 TB in all.

### Bare ground for places without a full laser scan

| Country | Data | Points every |
|---|---|---|
| England | Environment Agency LIDAR Composite DTM, OGL v3 | 1 m |
| Netherlands | AHN, CC0 | 0.5 m |
| Japan | GSI elevation tiles (地理院タイル), free with credit | 5 m, 10 m where missing |
| Switzerland | swissALTI3D, © swisstopo, free with credit | 2 m, 0.5 m inside a laser place |
| North Rhine-Westphalia | DGM1, Geobasis NRW, dl-de/zero-2-0 | 1 m |
| Flanders and Brussels | DHMV II DTM, Digitaal Vlaanderen | 1 m |
| France | IGN RGE ALTI. The page with its terms could not be read by a script; IGN's open data is under Licence Ouverte 2.0 by default | 1 m |

Overture Maps replaces Overpass, the usual way to ask OpenStreetMap for buildings: Overpass refused the test requests, and its operators ask apps not to rely on it.

Since 0.9.37 the England data also fills the land of a detailed place outside its own laser sections, where satellite heights stood before.

Street details (OpenStreetMap through Overpass, ODbL, `pipeline/details.mjs`, version 4; from 0.9.40 with the ways that go through buildings and whether a pitch is lit) also ask for the land of schools, nurseries and petrol stations with their names. Names of brands are drawn as plain letters, never as logos.

Since 0.9.41 (details version 5) they also carry the listed grade of buildings: from OpenStreetMap everywhere, and in England from the National Heritage List of Historic England (one request for each place, about 33 KB, no key), under the Open Government Licence v3. Credit, also shown in the Sources panel: "© Crown Copyright 2026. Contains Ordnance Survey data © Crown copyright and database right 2026. Released under OGL." The list says which building is listed and its grade, not how its front looks.

### Who must be credited for the buildings

Checked on 16 December 2026 on [docs.overturemaps.org/attribution](https://docs.overturemaps.org/attribution/). The page gives the licence of the buildings theme as ODbL. The more permissive CDLA licence, which Overture uses for other data, is not stated for buildings. Its example line is "© OpenStreetMap contributors, Overture Maps Foundation", which is what stands under the 3D view. The Sources panel lists all of them:

| Source inside the theme | Licence |
| --- | --- |
| © OpenStreetMap contributors | ODbL |
| Esri Community Maps contributors | CC BY 4.0 |
| Microsoft Global ML Building Footprints | ODbL |
| Google Open Buildings | CC BY 4.0 |
| USGS 3D Elevation Program | none stated |
| Qian Shi et al., [Zenodo 8174931](https://doi.org/10.5281/zenodo.8174931) | CC BY 4.0 |
| Work derived from BTN 2024, ign.es | CC BY 4.0 |
| City of Vancouver | Open Government Licence, Vancouver |

The page has no rule about where in an app the credit must stand. The buildings theme is the only part of Overture that this app uses. The ODbL also covers a place file made from this data: whoever passes such a file on has to keep the credit and the licence.

## Place search

Nominatim's policy allows small apps where a person starts each search, and says that the developer must have chosen the service deliberately and is responsible for following the rules. This app follows them as follows:

- A search is sent only when Enter is pressed. To name a place it is also asked what stands in the middle of it (two questions), when a region was drawn or when the button Give clearer names is pressed. What appears while typing comes from the 7,342 towns stored in the app.
- At most one question every 1.1 seconds, one at a time, in the desktop app's main process. Answers are kept for 30 days.
- The credit is shown with the answers. The program names itself `globe-viewer/0.9`.
- The service can be replaced or switched off without a new version: put a file `services.json` in the app's user data folder (`%APPDATA%\Terrascape`) with
  `{ "search": { "enabled": false } }` or `{ "search": { "url": "https://another-server/search" } }`.

The limit of one question a second is for all users together. That is fine for a personal project. If many people installed the app, it would need its own search server.

## Checked and not used

| Source | Why not |
|---|---|
| EOX Sentinel-2 cloudless 2018 to 2025 | Non-commercial, share-alike licence |
| USGS NAIP Plus image server | Public domain and sharper (up to 15 cm), but it draws every tile on request: 0.9 s for one, against 0.07 s from the ready-made tiles. A good candidate for building a chosen region. |
| SRTM | Public domain, 30 m, no data beyond 60° north. Already part of Terrain Tiles. |
| USGS 3DEP elevation service | Public domain, 1 to 10 m, United States only, heights computed on request. A good candidate. |
| OpenStreetMap standard map tiles | Allowed with credit, a proper program name and 7 days of caching, but downloading ahead is forbidden, and a drawn map is not needed here. |
| Copernicus Sentinel through the Data Space, Sentinel Hub | Needs an account |
| Google, Esri World Imagery, Bing, Mapbox, Cesium ion | Terms or keys that do not fit this project |
| IGN LiDAR HD point clouds (COPC/LAZ tiles of 1 km², 100 to 300 MB each) | Free (Licence Ouverte 2.0), but one tile is far more than a place needs, and reading LAZ in the builder would be slow and heavy on memory. The heights grids IGN makes from the same points (MNS and MNT, 0.5 m) are cut out on request and give the same roofs, so those are used instead |
| Wallonia laser (Lidaxes) and roof model | The open download is per municipality, in hundreds of MB; no cut-out service without an account was found |
| Brussels UrbIS 3D | Free, but published as one download for the whole region. Brussels gets the Flemish laser (DHMV II covers it) and no roof model |
| Luxembourg LiDAR 2019 (MNS and MNT, CC0) | Free, but only as one ZIP of 28 GB for the whole country, and as LAZ tiles. No LoD2 roof model was found on data.public.lu |
| Flanders 3D GRB (LoD2) | Not found as an open download that can be cut to a small place |

