# Contributing

Thank you for looking. This is a small personal project, so a short message before a large change saves both sides time.

The code is under the [MIT licence](LICENSE). Code you contribute will be under it too.

## Getting started

1. Make the Alamo Square files once, as the README describes. They are about 400 MB of downloads and are not in git.
2. `cd desktop`, `npm install`, `npm start`. A change in `web/` shows after Ctrl+R; a change in `desktop/` or `pipeline/` needs a restart.
3. F12 opens the developer tools. `window.place` holds the running app, for example `place.stats()` or `place.go('street')`.

## House rules

- **Say where things come from.** Every material carries a label: measured, estimated or invented (`web/src/data/provenance.js`). `tag()` refuses a material without one. When in doubt, choose the humbler word.
- **Only open data**, without accounts, keys or payment. Check the terms on the provider's own page, write them into `docs/data-sources.md`, and show the credit in the app. Google's 3D tiles are out: their terms do not allow this use.
- **Be polite to public servers**: one clear program name, few requests at a time, keep what was downloaded.
- **No build step and no interface library.** Plain modules that the browser reads as they are.
- **Plain words** in the interface. An error says what happened and what can be done.
- **Nothing blocks the page.** Heavy work belongs in a worker (`web/src/stream`) or in the builder's own process.
- **No secrets, no downloads in git.** `.env`, `data/` and everything generated stay out.

## Before sending a change

- Run the speed test (Performance panel) before and after, on the same place, with other programs closed. Single runs differ by a few frames per second; three runs tell more.
- Look at a laser place and at a terrain place, with "Where shapes come from" switched on as well.
- If places are built differently, compare the files of one place before and after.
- `node tools/licences.mjs` after adding or updating a package.

`node tests/names.mjs` and `node tests/places.mjs` need no data and run in seconds. The other files in `tests/` check a place you have built; each says at the top how to run it.

## Where things are

The table in the README names the folders of the viewer. The steps of the builder are files in `pipeline/`, and `docs/generation.md` describes them in order.
