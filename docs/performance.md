# How a place stays fast

A 30 km place has about 1,700 pieces of land, up to 30,000 buildings and far more trees than any graphics chip can draw at once. This page says what the app does about that, what it gained, and what it does not do. The numbers come from the built-in speed test, on one laptop (Core i7-13700H, 16 GB) with two graphics chips: the weak one inside the processor (Intel Iris Xe) and a separate card (RTX 4060 Laptop, 8 GB).

## Pieces come and go

| What | Size of a piece | When it is there |
| --- | --- | --- |
| Land | a tree of squares, each split into four finer ones | as fine as needed for its error to stay under 0.5 to 3 pixels on the screen |
| Simple buildings | squares of about 600 m | within the distance of the quality level |
| Full houses | squares of 160 m | near the viewer |
| Forest | squares of 256 m, whole trees in squares of 64 m | within the distance of the quality level |

Loading, unpacking and building shapes happen in background workers (`web/src/stream/worker.js`). The page itself only hands finished pieces to the graphics chip, a little per frame, the important ones first. Coarse land is shown until finer land has arrived, so there are no holes.

**What still stays in memory as a whole:** the heights of the place as numbers (at most 2049 × 2049, 16 MB, and 8 MB more in each of two workers), what grows on each square, and the list of buildings with their facts. Walking, clicking and shadows need them everywhere. Everything that is drawn comes and goes.

The compact laser places (420 to 600 m) are loaded completely, because all of it is near. Their houses and trees are now cut into blocks, so that those outside the view are not drawn.

## Not drawing what nobody sees

- Every piece is checked against the edges of the view.
- **Hidden by mountains** (`web/src/scene/horizon.js`): for every direction the app remembers how high the land reaches, and skips pieces behind it.

Tested at nine spots in the mountain valley on the Intel chip, with and without: the two pictures differed in no pixel, and a frame took 8.4 ms instead of 12.9. It helps most in the valley (3.7 instead of 7.3 ms) and least high above it. It is switched off while the second camera is open, because that one stands somewhere else.

Skipping houses behind other houses was not built. In the cities here, terrain, trees and the far city cost more than the buildings do.

## Graphics memory

- **A budget.** 60% of the memory of a separate card. Chips without their own memory get 12% of the computer's memory, at most 2.5 GB. It can be set by hand. When other programs leave little, it shrinks.
- **Letting go.** Above the budget, the pieces that were not looked at for longest go first. If what is in view does not fit, distances shrink until it does.
- **Compressed pictures.** Pictures of the land stay compressed in the graphics chip (BC1, an eighth of the size), with smaller copies for the distance.

The compression is done in the background workers while loading, about 11 ms per picture of 512 pixels, and not when a place is built. Stored that way, a tile would take about 175 KB on disk instead of 35 KB, every existing place would need to be built again, and a KTX2 decoder would have to be shipped. The cost is a small loss: 43.8 dB for a satellite tile and 34.1 dB for a sharp aerial photo, which can be seen only when looking for it. Chips that do not know this format, mostly in phones, get plain pictures.

## Automatic quality

Auto starts with a guess from the name of the graphics chip, its memory, the processor and the computer's memory. From then on only measurements count: the real time the graphics chip needs, where the browser tells it, the time the page itself needs, and how many frames came late.

- Too slow: it lowers the resolution, then the distance of fine detail, then the level.
- Room to spare: the same steps back up, but only while the view stands still, and judged by the heaviest view of the last 30 seconds. An earlier version without this rule went up in the middle of a flight on the Intel chip and caused a pause of 0.4 seconds.
- A level that was too slow is not tried again for five minutes.

Every change is listed in the Performance panel with its reason. Resolution, distant detail, shadows, plants and graphics memory can each be set by hand; those values win.

## The realistic look (0.9.23)

An optional look, **off unless chosen** (Quality menu, or the Realistic look section of the Properties panel). Off draws exactly what was drawn before. Balanced and High switch on three parts, and each can be switched on its own:

- **Sun through the leaves** (called "Real leaves and bushes" before 0.9.32): a finer leaf picture (single leaves with veins on twigs), sun shining through leaves seen against the light, leaves not all of one green. Until 0.9.31 it also gave bushes three times as many leaf cards; now they are the same in every look.
- **Relief on brick, stone and tiles**: the joints of bricks and stone courses sink into the wall and each row of roof tiles stands proud, by bending the light in the shader. Up to 45 m away, and only where a brick is at least about 8 pixels high, so far walls do not shimmer.
- **Sharper, softer shadows**: the sun's shadow map twice as wide and high (at most 4096 pixels in Balanced, 8192 in High) with soft edges, so leaves throw dappled shadows. A graphics chip that shares the computer's memory (such as Intel Iris Xe) never gets more than 4096.

