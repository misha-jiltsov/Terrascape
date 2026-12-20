# Terrascape: desktop app

The 3D viewer from `../web` in its own Windows window, built with Electron. It needs no web server. The 3D place works without an internet connection; the globe needs one for anything it has not shown before. The viewer files are used as they are, so a change in `../web` shows up in both the app and the web version.

## Run it while developing

```
npm install
npm start
```

F11 switches full screen. F12 opens the developer tools (only here, not in the installed app).

## Build the installer

```
npm run dist
```

The installer is written to `dist/Terrascape-Setup-<version>.exe`. The version comes from `package.json`. Raise it before each release.

The installer is not code signed, so Windows SmartScreen may warn people who download it: "More info", then "Run anyway".

## Updates

The Project menu has "Check for updates". It is switched off until `update-config.json` names a feed, which is any https address that holds the files the app should update to:

```json
{ "feed": "https://example.com/terrascape/" }
```

To turn it on later:

1. Pick a place for the files. GitHub Releases works (`https://github.com/<owner>/<repo>/releases/latest/download/`), and so does any static web host.
2. Put its address in `update-config.json` and build an installer. People need to install that version once by hand.
3. For each new version, raise `version` in `package.json`, run `npm run dist`, and upload `latest.yml`, the `.exe` and the `.exe.blockmap` from `dist/`.

`npm run dist` never uploads anything. The app never downloads or installs without a click. Downloads are checked against the checksum in `latest.yml`, but because the installer is not signed, anyone who controls the feed controls the update.

## The web version still works

From the project's main folder:

```
python -m http.server 8124 --directory web
```

Then open http://localhost:8124.

## What is in the installed app

- `main.js`: opens the window and serves the viewer files over a private `app://` address. Only files in the web folder can be read.
- `preload.js` and `updates.js`: the short list of things the viewer may ask the app to do, and the updater.
- `tiles.js`: fetches map tiles and search answers for the globe and keeps them in `tile-cache` in the user data folder (`%APPDATA%\Terrascape`). The size limit and an Empty button are in the Performance panel. A file `services.json` in the same folder can switch off or replace the search service, see `../docs/data-sources.md`.
- `builder.js`: builds new places with `../pipeline` in a process of its own, so the window stays smooth. Places are kept in `places` and raw downloads in `source-cache` (at most 6 GB), both in the user data folder. Removed places go to the Recycle Bin.
- `performance.js`: memory and processor use for the Performance panel. On NVIDIA chips it also reads the load and memory from `nvidia-smi`, which comes with the driver. Other chips show "Not available".
- `web` and `pipeline`: copies of `../web` and `../pipeline`.
- The raw laser scan in `../data` is not included.
