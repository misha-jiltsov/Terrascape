# Building a place from a region

Works in the Windows app. There are two kinds of place:

| | In full detail | Terrain |
| --- | --- | --- |
| Where | United States (USGS laser scans), the Netherlands (AHN), England (Environment Agency), Switzerland, France, Flanders with Brussels, and North Rhine-Westphalia | nearly all land on Earth |
| Side of the square | 120 m to 5 km; above 800 m in sections, see below | 500 m to 30 km |
| Ground | measured every 0.5 m | measured every 30 m; about every 10 m in most of the United States; 90 m in a few countries |
| Buildings | outline from the map, height and roof shape measured | outline from the map; height from the map, worked out by others from pictures, or a usual value |
| Trees | each one measured | placed by a rule where satellites saw forest |
| Picture | aerial photo | 10 m satellite picture; aerial photo in the United States |

## Choosing a region

Draw a rectangle or a polygon on the globe. The size shown is worked out on the WGS84 ellipsoid: side lengths with Vincenty's formula, area on the equal-area sphere (the ellipsoid's own formula, not a round Earth). A published test line (Flinders Peak to Buninyong, 54,972.271 m) comes out exact to the millimetre.

The ground is always built as a square around the region, shown as a dashed line. Houses, trees and cars outside a polygon are left out. A detailed place can be 120 m to 5 km along a side, tested up to 2 km. Terrain can be 500 m to 30 km: a test of 36 km worked but needed 1.8 GB of memory while building, so the limit is a little below it.

## The steps, in full detail

