# Packages and their licences

Made by `node tools/licences.mjs` from the two lock files. Run it again after changing a package: it stops when a licence is missing or is one it does not know.
Data has its own licences, see [data-sources.md](data-sources.md).

## Inside the app

These travel with the installer. Their licence texts are in `web/third-party.txt`, which is in the app too.
Electron also brings Chromium, Node.js and their parts; the installer puts `LICENSE.electron.txt` and `LICENSES.chromium.html` beside the program.

| Package | Version | Licence |
| --- | --- | --- |
| argparse | 2.0.1 | Python-2.0 |
| builder-util-runtime | 9.7.0 | MIT |
| debug | 4.4.3 | MIT |
| electron | 45.7.0 | MIT |
| electron-updater | 6.8.11 | MIT |
| fs-extra | 10.1.0 | MIT |
| fzstd | 0.1.1 | MIT |
| graceful-fs | 4.2.12 | BlueOak-1.0.0 |
| hyparquet | 1.35.1 | MIT |
| hyparquet-compressors | 1.1.5 | MIT |
| hysnappy | 1.1.1 | MIT |
| jpeg-js | 0.4.4 | BSD-3-Clause |
| js-yaml | 4.3.3 | MIT |
| jsonfile | 6.2.1 | MIT |
| laz-perf | 0.0.7 | Apache-2.0 |
| lazy-val | 1.0.5 | MIT |
| lodash.escaperegexp | 4.1.2 | MIT |
| lodash.isequal | 4.5.0 | MIT |
| ms | 2.1.3 | MIT |
| sax | 1.6.1 | BlueOak-1.0.0 |
| semver | 7.7.4 | ISC |
| three | 0.187.0 | MIT |
| tiny-typed-emitter | 2.1.0 | MIT |
| universalify | 2.0.1 | MIT |

## Only on a developer's computer

**For making the installer:** 258 packages. MIT (193), ISC (33), BSD-3-Clause (9), BlueOak-1.0.0 (7), Apache-2.0 (6), BSD-2-Clause (5), WTFPL OR ISC (1), WTFPL (1), 0BSD (1), (MIT OR CC0-1.0) (1), (WTFPL OR MIT) (1).

**For the command line scripts** in the main folder: 76 packages, some of them for other systems and never installed here. MIT (27), Apache-2.0 (19), BSD-3-Clause (12), LGPL-3.0-or-later (10), Apache-2.0 AND LGPL-3.0-or-later (3), ISC (2), Apache-2.0 AND LGPL-3.0-or-later AND MIT (1), 0BSD (1), (MIT OR CC0-1.0) (1).
The LGPL parts are `libvips`, an image library that `@huggingface/transformers` brings along for the optional street photo script. They are not in the app and not changed.

The street photo script downloads two AI models when it is run: DETR (Facebook) and OWLv2 (Google), both Apache 2.0. Reading the house fronts downloads Grounding DINO tiny (IDEA Research, Apache 2.0, about 0.7 GB). Only if the user turns on the better photo reader (from 0.9.21) does it download Qwen3-VL 2B Instruct (Qwen team, Alibaba Cloud, Apache 2.0) in the 4-bit ONNX build of onnx-community, about 1.4 GB.
