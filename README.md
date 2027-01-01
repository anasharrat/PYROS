# PYROS · Wildfire research lab

**How much does a simulated fire change when we remove the wind or the slope?** Explore three mountain landscapes in northern Algeria and test how well two statistical models transfer between regions.

[Field notes and results](docs/PYROS-report.pdf) · [Equations and data sources](docs/methods.md) · [شرح المشروع بالدارجة](docs/guide-ar.md)

> Research prototype. All ignitions and fire fronts are hypothetical. The rate model has no calibration against observed fire perimeters. Never use it for warnings, evacuation, dispatch or fire management.

## Run locally

Open **index.html** in a desktop browser. The bundled application requires no API key, package installation or internet connection. WebGL enables 3D. A north-up 2D canvas is available without it.

On macOS, from the project folder:

```sh
open index.html
```

For a single-file build run `python3 tools/bundle.py` and open `dist/PYROS.html`.

### A first experiment

1. Keep Akfadou, the initial ignition and the 24 July 2023 snapshot at 14:00 UTC. The view starts paused at minute 72 so the footprint is visible. Rewind to see ignition.
2. Select **Compare scenarios**. Setting wind to zero changes area reached from 1,366.25 to 905.25 ha. Holding everything else fixed and increasing relative humidity from 7% to 27% yields 805 ha. These are outputs of the chosen formula.
3. Select Yakouren. Compare the effect of removing slope with the result for Akfadou. Drag to orbit, scroll to zoom, click vegetation to move the ignition, or toggle 3D for a plan view.
4. Use **Export run** for a JSON record, 241 one-minute totals, or a CSV with coordinates and arrival times for every grid cell. Empty arrival means excluded or unreached within four hours.
5. Open **Research lab**. Inspect a false alarm, swap the held-out region, then compare the simulator with its 60-minute surrogate. The surrogate supports the original ignition only.

## What transfers?

| Experiment | Withheld region | Result | Comparator |
|---|---|---:|---:|
| Daily fire label, accuracy ↑ | Sidi Bel Abbès | 86.1% | 35.2% |
| Daily fire label, accuracy ↑ | Béjaïa | 73.8% | 48.4% |
| Simulated area, MAE ↓ | Akfadou | 81.44 ha | 195.64 ha |
| Simulated area, MAE ↓ | Djurdjura | 205.59 ha | 281.54 ha |
| Simulated area, MAE ↓ | Yakouren | 210.15 ha | 210.03 ha |

The daily classifier uses 244 historical labels and a training-majority baseline. The surrogate uses 1,260 synthetic runs and a training-median baseline. At Yakouren the simpler baseline slightly wins. Neither experiment validates the map against a real wildfire.

## Implementation

| Path | Role |
|---|---|
| src/spread.js | Directed grid, binary heap, Dijkstra travel times, area accounting |
| src/terrain.js | Three.js mesh, picking, wind trails, overlay and 2D fallback |
| src/app.js | Controls, comparisons, playback, downloads and lab |
| src/emulate.js | In-browser log-area regression |
| tools/terrain.py | Raster extraction and weather snapshots |
| tools/train.py | Weather-only logistic regression in standard Python |
| tools/scenarios.js and tools/emulator.py | Generate training targets and fit site-held-out ridge regressions |
| vendor | Local dependencies, fonts, icons and licenses |

### Reproduce the checks

Use Python 3.12 and Node 22 or newer. All commands run from the repository root.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install numpy==2.3.5
node --test tests/spread.test.js
python -m unittest discover -s tests
python tools/train.py
node tools/scenarios.js
python tools/emulator.py
```

The optional browser test requires Playwright. Run `python -m pip install playwright`, `python -m playwright install chromium`, then `python tests/browser.py`. Set CHROMIUM to an existing executable if desired. Test a standalone build with `DEMO=dist/PYROS.html python tests/browser.py`.

Only to refresh the map, install GDAL CLI with gdal_translate, install the packages in requirements.txt and run `python tools/terrain.py`. It downloads public rasters and archive estimates into cache/. Archive values can be revised. The committed data snapshots are the reference for numerical tests. Rebuild the simulations and surrogate after changing the grid.

### Credits

Elevation from Mapzen Terrain Tiles including SRTM. © ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. Weather data by Open-Meteo. Daily data by Faroudja Abid, UCI. See [full sources and transformations](docs/methods.md#data-sources) and licenses under vendor. The original project code carries no public redistribution grant in this private draft.