1. **Choose scans.** The coverage index lists the scans that touch the region. Its outlines are rough, so the best six are checked against their real tile lists, and one tile is opened to see whether the ground is marked. Scans without points here or without ground labels are skipped, with a note in the Console. If two scans are needed, each 4 m square takes its points from one of them.
2. **Download**, side by side: laser tiles (only as fine as the chosen points per m²), aerial photo, street map, heights of the surroundings. If the server for sharp photos is too busy, the USGS's ready-made tiles (about 2 m per pixel) are used and the Console says so.
3. **Sort the points** into cells of 0.5 or 1 m. Some scans count height in feet. This is found by comparing with the world height map.
4. **Recognise.** A small neural network is trained for each place, with the map's building outlines as the teacher and part of the place kept aside as a test. Without enough buildings, fixed rules are used. Then roofs, trees and parked cars are fitted.
5. **The surroundings** out to 2.5 km: the bare ground, and every mapped building with its outline, height and roof where the map has them (`town/` in the folder of the place; `makeTown` in `pipeline/land.mjs`). In the middle of a large city that is about 26,000 buildings. If the list cannot be downloaded, and in Alamo Square, simple blocks stand there as before.
6. **Photo shadows.** An aerial photo has the shadows of its moment baked in. The builder tries sun positions and keeps the one whose shadows, worked out from the measured heights, fit the dark parts of the streets best. It then measures how much darker shade is in red, green and blue, and corrects the colours of roofs, trees and ground. The original photo stays as it is and is what "Original data" shows.
7. **Land around.** 24 km of coarse terrain, so that there is a real horizon.
8. **Building facts** from Overture Maps: use, floors, material, colours and roof shape, where somebody mapped them.
   **Parts** (`pipeline/parts.mjs`): mappers describe many landmarks in parts, each with its own outline, height, lower edge and roof. One glass tower is nine: eight leaning sheets of glass and a core. Where parts cover more than half of a building they replace what the laser made of it, because glass lets the laser through and gives noise. A tower without parts gets up to five steps from the laser heights.
   **Roofs from the laser, and what stands on them** (`pipeline/gaps.mjs`, `pipeline/furniture.mjs`, `pipeline/roofmodels.mjs`, version 0.9.13): an outline that the laser shows to have open ground of 2 m or more running through it is cut into separate buildings before roofs are fitted. Where a country publishes a roof model (3DBAG in the Netherlands, swissBUILDINGS3D in Switzerland), its roof faces replace the fitted roof when they agree with the laser to 1.2 m. With at least one laser height per m², small bumps above the roof become chimneys (or vents and boxes on flat roofs) and dormers; with a sharp aerial photo, small dark panes in sloping roofs become skylights. A roof that was looked at gets no invented chimneys. Ground along a front that lies 1.5 m or more below the street is a sunken area before a basement: the ground is opened and a railing put up.
   **More countries, and roofs no plain roof fits** (`pipeline/mansards.mjs`, `pipeline/france.mjs`, `pipeline/belgium.mjs`, `pipeline/germany.mjs`, `pipeline/swisslaser.mjs`, version 0.9.14): the laser grids of Switzerland (0.5 m), North Rhine-Westphalia (1 m), France (LiDAR HD, 0.5 m) and Flanders with Brussels (1 m) now work like the Dutch and English ones. Which one a place uses is decided from real borders (`pipeline/borders.mjs`). A roof model is lined up with the laser by one height for the whole place (the median of laser minus model over all buildings), then each building is compared. Where the laser shows a roof that no plain roof fits (typical error above 45 cm), a mansard (a steep band all round and a low top) and a dome are tried as rings of the outline shrunk towards its middle; the better one is kept if it halves the error, and the building says "Fitted from laser". A part of the map that stands at least 3 m above nearly all the laser saw over its outline is left out when other parts of the same building cover it, otherwise it gets the laser's height.
   **Street photos from Panoramax** (`photos/photo-round.mjs`, `photos/photo-cloud.mjs` `placeByTag`, version 0.9.15): reading street photos (a separate step, after a place is built) now also asks Panoramax, which needs no key. Its all-round photos come with a location and a compass direction; each is placed there, 2.5 m above the laser's ground, and then lined up by its skyline (`photos/photo-skyline.mjs`, from a small copy of the photo). Photos whose skyline does not fit are left out. The rest of the reading is the same as for Mapillary: each front is flattened, an AI model marks windows and doors, and what two photos agree on is kept. A door must stand at street level or at the head of steps, and wall colours come only from well lit photos.
   **Shutters and wall colours from photos** (`photos/merge-fronts.mjs`, version 0.9.16): a narrow "window" beside a wider one at the same height is taken for an open shutter and left out. Wall colours are corrected for each photo: brightened by how dark the photo came out (all-round cameras keep the sky bright) and with the tint of the street at the foot of the wall taken out a little. A colour counts only where two photos agree on it.
   **Mansards from photos and the laser** (`web/src/data/fronts.js` `mansardBands`, `web/src/scene/styles.js` `bandAt`, version 0.9.17): where a front read from street photos has a row of dormers, the wall ends below them and a mansard band runs along the whole front: steep up to where the laser shows the roof turning gentle, then up to the top the laser measured further in. It is worked out when a place opens, from fronts.json and the laser heights, so places built before get it too. The dormers are drawn from the photo windows, set back into the band.

   **Laser roofs tidied, and mansards from the laser alone** (`web/src/data/laserRoofs.js`, version 0.9.18): when a place opens, roof pieces whose fitted slope runs 1.5 m past what the laser saw are made flat, pieces too small to fit are joined to their neighbour, and laser dormers that do not stand on the roof are left out. Then, along street walls no photo band covers, the laser profile in from the wall is read every 0.5 m; a steep part followed by a gentle rise makes a mansard band from the laser alone (marked "fitted from laser"); a gentle rise alone is a pitched roof and is left. The steep part of any band is drawn zinc grey where the aerial colour cannot be roofing.

   **Windows in columns and floors, and the light from white things** (`photos/merge-fronts.mjs` `columns` and `colours`, version 0.9.19): windows read from street photos are set in the columns and floors that two or more floors agree on; a window and its shutter read as two become one; columns of shutters are left out. The colour of the light in each photo is taken from white road paint and window frames where there are some (else from the street), before the wall colour is read; a wall colour counts only where two photos agree.

   **Facade detail at measured places** (`web/src/scene/facade.js`, version 0.9.20): on fronts whose floors were measured from photos, string courses run along the measured sill lines, measured windows get surrounds and (tall, narrow, upper floors) railings, and a cornice sits on the measured wall top, also under mansards. The shapes are rules and marked so; their places are measured. Wall colours are read from the sunlit part of the wall where a photo shows sun and shade on it.

   **Roofs and walls under hipped roofs** (version 0.9.22): roof pieces of one building that the laser gave nearly the same slope are made one plane, ridges and valleys are closed, slivers join their neighbour (`evenRoofs`, `web/src/data/laserRoofs.js`). Roof tiles are laid along the eave of each plane. Buildings with a laser roof of rings keep ordinary modelled walls and windows under it.

   **Reading whole places, and a better reader** (version 0.9.21, both off until the user chooses them): "Read all street fronts" counts the fronts of a place and says how long they take before it starts (about 40 s a front, then what the last place really took). It reads at low priority, waits while the graphics card is busy or the laptop runs on its battery, keeps its queue over a restart, and writes fronts.json every 20 minutes so the place improves as it goes. The better reader, Qwen3-VL 2B (1.4 GB, Apache 2.0), is downloaded only when it is turned on (the free disk space is checked first, and the download can be cancelled). It answers boxes like the standard reader, they pass the same two-photos-agree checks, fronts read by the standard reader are read again by it, and every front in fronts.json records which reader saw it (`read`).