Everything is drawn on this computer from code; no texture pack is downloaded.

Measured in hidden windows on the test laptop, Town of brick houses, graphics time per frame (median of 16 readings):

| View | Off | Leaves only | Relief only | Shadows only | Balanced | High |
|---|---|---|---|---|---|---|
| In the park, among 48 trees | 21.9 ms | 24.0 | 22.0 | 21.6 | 24.0 (+9%) | 23.9 |
| Mansion block fronts | 16.0 ms | 16.0 | 16.2 | 15.9 | 16.1 (+1%) | 16.1 |
| Over the roofs | 29.0 ms | 31.0 | 29.0 | 29.2 | 30.7 (+6%) | 30.5 |

The shadow map is only drawn again when the sun or the view moves, so a sharper one costs nothing while you stand still; during a flight High redraws a map four times the size of Balanced's.

## The speed test


In the Performance panel. It flies the same paths every time: looking around in a street, low over the roofs, a circle from above, and for wide places a fast flight over the land. "Slowest 1%" is the average speed of the slowest hundredth of all frames.

**The newest numbers, three runs each, are in [results.md](results.md).** The tables here are older single runs. They did not check whether the window was in front, which changes a lot, so read small differences with care.

Version 0.7.0 against 0.8.0, the same flights at 1584 × 861, sun at 15:00 on 21 June. The screen allows about 126 frames per second.

**Intel Iris Xe, Medium**

| Place | Average | Slowest 1% | Longest frame | Frames over 33 ms | Graphics memory | Main memory |
| --- | --- | --- | --- | --- | --- | --- |
| Alamo Square | 92 → 93 fps | 37 → 60 fps | 32 → 23 ms | 0 → 0 | not measured → 720 MB | 1.9 → 1.6 GB |
| City centre | 111 → 113 | 46 → 58 | 31 → 32 | 0 → 0 | 905 → 555 MB | 1.7 → 1.3 GB |
| Mountain valley, 30 km | 103 → 113 | 51 → 59 | 24 → 32 | 0 → 0 | 1,055 → 982 MB | 2.3 → 2.3 GB |
| Old town, laser scan | 91 → 97 | 35 → 50 | 32 → 24 | 0 → 0 | 915 → 631 MB | 2.3 → 1.6 GB |
| Old town, terrain | 96 → 105 | 29 → 40 | 48 → 41 | 10 → 1 | 774 → 668 MB | 2.6 → 1.5 GB |

**RTX 4060 Laptop, Ultra**

| Place | Average | Slowest 1% | Longest frame | Frames over 33 ms | Graphics memory | Main memory |
| --- | --- | --- | --- | --- | --- | --- |
| Alamo Square | 108 → 112 fps | 47 → 61 fps | 27 → 17 ms | 0 → 0 | 1,217 → 1,353 MB | 2.3 → 2.3 GB |
| City centre | 126 → 125 | 105 → 75 | 16 → 17 | 0 → 0 | 1,264 → 1,198 MB | 2.3 → 2.0 GB |
| Mountain valley, 30 km | 120 → 123 | 42 → 54 | 64 → 32 | 3 → 0 | 1,544 → 1,747 MB | 3.6 → 3.8 GB |
| Old town, laser scan | 124 → 126 | 61 → 92 | 24 → 16 | 0 → 0 | 1,566 → 1,300 MB | 3.4 → 2.4 GB |
| Old town, terrain | 113 → 124 | 25 → 59 | 111 → 32 | 18 → 0 | 1,555 → 1,583 MB | 3.4 → 3.5 GB |

What did not get better: at Ultra the wide places use slightly more graphics memory than before, because the finer land and the larger distances are worth more than what compression saves. The city centre's slowest 1% on the RTX is lower than before. The distance of a few frames per second between two runs means nothing.

These are single runs. One extra run, not in the table, had 20 late frames (the longest 321 ms). It started right after another test had been cut off; two repeats on an idle computer had none. Other programs can still cause pauses that this app cannot prevent.

