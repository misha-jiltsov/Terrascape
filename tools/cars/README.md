# Cars: the models and the network that picks their type

1. `make_cars.py` makes the ten car types in Blender (4.0 or newer) from their measures. No real make is copied. It writes `web/cars/models.bin` (near and far models) and `heights.json` (each car as a scan from above sees it).
   In Blender's Scripting tab, or through Blender MCP:
   ```python
   exec(compile(open('tools/cars/make_cars.py', encoding='utf8').read(), 'make_cars.py', 'exec'))
   run('web/cars/models.bin', grids='heights.json')
   ```
   `run()` without anything only shows the cars, in a scene of their own called "Terrascape cars".
2. `train_types.mjs` teaches the network from simulated scans of those models and writes `web/cars/types.json` with its test results:
   ```
   node --max-old-space-size=1024 tools/cars/train_types.mjs heights.json web/cars/types.json 5
   ```

To add a type: give it a line of measures in `T` in `make_cars.py`, a length and a share in `train_types.mjs`, a name in `web/src/scene/carShapes.js`, and run both again.

There are no labelled scans of parked cars to test with, so the results count for simulated scans only.