9. **Save.** Everything is written to a hidden folder first and renamed at the very end. Stopping, a crash or a power cut therefore never leaves half a place, and never touches a finished one.

The work runs in its own process. Downloads are kept (at most 6 GB, oldest removed first), so building again with other settings needs few new ones.

**When something does not answer.** A download that fails is tried again. If one server is down, the builder uses its second choice where there is one, or leaves that part out and says so in the facts of the place. If the internet is gone altogether, it waits for about a minute; if the connection comes back, the build goes on, and otherwise it stops and leaves nothing half made.

In the Netherlands the points are replaced by two ready-made grids of heights every 0.5 m: one with everything on it, one of the bare ground. The steps after that are the same.

## Larger than 800 m: sections

A larger place is cut into sections: the squares of the web map at level 16, 300 to 600 m wide depending on the country. Each is read from the laser scan on its own, with 48 m of extra ground around it, and a house, tree or car belongs to the section its middle is in. So nothing is cut in half and nothing appears twice. Over 14 m across a border the ground of one section passes into that of the next.

What is kept of a section is small (its houses, trees, cars and the ground every metre); the raw points are thrown away. The same squares are used by every place, so a place that is made larger, or a stopped build that starts again, reads only the sections that are new. Up to five are read at the same time, fewer when memory is short.

**Joining.** Draw a region beside a place or across a gap, and choose "Add to" in the Build panel. Edges snap to places nearby; hold Alt to draw freely. The place then has several shapes and is built as one, with one ground. In the Layers panel each shape can be shown, read again or taken out.

| Measured | Dutch place, 1.2 km | American place, 2 km |
| --- | --- | --- |
| Sections | 16 | 25 |
| Time, download | 113 s, 93 MB | 520 s, 1,480 MB |
| Memory at most, size on disk | 1.7 GB, 18 MB | 1.4 GB, 25 MB |
| Houses, trees, parked cars | 3,457, 7,438, 955 | 5,739, 28,464, 5,264 |
| Middle height error of the roofs | 43 cm | 29 cm |
| Step in the ground across a border, middle and 99% | 1.2 cm, 23 cm | 2.2 cm, 30 cm |
| The same inside a section | 1.2 cm, 23 cm | 2.3 cm, 32 cm |
| Houses that seem to stand twice | 7 | 1 |

5 km has not been built. At the speed of the 2 km place it would be about 130 sections: 45 minutes and 8 GB of downloads in the United States, much less in the Netherlands. Over 3 km, streets are drawn flat on the ground.

## The steps, for terrain

1. **Heights** from Copernicus DEM (30 m, or 90 m where no finer file exists), or Terrain Tiles in the United States, where those go back to 10 m surveys of the bare ground. Terrain Tiles are also the fallback. England, the Netherlands, France, Switzerland and Japan publish the bare ground from laser scans; places up to 12 km wide there (6 km in Switzerland) use it.
   The Copernicus heights include houses and treetops. In towns, half of the blurred height of the mapped buildings is taken off, and a smooth ground is laid through the open spots. Compared with the true ground in six English places, 99% of the points were then within 5 to 8 m, against up to 13 m before; the app calls that part estimated. A check afterwards looks for humps left between houses and writes them in the log.
2. **Land cover** from ESA WorldCover (10 m): forest, grass, fields, bare ground, snow, water, built-up.
3. **Map**: rivers, lakes, sea, roads and parks from OpenStreetMap. Water lies flat and never above its banks.
4. **Buildings** from Overture Maps, which is OpenStreetMap plus outlines others found in pictures. At most 30,000 are drawn, the ones nearest the middle. Height, best first: mapped height, mapped floors × a usual floor height, height worked out from pictures, the usual height for such a building. The Properties panel says which one it was.
5. **Cut into tiles.** A tree of squares, each with its own heights, ground kinds and picture, coarse to fine. The viewer loads only the squares it needs, sharper ones near you.

