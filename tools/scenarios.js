// Synthetic labels for the emulator. Weather values sampled independently,
// one default ignition per site, no sampling of observed fire perimeters.
const Spread = require("../src/spread");
const sites = require("../data/sites");
let state = 725;
function random() {
  state = (Math.imul(1664525, state) + 1013904223) >>> 0;
  return state / 4294967296;
}
const output = ["site,wind,bearing,temp,rh,area_ha,clipped"];
for (const source of sites) {
  const s = Spread.decode(source);
  for (let i = 0; i < 420; i++) {
    const wind = +(random() * 35).toFixed(1),
      bearing = Math.floor(random() * 360);
    const temp = +(15 + 30 * random()).toFixed(1),
      rh = Math.floor(5 + 61 * random());
    const run = Spread.simulate(s, { wind, bearing, temp, rh, start: 34190, seed: 91 }, 60);
    const { area, clipped } = Spread.stats(run, 60);
    output.push([s.name, wind, bearing, temp, rh, area, +clipped].join(","));
  }
}
require("node:fs").writeFileSync(
  require("node:path").join(__dirname, "../data/scenarios.csv"),
  output.join("\n") + "\n",
);