**A weak computer, imitated:** Intel Iris Xe at Low, with only 256 MB of graphics memory allowed. Mountain valley, 30 km: 122 fps, slowest 1% 61, longest frame 23 ms. Old town, terrain: 117 fps, 56, 40 ms, one late frame. After two errors were fixed that only such a small budget showed, the app stayed within it (254 of 256 MB at High) while letting go of pieces and fetching them again. The processor was still a fast one, so a really old computer will be slower.

## Building on several cores

Unpacking laser points, drawing the map onto the land and writing pictures run in up to five threads. Two threads of the processor are always left free. The builder also runs at a lower priority than the window.

| Same data, downloads already on disk | Before | After |
| --- | --- | --- |
| Mountain valley, 30 km | 42 s, 1.1 GB of memory | 21 s, 1.6 GB |
| City centre, 600 m, laser scan | 64 s, 0.9 GB | 37 s, 1.2 GB |

The finished files were compared and are the same, apart from the time and memory they record. A first build also has to download, and that part depends on the servers. While the app built the 30 km place, a flight on the Intel chip ran at 66 frames per second, against 68 without a build; each had one late frame.

## WebGPU

Not used. Both chips here offer it, and the panel shows whether yours does. Most materials in this app are changed by hand-written shader code for WebGL, which Three.js' WebGPU renderer cannot run; all of it would have to be written again. The graphics chip is limited here by the number of triangles and pixels, which WebGPU would not change by itself. Its compute shaders could one day sort out hidden pieces on the chip.

### Changes in 0.9.24

New part: **reflections in windows and cars**. The shadow part now draws shadows near you more finely, with soft edges that work (those described for 0.9.23 did not). Measured again while another program kept the graphics chip busy at 97%, so the times are about three times those above and only the differences count:

| View | Off | Relief and reflections | Balanced | High |
|---|---|---|---|---|
| In the park | 65.6 ms | 66.4 | 72.6 (+11%) | 69.9 (+7%) |
| Mansion block fronts | 47.3 ms | 48.7 | 54.3 (+15%) | 51.5 (+9%) |
| Over the roofs | 96.5 ms | 98.2 | 98.0 (+2%) | 89.3 |

Readings of the same view differed by up to 9% from run to run. With the look off, 0.9.23 and 0.9.24 took the same time in two rounds (front 47.2 and 51.7 ms against 50.1 and 47.9; park 67.0 and 68.7 against 69.6 and 66.3).

## Photo textures (0.9.25)

Fifteen pictures of colour and fifteen of relief, 6.6 MB on disk, held on the graphics card in two stacks: 512 pixels each in the usual look (about 42 MB) and 1024 with Balanced or High (about 168 MB). These two sizes are worked out, not measured.

Measured by switching them on and off seven times each inside one page (1024 pixels, Town of brick houses, graphics time per frame, median). Separate runs could not be compared, because the laptop slowed down as it got hot:

| View | Without | With |
|---|---|---|
| In the park | 40.9 ms | 41.5 |
| Mansion block fronts | 39.7 ms | 39.5 |
| Over the roofs | 90.3 ms | 89.6 |

The difference is smaller than the spread between readings.

## Trees with limbs and bark (0.9.26)

Compared with 0.9.25, in separate runs in the order old, new, new, old; graphics time per frame, both runs of each:

| View | 0.9.25 | 0.9.26 |
|---|---|---|
| Park, Town of brick houses | 27.9 and 25.8 ms | 28.3 and 27.9 |
| Among trees, near a birch | 23.4 and 21.2 ms | 26.0 and 25.9 |
| Among planes, High look | 28.0 and 26.0 ms | 27.0 and 26.4 |
| Small town from above | 22.7 and 15.4 ms | 14.7 and 15.2 |

So about 0 to 4 ms more among many trees. The first reading of the small town of 0.9.25 is an outlier. The strength of the light in leaves and the height of the lowest limbs were changed slightly after these runs. Trunks with limbs are drawn only for squares close to the viewer (about 37 m at the usual setting); farther away a trunk is a simple tapered shape.

## Hyper-real (0.9.27)

Compared with the High look by switching between the two five times inside one page, at High quality, standing still (Town of brick houses, 1600 x 900, RTX 4060 Laptop, graphics time per frame, median; both with the 2048 pixel textures):

| View | High | Hyper-real |
|---|---|---|
| Mansion block fronts | 22.3 ms | 27.2 |
| In the park | 32.5 ms | 38.2 |
| Over the roofs | 49.8 ms | 50.3 |