Trees are placed by the viewer, not stored (`web/src/data/evidence.js`). One stands where somebody mapped it, where a sharp photo shows a crown, or, without such a photo, where the 10 m class says trees and the map does not say lawn or square. Only inside mapped woods are gaps filled. Height and kind are guessed.

## Estimates

| What | How it is worked out |
| --- | --- |
| Download | the scan's own list of tiles and their point counts × bytes per point, measured on a few sample tiles; plus map tiles and photos at typical sizes |
| Time | download at the speed of those samples, plus a one-second test of the real calculation on this processor, scaled to the region |
| Memory, disk | formulas fitted to finished builds |
| Graphics memory | measured with six places open; nearly the same for all, because pictures and buffers take most of it |

The panel shows ranges, because the speed of public servers changes by the minute. `pipeline/estimate.mjs` holds the fixed numbers.

### How far off they were

Middle of the estimate compared with the real build, every time with an empty cache. Positive means the estimate was too high.

| Round | Places | Time | Download | Memory | Disk |
| --- | --- | --- | --- | --- | --- |
| First formulas | three American cities | -47% to +18% | +3% to +31% | -34% to -21% | +2% to +6% |
| Corrected, on new places only | three other American towns | +9% to +32% | -1% to +5% | +9% to +16% | -5% to 0% |

In the second round every real value was inside the range shown. The three places had not been used to correct the formulas. All of it was measured on one computer and one connection (Core i7-13700H, RTX 4060 Laptop, 6 to 10 MB per second), so expect larger errors elsewhere. Graphics memory was the worst: the first guess was 0.5 GB and the real value at Ultra quality 1.1 to 1.25 GB.

The time is worth distrusting most. Before downloads ran side by side, the photo server alone took between 29 and 90 seconds, and once it refused.

### How far off they were, terrain

Again with an empty cache. The middle of the estimate is compared with the real build.

| Place | Side | Time: estimate, real | Download | Memory | Disk |
| --- | --- | --- | --- | --- | --- |
| Island | 10 km | 11 to 31 s, 12 s | 6 to 13 MB, 7 MB | 468 to 810 MB, 530 MB | 10 to 30 MB, **10 MB** |
| Fjord | 12 km | 11 to 48 s, 21 s | 19 to 43 MB, 27 MB | 450 to 779 MB, 610 MB | 6 to 19 MB, 16 MB |
| Desert | 5 km | 25 to 97 s, **20 s** | 13 to 31 MB, 19 MB | 550 to 952 MB, 602 MB | 22 to 65 MB, **21 MB** |
| Islands in the north | 16 km | 24 to 75 s, 57 s | 19 to 42 MB, 21 MB | 608 to 1,052 MB, 1,000 MB | 13 to 40 MB, 29 MB |

Bold: at or just below the range, so the build needed less than promised. The lower ends were then moved down a little; that last change was not tested on new places. The largest tests were one of 16 km (42 s, 1.7 GB of memory) and one of 36 km (112 s, 1.8 GB).

### Full detail, version 0.7.0

The land around and the building facts add about 20 MB to download and 130 MB of memory. Estimates for places that were not used for correcting: an American town 59 s, really 48 s; 127 MB to download, really 119 MB; 596 MB of memory, really 614 MB. A Dutch place: 64 s, really 49 s, which was below its range; 48 MB, really 45 MB; 623 MB, really 677 MB.

### Version 0.8.0, on several cores

Time now counts the threads this computer can use, and memory counts what each thread needs. Two places that were not used for correcting, with empty caches:

| Place | Time: estimate, real | Download | Memory | Disk |
| --- | --- | --- | --- | --- |
| High mountains, 14 km of terrain | 7 to 33 s, 9 s | 13 to 32 MB, 20 MB | 775 to 1,341 MB, 1,019 MB | 6 to 20 MB, 15 MB |
| American town, 444 m from a laser scan | 31 to 127 s, 49 s | 104 to 187 MB, 128 MB | 663 to 1,193 MB, 1,106 MB | 21 to 32 MB, 27 MB |

The first install test of 0.8.0, a 384 m Dutch place, needed 863 MB of memory where 407 to 732 MB had been promised: the Dutch estimate did not count the threads. It does now.

### Version 0.9.0, dense cities without the long wait

Finding the street of each house compared everything with everything. Around one large city, with 54,000 buildings, that took 55 seconds, during which the builder could not even listen to its downloads. It now looks only nearby: 0.8 seconds, and the same answer to the last digit in four places. A build there with nothing on disk went from 78 to 19 seconds. The time estimates were lowered a little to match. Four places that were not used for that, with empty caches, all inside their ranges:

