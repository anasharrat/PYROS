const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const S = require("../src/spread");
const emulate = require("../src/emulate");
const sites = require("../data/sites");
const params = { wind: 0, temp: 25, rh: 35, bearing: 0, start: 40, seed: 91, uniform: true };
function flat() {
  return { n: 9, step: 50, height: new Int16Array(81), cover: new Uint8Array(81).fill(10) };
}
test("calm uniform arrival equals horizontal and diagonal distance divided by speed", () => {
  const { times } = S.simulate(flat(), params);
  assert.equal(times[40], 0);
  for (const id of [31, 39, 41, 49]) assert.equal(times[id], 50 / 7.3);
  assert.ok(Math.abs(times[50] - (Math.SQRT2 * 50) / 7.3) < 1e-10);
});
test("wind toward east accelerates the eastward edge", () => {
  const a = S.simulate(flat(), { ...params, wind: 20, bearing: 90 });
  assert.ok(a.times[41] < a.times[39]);
});
test("slope changes arrival, flat ablation removes slope response", () => {
  const g = flat();
  g.height[41] = 15;
  assert.ok(S.simulate(g, params).times[41] < S.simulate(g, { ...params, flat: true }).times[41]);
});
test("barriers block spread, including diagonal shortcuts and row wrap", () => {
  const g = flat();
  g.cover.fill(80);
  g.cover[40] = 10;
  g.cover[50] = 10;
  assert.equal(S.simulate(g, params).times[50], Infinity);
  assert.throws(() => S.simulate(g, { ...params, start: 0 }));
  g.cover.fill(80);
  g.cover[8] = 10;
  g.cover[9] = 10;
  assert.equal(S.simulate(g, { ...params, start: 8 }).times[9], Infinity);
});
test("more humidity cannot accelerate spread with other inputs fixed", () => {
  const g = flat(),
    dry = S.simulate(g, params),
    wet = S.simulate(g, { ...params, rh: 75 });
  assert.ok(wet.times.every((v, i) => v >= dry.times[i]));
});
test("active plus earlier area never exceeds the domain", () => {
  const r = S.simulate(flat(), params);
  assert.deepEqual(S.stats(r, 0), { area: 0.25, active: 0.25, clipped: false });
  assert.deepEqual(S.stats(r, 240), { area: 20.25, active: 0, clipped: true });
});
test("all prepared regions have complete inputs and valid coordinates", () => {
  for (const site of sites.map(S.decode)) {
    assert.equal(site.height.length, site.n ** 2);
    assert.equal(site.cover.length, site.n ** 2);
    assert.equal(site.weather.samples.length, 48);
    assert.ok(
      site.weather.samples.every(
        (s) => s.bearing >= 0 && s.bearing < 360 && s.rh >= 0 && s.rh <= 100,
      ),
    );
    assert.ok(S.coords(site, 0)[0] > site.lat);
    assert.ok(S.coords(site, 0)[1] < site.lon);
    assert.ok(S.fuels[site.cover[34190]]);
  }
});
test("default results are deterministic with nondecreasing cumulative area", () => {
  const s = S.decode(sites[0]),
    p = { ...s.weather.samples[14], seed: 91, start: 34190 };
  const r = S.simulate(s, p);
  assert.deepEqual(S.stats(r, 72), { area: 1366.25, active: 401, clipped: false });
  assert.deepEqual(r.times, S.simulate(s, p).times);
  assert.ok(r.counts.every((c, i) => !i || c >= r.counts[i - 1]));
  assert.deepEqual(S.simulate(s, p, 60).counts, r.counts.slice(0, 61));
});
test("surrogate excludes unsupported inputs and reproduces held-out errors", () => {
  const models = JSON.parse(
    fs.readFileSync("data/emulator.js", "utf8").split("= ")[1].trim().slice(0, -1),
  );
  assert.equal(emulate(models.Akfadou, params), null);
  const sums = {};
  for (const line of fs.readFileSync("data/scenarios.csv", "utf8").trim().split("\n").slice(1)) {
    const [name, w, b, t, h, y] = line.split(",");
    const result = emulate(models[name], {
      start: 34190,
      seed: 91,
      wind: +w,
      bearing: +b,
      temp: +t,
      rh: +h,
    });
    assert.ok(result > 0);
    sums[name] = (sums[name] || 0) + Math.abs(result - y);
  }
  for (const [name, model] of Object.entries(models)) {
    assert.ok(Math.abs(sums[name] / 420 - model.mae) < 1e-6);
  }
});