While you move, shadows are drawn again a few times a second. Frames in which that happened took about 57 to 64 ms in both looks; how much more Hyper-real needs in exactly those frames could not be told apart here. The textures at 2048 pixels take about 360 MB on the graphics card and their relief about 90 MB, the pictures it draws into about 100 MB, and the shadow maps about 150 MB. These sizes are worked out, not measured.

## Photos (0.9.28)

From the click to the finished photo, one reading each, RTX 4060 Laptop, in a window of 1600 x 900:

| View | Photo | Time |
|---|---|---|
| Street, Town of brick houses | quick, 2560 x 1331 | 6.6 s |
| Street, Town by the sea | quick | 6.2 and 6.8 s |
| Street, Town by the sea, evening | quick | 6.1 s |
| Park, Town of brick houses, coming from the Off look | quick | 15.8 s |
| Street, Town of brick houses | fine, 3840 x 1997 | 25.2 s |

## Cars (0.9.29)

What the parked cars cost on the graphics card, Town by the sea, a street with cars on both sides, RTX 4060 Laptop. Milliseconds with cars minus without, in the same page, medians of five, two runs of each version taken in turns:

| Look | 0.9.28 | 0.9.29 |
|---|---|---|
| Off, standing still | 1.9 (the other run was disturbed) | 3.6 and 1.1 |
| Off, shadows redrawn every frame | 4.1 and 4.7 | 6.1 and 6.1 |
| Hyper-real, standing still | 0.4 and 1.5 | 1.7 and 2.4 |

The readings for Hyper-real with shadows redrawn were not usable. A near car has about 10,000 triangles and a far one about 1,750. The models are a file of 1.6 MB, the network one of 67 kB.

## Street lamps (0.9.30)

What lamp light costs on the graphics card at 22:30, RTX 4060 Laptop. Milliseconds a frame, lamps off and on in the same page, taken in turns, middle of five medians:

| Street | Look | Off | On |
|---|---|---|---|
| Town of brick houses, own scan | Hyper-real | 27.3 | 31.4 |
| Town of brick houses, own scan | Balanced | 20.6 | 24.5 |
| Town by the sea | Hyper-real | 23.0 | 25.8 |
| Town by the sea | Balanced | 17.5 | 20.2 |

By day there was no difference to 0.9.29 that stood out from the noise (Town by the sea, Balanced, 17.5 to 19.1 ms before and 17.6 to 18.2 ms now). Each spot looks at four lamps at most, and only the strongest makes a highlight.

## Trees (0.9.31)

A whole frame with the old trees (0.9.30) and the new ones, quality High, RTX 4060 Laptop, milliseconds, middle of three medians:

| View | Look | 0.9.30 | 0.9.31 | Without any trees |
|---|---|---|---|---|
| Town of brick houses, park | Balanced | 34.8 | 35.6 | 19 |
| Town of brick houses, birches | Balanced | 32.8 | 33.7 | 18 |
| Town of brick houses, conifers | Balanced | 37.2 | 35.0 | 17 |
| Town of brick houses, under trees | Balanced | 36.0 | 33.6 | 16 |
| Town of brick houses, under trees | Hyper-real | 43.5 | 44.8 | 22 |
| Small town, from above | Off | 21.5 | 21.2 | 18 |
| Small town, in the trees | Balanced | 25.7 | 24.8 | 16 |

Trees are the dearest part of a green place: up to half of a frame.

## Hedges and bushes (0.9.32)

A whole frame, measured as above, quality High, Balanced look, RTX 4060 Laptop, milliseconds:

| View | 0.9.31 | 0.9.32 |
|---|---|---|
| Town of brick houses, 2 m from a long hedge | 25.0 | 28.3 |
| Town of brick houses, 4 m from a long hedge | 26.7 | 29.1 |
| Town by the sea, 4 m from a long hedge | 22.9 | 24.7 |
| Town by the sea, bushes | 26.1 | 24.4 |
| Town by the sea, many bushes | 32.0 | 27.7 |
| Small town, beside the brook | 22.2 | 22.3 |

At most 700 patches of hedge have folded sprays and 3,200 have flat ones, so many hedges cost no more than a few. The bed of the brook in the small town takes about 0.1 s to work out while the place loads.

## Fronts from close by (0.9.33)

A whole frame, measured as above, quality High, look Off, RTX 4060 Laptop, milliseconds (the middle one of three runs):

