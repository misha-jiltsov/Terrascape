# Exporting, importing and place files

Project menu, "Export…": choose whole places, squares drawn on the map of a place, or single buildings, from one or several places. All of it goes into one `.place` file. "Import…", or dropping the file on the window, adds it. The website opens the same files.

## What the file holds

`RPLACE01`, a packed table of contents (position, outline, date, sources and credits of every piece, a checksum for every part), then the pieces. A piece is a complete place: cut out of a bigger one, it opens on its own. Coarser tiles, forest lists and everything else the app can work out again are not stored. Heights are kept to 1 to 2 cm, coordinates to 1 cm, lists column by column with a range coder, pictures as WebP.

| What | On disk | File |
| --- | --- | --- |
| Places of 550 to 1,500 m without a laser model | 4 to 18 MB | 0.8 to 2.8 MB |
| Places from a laser scan, with the town and the land around | 51 to 57 MB | 5.5 to 10.3 MB |
| A square of 390 to 1,050 m out of those, without surroundings | | 20 to 770 KB |
| One building | | 8 to 79 KB |

"With the land around" also takes the town and the land to the horizon along. That is most of the size, so it is off for parts.

## How an import meets what is there

`web/src/share/rules.js` decides, for every piece:

| Case | What happens |
| --- | --- |
| The same data is already there | Nothing |
| It lies inside a place | It goes into that place. The edges of ground and picture are blended over a few metres |
| It overlaps partly | Both become one square place. Where both have something, the better one stays: laser scan before estimate, finer before coarser, newer before older. The window lets you choose the other way |
| It covers a smaller place | One place again, as above |
| It touches nothing | A new place |

A building belongs to the side its middle is on; two outlines on the same spot never both stay. Streets that were cut at the border are joined. The old version goes to the Recycle Bin.

Two places from a laser scan that overlap partly become land with tiles, whose ground is stored a little coarser (1 m instead of 0.5 m). Corners that neither place covered are filled from the town and the land around, when a file has them.

## What may be passed on

Only licences known to allow it get through (`web/src/share/licences.js`): public domain, CC BY, CC BY-SA, ODbL, open government licences. Nothing with NC or ND. Fronts read from street photos are left out one by one when their licence is not clear, and the window says so. Every file carries the credits of its pieces and the ODbL notice for the map data.

## Files from strangers

A file can come from anybody. Names, sizes and numbers are checked, every part has a checksum, texts lose control characters and angle brackets, and the desktop app only writes names a place can have, inside its own folder.

`node tests/share.mjs` cuts, writes, reads and merges the places of this computer (read only) and compares the results: 48 checks on the first place, 10 on each further one.
