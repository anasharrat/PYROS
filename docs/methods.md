# Model specification · 0.1

## Calculating arrival

The index is row-major from the northwest. Columns point east and rows south. A 50 m cell has nominal area 0.25 ha. A 240 × 240 site covers approximately 144 km². The domain uses local degree-to-metre approximations. Camera exaggeration affects only the display.

Each traversable cell has up to eight outgoing edges. Exclude diagonal steps if either side cell is blocked. Let distance d be 50 m or 50√2 m. For cell i, hypothetical still-air speed in m/min is

```text
s_i = 7.3 F_i V_i exp(0.024 (T - 25) - 0.016 (RH - 35))
V_i = exp(1.45 (patch_i - 0.5) + 1.10 (noise_i - 0.5))
```

T is Celsius and RH is percent. V is deterministic heterogeneity, with bilinearly interpolated hash values at six-cell spacing and a cell-level hash, both seeded with 91. Land multipliers F are 1 for trees, 1.12 for shrubs, 1.28 for grass and 0.62 for crops. Other supported codes are 90 (0.34), 95 (0.42) and 100 (0.5). Any remaining class is excluded. These factors are chosen for an illustrative sensitivity exercise.

For unit edge direction e, wind unit vector w pointing toward the flow and wind speed U in km/h:

```text
grade = clamp((z_j - z_i)/d, -0.5, 0.5)
rate_ij = (s_i + s_j)/2 × exp(0.042 U dot(e,w) + 1.85 grade)
cost_ij = d / rate_ij
```

Static positive costs permit Dijkstra's algorithm. The priority queue holds tentative times. Old entries are skipped upon extraction. Each shortest path gives an earliest arrival. Complexity is O((V + E) log V), with at most eight outgoing edges per cell. A cell contributes once at the ceiling of its arrival minute. The front is the area added in the last 14 minutes. Truncate at minute 240. When any edge is reached, totals apply only to the grid. Visual interpolation, grain and illumination do not enter the totals.

Wind, slope and moisture motivate the factors. The coefficients are hand-set, with no fitting to measured spread. For established surface-fire modelling concepts see [Andrews, USDA Forest Service, 2018](https://www.fs.usda.gov/rm/pubs_series/rmrs/gtr/rmrs_gtr371.pdf). PYROS uses its own simplified rule. It omits spotting, crown transitions, suppression, live fuel moisture, changing winds and uncertainty in land classification. Grid anisotropy remains.

## Learning experiments

**A. Daily label classification.** For each direction, one region supplies 122 training days and the other 122 test days. Filter out repeated headings. One western row on 14 July has merged index fields. The first four weather predictors and last label remain usable. We count 138 positive labels in total. Standardize temperature, humidity, wind speed and rain using training statistics only. Fit logistic regression by 1,300 full-batch gradient steps at learning rate 0.12, with a 0.01 weight penalty excluding the intercept. Threshold at 0.5. The comparator is the training-majority label. Daily rainfall may include weather after ignition. This retrospective classification is not a forward forecast. Both regions share the same summer. Regional label prevalence and weather differ.

**B. Simulated area emulation.** Generate 420 independent weather draws per site with LCG seed 725. Fixed ignition cell 34190 and field seed 91. Inputs are uniform before rounding, with speed 0–35 km/h, direction 0–359°, temperature 15–45 °C and relative humidity 5–65%. Simulate 60 minutes. Two Akfadou runs reach the boundary. Keep their finite-domain targets, flag them in the CSV. For each landscape, use the other two for training. Fit log(area in ha) with ridge penalty 0.25 excluding the intercept. Columns appear in tools/emulator.py and src/emulate.js. Exponentiate the fitted output. Measure mean absolute error against the solver and compare with the median training target. A single terrain and ignition pair per test fold confounds those factors. The surrogate has no landscape features. The weather draws are synthetic, and independently sampled extremes may be implausible.

**Next test.** Obtain independently timed fire perimeters, ignition uncertainty and contemporaneous meteorology, reserve entire incidents for testing and compare fixed-horizon intersection over union and arrival errors to a constant-rate spread baseline. Calibrate only on separate incidents. Until then, the connection to measured spread remains untested.

## Data sources

- [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), Skadi tile N36E004, including NASA SRTM. [Source acknowledgments](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Bilinear extraction, rounded metre elevations. The display uses synthetic shading, contour ink and texture noise.
- [Zanaga et al. (2022), ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221), tile N36E003, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). © ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. Resampled to a display grid and aggregated by modal class over six by six display pixels, with ties resolved by smallest code. It cannot establish 2023 fuel conditions.
- [Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api), [license and upstream credits](https://open-meteo.com/en/licence), CC BY 4.0. Includes modified Copernicus Climate Change Service information. The upstream providers do not endorse these simulations. 24–25 July 2023 UTC. Temperature and relative humidity at 2 m, wind speed and direction at 10 m. Add 180 degrees modulo 360 to express wind toward instead of wind from. Model estimates refer to the returned grid coordinate. A selected hour is frozen for four hours, independent of actual incidents.
- [Faroudja Abid (2019), Algerian Forest Fires](https://doi.org/10.24432/C5KW4N), UCI Machine Learning Repository, CC BY 4.0. Original CSV renamed weather.csv. Only four observations per row enter the classifier. No coordinates or fire tracks are inferred from this table.

Third-party components include Three.js r160, Lucide icons, IBM Plex Mono and Space Grotesk. License texts accompany the local assets in vendor.