| View | 0.9.32 | 0.9.33 |
|---|---|---|
| Town of brick houses, 4 m from a brick front | 24.3 | 25.7 |
| Town of brick houses, 9 m from a brick front | 26.1 | 25.6 |
| Town of brick houses, the same at night | 28.6 | 29.5 |
| Town of brick houses, a row of houses | 26.3 | 26.7 |
| Canal town, a house | 21.5 | 20.2 |
| Canal town, a shop and its roof edge | 20.8 | 21.1 |
| Town by the sea, a house | 27.6 | 25.7 |
| Small town, old town | 20.1 | 18.2 |
| Small town, a street of shops | 17.1 | 19.3 |
| City with towers, flats | 19.8 | 20.7 |

Differences of 1 to 2 ms are about what two runs of the same version differ by. The rooms are worked out only for panes within 95 m, and frames, pipes and dirt are only drawn in blocks near the viewer.

## Shadows in lamp light (0.9.34)

A whole frame, measured as above, quality High, look Off, RTX 4060 Laptop, milliseconds (the middle one of three runs):

| View | 0.9.33 | 0.9.34 |
|---|---|---|
| Town of brick houses, parked cars by a park, night | 30.9 | 31.4 |
| Town of brick houses, a lamp between two cars, night | 35.7 | 36.7 |
| Town by the sea, cars under a lamp, night | 37.9 | 42.2 (39.8 to 43.4) |
| Town of brick houses, by day | 27.6 | 26.1 |
| City of stone blocks, a shop, by day | 22.5 | 22.9 |
| City with towers, a glass tower, by day | 21.8 | 22.4 |
| City with towers, a glass tower, night | 22.1 | 21.0 |

City of stone blocks and City with towers were measured before the last change to the shadows. When another lamp becomes one of the nearest six, or things around the viewer are put in place, the shadows are drawn again; that one frame takes 3 to 7 ms longer, at most once in 0.7 s for the second reason. They take about 35 MB on the graphics card.

The first version asked for the shadow of each of the four lamps at a spot. That cost 4 ms a frame even with the shadows switched off, because of the longer program alone. Now it is asked once, for the strongest lamp.

## Fronts with structure (0.9.35)

Time for one picture in milliseconds at the High setting, middle of four runs, from the street and from 45 m up. Small parts are drawn only near the viewer, as before. Differences of a few milliseconds are noise on this laptop.

| View | 0.9.34 | 0.9.35 |
| --- | --- | --- |
| Town of brick houses, street / above | 48.5 / 56.2 | 49.6 / 56.9 |
| Town by the sea, street / above | 42.0 / 45.4 | 39.0 / 48.0 |
| City of stone blocks, street / above | 48.4 / 39.0 | 40.3 / 40.6 |
| City with towers, street / above | 36.3 / 33.3 | 33.7 / 34.4 |

## Buildings that fit together (0.9.36)

Time for one picture in milliseconds at the High setting, middle of four runs (Town of brick houses: of eight, in both orders), from the street and from 45 m up. From above, Town of brick houses swung between 43 and 68 ms with one and the same version, so differences of several milliseconds are noise on this laptop. Town of brick houses was slower from above in the first round and faster in the second.

| View | 0.9.35 | 0.9.36 |
| --- | --- | --- |
| Town of brick houses, street / above | 41.4 / 51.8 | 39.7 / 57.6 |
| Town by the sea, street / above | 40.1 / 42.3 | 41.7 / 52.1 |
| City of stone blocks, street / above | 39.7 / 47.7 | 38.7 / 46.1 |
| City with towers, street / above | 35.0 / 47.2 | 38.1 / 38.4 |

## Streets, ground and rules (0.9.37)

Time for one picture in milliseconds at the High setting, middle of four runs, from the street and from 45 m up, both versions in turn on the same places. In nearly every run the times rose from the first to the last, with both versions, so the laptop was slowing down while it was measured. Differences of ten milliseconds say little here.

| View | 0.9.36 | 0.9.37 |
| --- | --- | --- |
| Town of brick houses, street / above | 72.1 / 68.6 | 66.2 / 77.8 |
| Town by the sea, street / above | 56.6 / 70.8 | 51.4 / 64.9 |
| City of stone blocks, street / above | 42.0 / 51.0 | 54.2 / 47.1 |
| City with towers, street / above | 42.7 / 43.3 | 45.5 / 46.5 |