| Place | Time: estimate, real | Download | Memory | Disk |
| --- | --- | --- | --- | --- |
| Dutch city A, 420 m | 20 to 83 s, 24 s | 31 to 55 MB, 42 MB | 742 to 1,335 MB, 909 MB | 15 to 26 MB, 20 MB |
| Dutch city B, 360 m | 19 to 82 s, 21 s | 31 to 56 MB, 37 MB | 715 to 1,287 MB, 949 MB | 13 to 24 MB, 17 MB |
| American city A, 420 m | 33 to 129 s, 35 s | 144 to 250 MB, 181 MB | 665 to 1,197 MB, 1,088 MB | 20 to 31 MB, 27 MB |
| American city B, 420 m | 25 to 124 s, 48 s | 84 to 153 MB, 101 MB | 654 to 1,177 MB, 1,162 MB | 20 to 31 MB, 27 MB |

The real times lie near the lower end, because this connection is fast.

In the middle of one American city the app refused: the index lists three scans there, but they have almost no points at that spot. That is the right answer, but the map of what can be built does not know it in advance.

### Two builds inside the app (version 0.6.0, before the far land and the building facts were added)

| | Hill suburb (444 m) | City centre (444 m) |
| --- | --- | --- |
| Character | old houses on a wooded hill | downtown towers |
| Built | 154 buildings, 2,232 trees, 121 cars | 137 buildings, 478 trees, 279 cars |
| Time, estimated and real | 23 to 108 s, 30 s | 40 to 126 s, 59 s |
| Download | 53 to 99 MB, 65 MB | 125 to 211 MB, 152 MB |
| Memory | 352 to 633 MB, 386 MB | 368 to 662 MB, 480 MB |
| Disk | 10 to 16 MB, 13 MB | 10 to 16 MB, 13 MB |

## What is real and what is not

Measured: ground, building heights and roof shapes, where trees and cars stand and how big they are, roof colours from the photo. From the map: outlines, streets, some addresses. Invented: every window, door, wall material and most wall colours.

Windows, doors and wall colours follow a usual look per region (`web/src/scene/styles.js`): brick around the North Sea, plaster and wood in the Alps, siding and brick in North America, and so on. Where no region fits, houses stay plain. A mapped material, colour, floor count or roof shape always wins. Tall offices get glass or stone fronts. Wooden houses with bay windows are used in the city of the example only. These looks are rough guesses by country; a village street in Japan gets plain boxes.

### Fronts

`web/src/scene/facade.js` builds every ordinary front with real depth: holes in the wall with the glass set back, sills, bands, cornices, pillars, and shop windows where the map has a shop. Which kind of front it is follows the material on the map, then the buildings close by, then what is usual. The panel on the right says which of these it was. Since 0.9.33 `web/src/scene/edges.js` adds gutters, downpipes, eaves, door leaves and the places where rain leaves dirt, and `web/src/render/rooms.js` draws the rooms behind the glass and the dirt itself. Since 0.9.34 `web/src/scene/crossing.js` finds how far the glass can go back before another wall is in the way, and `web/src/scene/lampShadow.js` draws the shadows in lamp light.

Since 0.9.35 `web/src/scene/design.js` gives each building a style out of about twenty, for example an English terrace over a pale ground floor, a Dutch brick house, a block of pale stone, a newer block of flats or an office with posts. The style follows from the kind of front, the country, the use, the year and the height. Street photos of up to five buildings close by, where a place has them, steer the shape of the windows, their spacing and whether windows have railings; they need not show the building itself. The front is then divided into bays, and each bay gets its windows, which differ from floor to floor. `web/src/scene/fittings.js` draws window bars, heads, railings, balconies, steps, porches and pillars. `web/src/scene/towers.js` gives very high and glass buildings a base with deep openings and an entrance, posts and floor edges, and a top with slats.

All of that is invented and marked so. Windows and doors read from a photo of the building keep their place, and outline, height and roof are never changed. Balconies are drawn only on kinds of building that usually have them, and not on fronts with shops. Oriel windows, fire stairs, gables and turrets are still not drawn unless a photo, the map or the laser shows them.

Since 0.9.36 `web/src/data/level.js` sets flat roofs that touch and nearly have the same height to one height, and the houses joined that way share floors, design and tint. `web/src/scene/fit.js` keeps the parts of a front from running through each other, and `web/src/scene/roofTop.js` builds the edges of flat roofs and the small things on them.

