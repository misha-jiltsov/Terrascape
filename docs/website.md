# The website

The viewer without the builder: it shows the example place, the globe and any `.place` file a visitor opens. Building needs the desktop app, and the page says so. Opened places stay in the storage of the visitor's browser (`web/sw.js` hands them to the viewer); nothing is uploaded anywhere.

```
node tools/make-site.mjs --app https://address/of/the/download
```

This writes `site/` (about 270 files, 41 MB, none above 25 MB). It is only plain files, so any static host works. `--app` is optional. The script never uploads.

`_headers` limits the page to its own files and the map services in `web/earth/sources.json`.

The Earth view asks the map services directly, from the visitor's browser. Their rules are in [data-sources.md](data-sources.md). The search (Nominatim) allows one question a second for all visitors together; if the site becomes popular, switch it off in `web/earth/sources.json` or use a search server of its own.

The first visit takes a while on a weak graphics chip, because the browser prepares the shaders once: 56 s on an Intel Iris Xe, 22 s from then on.