Triangles: from 0.5% fewer to 6% more. Laying out the streets of the largest test place (39 km) takes about 12 seconds in the test, once, when the place opens.

## Churches, kerbs and gardens (0.9.38)

Same way of measuring as for 0.9.37: milliseconds for one picture at High, middle of four runs.

| View | 0.9.37 | 0.9.38 |
| --- | --- | --- |
| Town of brick houses, street / above | 38.0 / 53.1 | 43.6 / 57.9 |
| Town by the sea, street / above | 41.8 / 55.9 | 42.8 / 62.7 |

0.9.38 came out 1 to 7 ms slower in all four views. Triangles are within 0.03% and draw calls within 0.2%, and the four runs of one version differ by up to 23 ms, so this does not settle whether it really is slower.

## Whole roofs and one ground (0.9.39)

Same way of measuring, each version twice on each place in the order old, new, new, old, with nothing else running: milliseconds for one picture at High.

| View | 0.9.38 | 0.9.39 |
| --- | --- | --- |
| Strand, street / above | 26.6 / 34.6 | 26.7 / 34.6 |
| Town of brick houses, street / above | 31.1 / 39.2 | 30.5 / 39.2 |

No difference that matters. One street run of 0.9.39 in Town of brick houses came out at 38 ms; two repeats gave 30.5 again. Triangles and draw calls are up to 1% fewer.

## Passages, yards and shores (0.9.40)

Same way of measuring, each version twice on each place with nothing else running: milliseconds for one picture at High. The Strand was measured in the order new, old, new after the fix below.

| View | 0.9.39 | 0.9.40 |
| --- | --- | --- |
| Strand, street / above | 26.6 / 34.1 | 26.5 / 34.2 |
| Town of brick houses, street / above | 30.3 / 39.0 | 29.7 / 37.2 |

The first measurement was 3 to 9% slower. The ground is left open over a sunken yard, and every spot of the ground was compared with every yard, 20 of them in the Strand. A grid of 32 by 32 squares now says first whether a yard is near at all (`wellGrid` in `data/wells.js`). The softer gravel roofs made no difference that could be measured.

## Shapes for grass and paving (0.9.43)

Milliseconds for one picture at High, in the order old, new, new, old with nothing else running.

| View | 0.9.42 | 0.9.43 |
| --- | --- | --- |
| Strand, street / above | 29.9 and 29.7 / 37.3 and 36.5 | 30.1 and 30.1 / 37.4 and 36.8 |
| Town of brick houses, street / above, first pair only | 31.4 / 38.6 | 33.8 / 39.9 |

The Strand did not change. Town of brick houses is not settled: after the first pair both versions became slower from run to run, up to three times, so the laptop was probably hot or short of power. The first pair says 3 to 8% slower. The shapes are worked out once when a place opens: 0.7 s in Town of brick houses and 2.5 s in the wide Town of brick houses (1.5 km), both measured outside the app.

## Ground with openings (0.9.42)

Milliseconds for one picture at High, Strand, nothing else running. 0.9.42 measured first and last, the others between.

| View | 0.9.40 | 0.9.41 | 0.9.42 |
| --- | --- | --- | --- |
| Street | 26.4 | 27.7 | 27.2 and 27.7 |
| Above | 34.0 | 35.7 | 33.6 and 33.3 |

The slowdown of 0.9.41 had two causes, found by switching one thing off at a time. The openings for sunken yards cost about 0.7 ms in the street and 1.5 ms from above, because the whole ground was drawn with a test for holes. Now only the triangles at a yard are, and each spot looks up its own square. The roofs cut at real steps cost about 1.2 ms in the street and 0.9 ms from above; that shape is kept, so the street is still 3 to 4% slower than 0.9.40. Town of brick houses was measured before the ground was split: street as in 0.9.41, above the same in one run and 12% slower in the other.

## Stepped roofs and grand fronts (0.9.41)

Same way of measuring, in the order old, new, new, old with nothing else running: milliseconds for one picture at High.

| View | 0.9.40 | 0.9.41 |
| --- | --- | --- |
| Strand, street / above | 26.3 / 33.9 | 27.7 / 35.5 |
| Town of brick houses, street / above | 29.7 / 38.0 | 29.2 / 37.2 |

The Strand is about 5% slower, Town of brick houses did not change. The Strand has 2% more triangles (columns, walls between roof levels) and 32 sunken yards instead of 20. Which of the two costs more was not measured.