`web/src/data/oneRoof.js` decides for joined houses together. Pitched roofs in one row get one pitch, one ridge height and one ridge line, which goes on round a bend; a step stays only where it is more than 0.9 m and measured on both sides, or more than 1.7 m otherwise. A roof that stands across its row without a sure measurement turns with the row. The houses under one ridge have one roof colour, the middle one by area, and a yellow tint without red in it is taken out. A colour or material that the map names is kept.

### Rules before data

Since 0.9.37 data says what there is and roughly where, and a list of rules says what it may look like (`web/src/rules/index.js`). `lines.js` cleans the lines of streets, `passes.js` looks at fences, paint, front paths and trees, and `finish.js` takes a last look before anything is drawn. A rule moves or trims as little as it can. What was measured or mapped is never thrown away whole for a rule; what the app made up may go.

### Churches

Laser first, then the map, then a rule. Towers and spires come from the laser in every place that has it (`pipeline/towers.mjs`). Without it a mapped tower counts, or a small square end of the outline. The body is a nave with lower aisles only where nobody measured the roof. Nothing is made up that nothing hints at: such a church has no tower.

### Which buildings are built

All that stand in the square, also outside the outline somebody drew, because the streets and the ground fill the whole square too. `pipeline/ledger.mjs` compares the result with the map: each outline that was not built is written into `about.json` under `ledger` with the reason, and a square of 100 m that misses more than 2% without a reason is a warning in the build log. A building that the laser did not see is built with the height on the map. Only an outline about which the map knows nothing else, at a spot where the laser shows open ground, is left out.

### Rivers

A laser takes the surface of a river for flat ground, at whatever the tide was that day. Inside a detailed square the outline of the water on the map wins: there the ground becomes water, level with the river around the square. The height of the bank is measured; the look of the river wall and its parapet is invented, and so are the height and shape of a bridge. The place of a bridge and of its piers comes from the map.

### What is checked when a place opens

`web/src/data/sound.js` looks at the buildings, `web/src/data/check.js` at everything in the streets. The Console lists what they found, with counts.

- A part of a building with nothing below it is set down on the roof or the ground under it. Thin canopies stay.
- A roof that is far too steep or high for its width is lowered, unless the laser fitted that very roof.
- A "tree" that is wide and flat on top is a roof or a canopy and is left out. In scans with about one point per square metre, so is a low wide thing on a paved square.
- Trees, cars, lamps, signs, shelters and hedges may not stand in each other, in a wall or on the carriageway. Measured things win. Others are moved a little; predicted ones are left out when there is no room.
- No car stands on a marked crossing or in a junction. One that the scan caught there slides along the kerb, or is left out and counted.
- A scan from above cannot see under trees. Where the map says that people park along a street, cars are added there and marked as predicted.
- Where haze makes all roofs of a place bluish, their middle colour is taken as grey. A grey roof in the picture then wins over a coloured one on the map.
- Ground in American places that is clearly warmer than the grey of the streets is drawn as bare earth. Beds, scrub and the ground under close trees in a park become mulch with bushes. Every single bush is made up (`web/src/scene/shrubs.js`).
- Very slim tall trees in a park are drawn as conifers. That is a guess from their shape.
- Give-way lines and signs stand where a road meets the edge of the one it joins.
- Streets and pavements are smoothed over 5 m, so that the noise of the scan does not show as bumps. Slopes stay, and steps of more than 28 cm stay sharp.

Buildings are never removed, and a car that a precise scan saw is moved along the kerb first. These are rules of thumb. They can move or drop something that was right.

### Known faults

Other things the app gets wrong in terrain places: bridges have invented heights, a lake's level can be off by a metre or two, and the satellite picture is from 2016.

Other weak spots:

- Photo shadows are corrected, not removed perfectly: roofs that lay in deep shade have less certain colours.
- The map tiles have no building names and no single mapped trees, and many houses have no address.
- Buildings newer than the scan are missing. A building that the scan shows and the map does not have is built as a plain rectangle with its measured height; smaller or uneven shapes are left out, and the Console says how much area that is.
- Blocks in the distance: where trees hang over small houses the coarse scan sees the treetops. Such blocks are now held to a usual height, which is a guess.
- Elevated railways and bridges are not modelled as such.
- Scans of open water, or without ground labels, are refused with an explanation.
