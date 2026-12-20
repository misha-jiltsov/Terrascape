# Results of version 0.9.0

What was measured, how, and what the numbers do not say. Everything was measured on one laptop (Core i7-13700H, 16 GB) with two graphics chips: the weak one inside the processor (Intel Iris Xe) and a separate card (RTX 4060 Laptop, 8 GB). Another computer will give other numbers.

## Speed

The built-in speed test flies the same paths every time. Each number is the middle one of three runs, with the lowest and highest in brackets. "Slowest 1%" is the average speed of the slowest hundredth of all frames. Window 1584 × 861, sun at 15:00 on 21 June. The screen allowed about 126 frames per second, so nothing can score higher.

**Intel Iris Xe, Medium**

| Place | Average, fps | Slowest 1%, fps | Longest frame, ms | Frames over 33 ms | Opens in, s | Graphics memory | Main memory |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Alamo Square | 92 (90 to 93) | 57 (51 to 58) | 24 (24 to 40) | 0 (0 to 1) | 2.9 (2.9 to 3.2) | 982 MB | 2.4 GB |
| City centre | 112 (112 to 115) | 62 (58 to 62) | 17 (16 to 24) | 0 | 3.6 (2.5 to 3.8) | 541 MB | 1.5 GB |
| Mountain valley, 30 km | 119 (118 to 124) | 26 (23 to 63) | 238 (16 to 261) | 10 (0 to 12) | 2.6 (2.5 to 2.9) | 1,006 MB | 2.4 GB |
| Old town, laser scan | 97 (96 to 100) | 57 (56 to 60) | 24 (24 to 25) | 0 | 4.6 (4.6 to 4.9) | 641 MB | 1.7 GB |
| Old town, terrain | 114 (113 to 115) | 35 (34 to 35) | 324 (317 to 326) | 3 (2 to 3) | 1.6 (1.5 to 1.6) | 633 MB | 1.4 GB |

**RTX 4060 Laptop, Ultra**

| Place | Average, fps | Slowest 1%, fps | Longest frame, ms | Frames over 33 ms | Opens in, s | Graphics memory | Main memory |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Alamo Square | 113 (112 to 113) | 61 (60 to 61) | 24 (18 to 24) | 0 | 3.1 (2.4 to 3.5) | 1,336 MB | 2.3 GB |
| City centre | 125 (125 to 126) | 89 (87 to 90) | 16 (16 to 23) | 0 | 3.1 (2.7 to 3.2) | 1,197 MB | 2.0 GB |
| Mountain valley, 30 km | 121 (121 to 123) | 56 (53 to 59) | 32 (24 to 48) | 0 (0 to 2) | 2.7 (2.3 to 2.9) | 1,737 MB | 3.7 GB |
| Old town, laser scan | 125 (125 to 126) | 91 (88 to 106) | 16 (16 to 19) | 0 | 3.9 (3.7 to 4.5) | 1,312 MB | 2.3 GB |
| Old town, terrain | 125 | 71 (70 to 72) | 24 (24 to 48) | 0 (0 to 1) | 1.8 | 1,574 MB | 3.5 GB |

### Since the first version

Only Alamo Square existed in 0.1.0. That version had no speed test and no quality levels, so today's test was flown through it.

| Chip | Version | Average, fps | Slowest 1%, fps | Longest frame, ms | Opens in, s |
| --- | --- | --- | --- | --- | --- |
| Intel | 0.1.0 | 58 (57 to 61) | 37 (37 to 40) | 40 (27 to 40) | 3.0 (2.9 to 3.0) |
| Intel | 0.9.0 | 92 (90 to 93) | 57 (51 to 58) | 24 (24 to 40) | 2.9 (2.9 to 3.2) |
| RTX 4060 | 0.1.0 | 126 | 109 (103 to 109) | 17 (16 to 32) | 2.9 (2.3 to 3.0) |
| RTX 4060 | 0.9.0 | 113 (112 to 113) | 61 (60 to 61) | 24 (18 to 24) | 3.1 (2.4 to 3.5) |

On the weak chip the app became faster. **On the strong card it became slower**: Ultra draws more than 0.1.0 did, and uses 1,336 MB of graphics memory where 0.1.0 used 800. The two versions do not show the same picture, so this compares what a visitor gets, not the same work.

### What these numbers hide

- **The first visit on the Intel chip can stop once for about 0.3 seconds**, in terrain places. The graphics driver seems to prepare something then, and keeps it for next time. In five runs of the old town as terrain that did not follow a change of chip, the longest frame was 30 to 42 ms. Right after a change it was 297 to 326 ms. The three rounds above changed chips all the time, so the Intel table shows this bad case. It is not solved.
- **A window that is not in front runs much slower**: in two runs with the window behind another one, Alamo Square fell from about 93 to about 60 fps on Intel, and opening took 13 seconds instead of 3. The cause was not searched further than that; probably Windows saves power there. Five early series of tests were thrown away because of it. From then on every run was started alone, and Windows was asked once a second which window was in front. Speed tests of older versions, in [performance.md](performance.md), did not check this, so small differences between versions there say little.
- The flight from the globe down to Alamo Square used to be the slowest moment. Its longest frame went from 134 to about 30 ms on Intel and from 128 to 16 ms on the RTX. Those are a few runs, without the check above.

## Building

Places that had not been built before, with nothing on disk:

| Place | Time | Download |
| --- | --- | --- |
| Dutch city A, 420 m, full detail | 24 s | 42 MB |
| Dutch city B, 360 m, full detail | 21 s | 37 MB |
| American city A, 420 m, full detail | 35 s | 181 MB |
| American city B, 420 m, full detail | 48 s | 101 MB |

Single builds, on a connection of 6 to 10 MB per second. In the installed app two comparable builds took about a minute each. All of them stayed inside the range the app had promised.

## How close to reality

Details and tables are in [generation.md](generation.md). In short:

- **Roofs** in the old town: the typical roof is within 53 cm of the heights in the laser scan. That compares the model with its own source, not with a separate survey.
- **Tall thin shapes** come out too low: the 98 m church tower of the old town is 80 m in the model.
- **Cliffs** in terrain places become steep slopes, because there is one height every 30 m. Waterfalls are not drawn.
- **Houses in terrain places** often have a guessed height. In one harbour town it was known for 541 of 5,202 buildings and worked out from pictures for 1,795.
- **Faces of houses** (windows, doors, often the colour) are invented everywhere. The app shows which is which.

Photos were compared by eye, in three places. Nobody measured anything on site.

## What was tested

By scripts that press the real buttons, on this one computer: first start with and without internet, the search, building a laser place in the United States and one in the Netherlands, a terrain place, stopping a build, cutting the connection during a build, restarting, saving and opening a project, the hand check, the real-or-invented view, the updater without an address, installing and uninstalling. The repository itself has no automatic tests yet.

Found and fixed in 0.9.0:

- A lost connection during a build could leave a finished-looking place without buildings. Now the build stops, says so, and leaves nothing half done.
- A dead connection could keep a build waiting for up to ten minutes without a word.
- A damaged last place kept the app from starting ever again. Now it offers another place.
- Dense cities froze the builder for almost a minute.
- The search showed raw error text without internet.

Still open:

- The installer is not signed, so Windows warns before running it.
- Places can only be built with the Windows app.
- Building with the installed app was only tested on the RTX card, not on the Intel chip.
- The index of American laser scans has gaps.
