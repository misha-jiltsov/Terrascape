# Models for playgrounds, gardens and petrol stations

`make_play.py` makes 17 simple models in Blender (4.0 or later) and writes them to `web/play/models.bin`. They follow the usual sizes of ordinary equipment; no maker's model is copied. The file is loaded by `web/src/scene/playShapes.js`.

Run it without a window. `exec` the script and call `run(out, picture)`, both as full paths:

    blender -b --factory-startup --python-expr "exec(open('make_play.py', encoding='utf8').read()); run('C:/full/path/models.bin')"
