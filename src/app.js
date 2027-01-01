const $ = (id) => document.getElementById(id);
function icon(name) {
  return (
    '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    icons[name] +
    "</svg>"
  );
}
document.querySelectorAll("[data-i]").forEach((el) => (el.outerHTML = icon(el.dataset.i)));
const controls = [
  ["wind", "Wind speed", "Wind", 0, 55, " km/h"],
  ["bearing", "Wind toward", "Navigation", 0, 359, "°"],
  ["temp", "Temperature", "Thermometer", 5, 50, " °C"],
  ["rh", "Relative humidity", "Droplets", 0, 100, "%"],
];
let grid,
  params,
  run,
  playing = false,
  rate = 2,
  clock,
  timeout;
let minute = 72;
const preset = 14;
const num = (v) => v.toLocaleString("en-US", { maximumFractionDigits: 2 });
const point = (lat, lon) => lat.toFixed(4) + "° N · " + lon.toFixed(4) + "° E";
const opt = (s) => s.options[s.selectedIndex].text;
const view = makeView($("surface"), $("pin"), (id) => {
  if (!Spread.fuels[grid.cover[id]]) {
    notify("Excluded cell · select vegetation");
    return;
  }
  params.start = id;
  compute();
});
function notify(msg) {
  clearTimeout(timeout);
  $("hint").textContent = msg;
  timeout = setTimeout(() => ($("hint").textContent = ""), 2600);
}
function fill(el) {
  el.style.setProperty("--pct", ((el.value - el.min) / (el.max - el.min)) * 100 + "%");
}
for (const [key, label, sym, min, max, unit] of controls) {
  const box = document.createElement("div");
  box.innerHTML =
    '<div class="row"><label for="' +
    key +
    '">' +
    icon(sym) +
    label +
    '</label><output for="' +
    key +
    '" id="' +
    key +
    'Value"></output></div><input type="range" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    (["wind", "temp"].includes(key) ? 0.1 : 1) +
    '" id="' +
    key +
    '">';
  $("sliders").append(box);
  $(key).oninput = () => {
    params[key] = +$(key).value;
    $("weather").value = "custom";
    showInputs();
    pause();
    requestCompute();
  };
}
let scheduled;
function requestCompute() {
  if (!scheduled)
    scheduled = requestAnimationFrame(() => {
      scheduled = null;
      compute();
    });
}
function showInputs() {
  $("source").textContent = opt($("weather"));
  for (const [key, , , min, max, unit] of controls) {
    $(key).value = params[key];
    fill($(key));
    $(key + "Value").textContent =
      params[key] +
      unit +
      (key === "bearing"
        ? " " + ["N", "NE", "E", "SE", "S", "SW", "W", "NW", "N"][Math.round(params[key] / 45)]
        : "");
  }
  document.querySelector("#bearingValue").closest(".row").querySelector("svg").style.transform =
    "rotate(" + (params.bearing - 45) + "deg)";
}
function loadSite() {
  grid = Spread.decode(sites[+$("site").value]);
  $("title").textContent = opt($("site"));
  $("coords").textContent = point(grid.lat, grid.lon);
  $("weather").replaceChildren(
    ...grid.weather.samples.map(
      (s, i) => new Option(s.time.slice(8, 10) + " Jul 2023 · " + s.time.slice(11) + " UTC", i),
    ),
    new Option("Custom conditions", "custom"),
  );
  $("weather").lastChild.disabled = true;
  params = { start: 142 * grid.n + 110, seed: 91 };
  $("weather").value = preset;
  view.load(grid);
  minute = 72;
  setLayer();
  weather();
}
function weather() {
  const { time, ...values } = grid.weather.samples[+$("weather").value];
  Object.assign(params, values);
  showInputs();
  compute();
}
function compute() {
  pause();
  run = Spread.simulate(grid, params);
  $("ignition").textContent = point(...Spread.coords(grid, params.start));
  seek(minute);
  estimate();
}
function seek(t) {
  minute = t;
  $("time").value = t;
  fill($("time"));
  const s = Spread.stats(run, t);
  $("area").textContent = num(s.area);
  $("active").textContent = num(s.active);
  $("elapsed").textContent = t;
  $("edge").hidden = !s.clipped;
  const y = (i) => (36 - (32 * run.counts[i]) / run.counts[240]).toFixed(2);
  const points = Array.from(run.counts, (_, i) => i + "," + y(i));
  $("curve").innerHTML =
    '<defs><linearGradient id="fill" x2="0%" y2="100%"><stop stop-color="#ff6733" stop-opacity=".54"/><stop offset="1" stop-color="#ff6733" stop-opacity=".04"/></linearGradient></defs><polyline points="' +
    points.join(" ") +
    '" stroke="#535b62" fill="none" stroke-dasharray="4,3"/><polygon points="0,39 ' +
    points.slice(0, t + 1).join(" ") +
    " " +
    t +
    ',39" fill="url(#fill)"/><polyline points="' +
    points.slice(0, t + 1).join(" ") +
    '" stroke="#ff743d" stroke-width="2" fill="none"/><circle cx="' +
    t +
    '" cy="' +
    y(t) +
    '" r="3" fill="#ff7b43"/>';
  $("clabel").textContent = "4h";
  view.update(run, params, t);
  if (t === 240) pause();
}
function pause() {
  playing = false;
  clearInterval(clock);
  $("play").innerHTML = icon("Play");
  $("play").setAttribute("aria-label", "Play simulation");
}
function play() {
  if (playing) return pause();
  if (minute === 240) seek(0);
  playing = true;
  $("play").innerHTML = icon("Pause");
  $("play").setAttribute("aria-label", "Pause simulation");
  clock = setInterval(() => seek(Math.min(minute + 1, 240)), 1000 / (rate * 3));
}
$("play").onclick = play;
$("rewind").onclick = () => {
  pause();
  seek(0);
};
$("speed").onclick = () => {
  rate = rate === 8 ? 1 : rate * 2;
  $("speed").textContent = rate + "×";
  if (playing) {
    pause();
    play();
  }
};
$("time").oninput = (e) => {
  pause();
  seek(+e.target.value);
};
$("weather").onchange = weather;
$("site").onchange = loadSite;
$("reset").onclick = () => {
  $("layer").value = "terrain";
  loadSite();
};
$("in").onclick = () => view.magnify(1.2);
$("out").onclick = () => view.magnify(1 / 1.2);
$("compass").onclick = $("home").onclick = view.home;
$("view3d").onclick = view.mode;
function wind(on) {
  $("windField").setAttribute("aria-pressed", String(on));
  view.wind(on);
}
$("windField").onclick = () => wind($("windField").getAttribute("aria-pressed") !== "true");
wind(!matchMedia("(prefers-reduced-motion: reduce)").matches);
function setLayer() {
  const layer = $("layer").value;
  $("layerName").textContent = opt($("layer"));
  const keys = {
    terrain: [
      ["#ff692e", "Active front"],
      ["#914f36", "Earlier burn"],
    ],
    cover: [
      ["#315e49", "Trees"],
      ["#949246", "Shrub"],
      ["#a9ad70", "Grass"],
      ["#bc9154", "Crops"],
      ["#635b62", "Other"],
    ],
    elevation: [
      ["#215260", Math.min(...grid.height) + " m"],
      ["#e0bf96", Math.max(...grid.height) + " m"],
    ],
  };
  $("key").innerHTML = keys[layer]
    .map(([c, l]) => '<span><b style="background:' + c + '"></b>' + l + "</span>")
    .join("");
  view.layer(layer);
}
$("layer").onchange = setLayer;
function dialog(title, html) {
  pause();
  $("dialogTitle").textContent = title;
  $("body").innerHTML = html;
  $("modal").showModal();
}
$("close").onclick = () => $("modal").close();
function bars(data, minimum = 1) {
  const max = Math.max(...data.map((v) => v[1]), minimum);
  return data
    .map(
      ([name, n, val, color]) =>
        '<div class="bar"><div>' +
        name +
        "<strong>" +
        val +
        '</strong></div><span><b style="width:' +
        (100 * n) / max +
        "%;background:" +
        color +
        '"></b></span></div>',
    )
    .join("");
}
function compare() {
  const variants = [
    ["Current", {}],
    ["No wind", { wind: 0 }],
    ["Flat terrain", { flat: true }],
    ["Humidity +20 pts", { rh: Math.min(100, params.rh + 20) }],
  ];
  return variants.map(([name, change], i) => ({
    name,
    change,
    ...Spread.stats(i ? Spread.simulate(grid, { ...params, ...change }) : run, minute),
  }));
}
$("compare").onclick = () => {
  const rows = compare();
  dialog(
    "Scenario comparison",
    "<p>" +
      grid.name +
      " · " +
      minute +
      " min from ignition. Each alternative changes one input and keeps the same local variation.</p>" +
      bars(
        rows.map((r, i) => [
          r.name,
          r.area,
          num(r.area) + " ha" + (r.clipped ? " *" : ""),
          i ? "#8da7a0" : "#ff713b",
        ]),
      ) +
      "<p>Area reached, in hectares. Humidity caps at 100%. Flat terrain removes the slope term. These are hypothetical sensitivity tests.</p>" +
      (rows.some((r) => r.clipped)
        ? "<p>* The front reached the grid edge. The extent is truncated.</p>"
        : ""),
  );
};
function download(name, body, mime) {
  const a = document.createElement("a"),
    url = URL.createObjectURL(new Blob([body], { type: mime }));
  a.href = url;
  a.download = "pyros-" + grid.name.toLowerCase() + "-" + name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
$("export").onclick = () => {
  dialog(
    "Export simulation",
    "<p>" +
      grid.name +
      " · " +
      minute +
      ' min. Save the current simulation inputs, sensitivity analysis or the full 4-hour area series.</p><div class="buttons"><button id="json">' +
      icon("FileJson") +
      'Run JSON</button><button id="csv">' +
      icon("FileSpreadsheet") +
      'Timeline CSV</button><button id="grid">' +
      icon("Map") +
      "Arrival CSV</button></div>",
  );
  $("json").onclick = () =>
    download(
      "run.json",
      JSON.stringify(
        {
          version: "0.1",
          scope: "Hypothetical, uncalibrated. No emergency use.",
          site: grid.name,
          input: params,
          units: {
            wind: "km/h",
            bearing: "degrees toward",
            temp: "C",
            rh: "%",
            area: "ha",
            active: "ha",
          },
          ignitionLatLon: Spread.coords(grid, params.start),
          cellMetres: grid.step,
          snapshot:
            $("weather").value === "custom" ? null : grid.weather.samples[+$("weather").value],
          archive: grid.weather.source,
          archiveGrid: grid.weather.grid,
          minutes: minute,
          comparison: compare(),
          surrogateHaAt60: emulate(emulator[grid.name], params),
        },
        null,
        2,
      ),
      "application/json",
    );
  $("csv").onclick = () =>
    download(
      "series.csv",
      "minute,reached_ha,active_ha,truncated\n" +
        Array.from(run.counts, (_, t) => {
          const s = Spread.stats(run, t);
          return [t, s.area, s.active, s.clipped].join(",");
        }).join("\n"),
      "text/csv",
    );
  $("grid").onclick = () =>
    download(
      "arrival.csv",
      "cell,latitude,longitude,elevation_m,worldcover,arrival_min\n" +
        Array.from(run.times, (t, i) =>
          [
            i,
            ...Spread.coords(grid, i).map((x) => x.toFixed(6)),
            grid.height[i],
            grid.cover[i],
            Number.isFinite(t) ? t.toFixed(4) : "",
          ].join(","),
        ).join("\n"),
      "text/csv",
    );
};
function estimate() {
  const model = emulator[grid.name],
    pred = emulate(model, params),
    area = Spread.stats(run, 60).area;
  $("estimateName").textContent = grid.name;
  $("estimate").innerHTML =
    pred === null
      ? "<p>Use the default ignition, wind up to 35 km/h, 15–45 °C and 5–65% humidity to compare the two models. Reset the scenario to return to that range.</p>"
      : bars([
          ["Grid solver", area, num(area) + " ha", "#8da7a0"],
          ["Surrogate", pred, pred.toFixed(2) + " ha", "#ff713b"],
        ]) +
        "<p>Absolute difference " +
        Math.abs(area - pred).toFixed(2) +
        " ha." +
        (run.boundary <= 60 ? " Grid edge reached." : "") +
        "</p>";
}
$("scores").innerHTML =
  "<table><tr><th>Test site</th><th>MAE (ha)</th><th>Baseline</th></tr>" +
  Object.entries(emulator)
    .map(
      ([site, m]) =>
        "<tr><th>" +
        site +
        '</th><td class="' +
        (m.mae < m.baseline ? "hit" : "error") +
        '">' +
        m.mae.toFixed(2) +
        "</td><td>" +
        m.baseline.toFixed(2) +
        "</td></tr>",
    )
    .join("") +
  "</table>";
function fold(index) {
  const r = models[index],
    pct = (n) => (100 * n).toFixed(1) + "%";
  document
    .querySelectorAll("[data-fold]")
    .forEach((el, i) => el.classList.toggle("active", index === i));
  $("split").textContent = "TRAIN · " + r.train.toUpperCase();
  $("bars").innerHTML = bars([
    ["Logistic regression", r.accuracy, pct(r.accuracy), "#ff713b"],
    ["Train-majority rule", r.baseline, pct(r.baseline), "#8b9c9e"],
  ]);

  $("summary").textContent =
    "Precision " +
    pct(r.precision) +
    "  ·  Recall " +
    pct(r.recall) +
    "  ·  F1 " +
    r.f1.toFixed(3) +
    ". Baseline always predicts " +
    (r.majority ? "fire" : "no fire") +
    ".";
  $("matrix").innerHTML =
    '<table><tr><th>Actual ↓</th><th>Predict fire</th><th>Predict no fire</th></tr><tr><th>Fire</th><td class="hit">' +
    r.tp +
    '</td><td class="error">' +
    r.fn +
    '</td></tr><tr><th>No fire</th><td class="error">' +
    r.fp +
    '</td><td class="hit">' +
    r.tn +
    "</td></tr></table>";
  $("days").replaceChildren(
    ...r.predictions.map(([p, y], i) => {
      const date = new Date(Date.UTC(2012, 5, i + 1)).toISOString().slice(0, 10);
      const b = document.createElement("button");
      b.className = p >= 0.5 === Boolean(y) ? "" : y ? "blue" : "red";
      b.title = date + " · " + (y ? "Fire" : "No fire") + " · Model score " + p.toFixed(3);
      b.setAttribute("aria-label", b.title);
      b.onfocus = b.onclick = b.onmouseenter = () => ($("dayinfo").textContent = b.title);
      return b;
    }),
  );
  $("dayinfo").textContent =
    "Choose a day to inspect its label and score. Decision threshold 0.50.";
}
document.querySelectorAll("[data-fold]").forEach((b) => (b.onclick = () => fold(+b.dataset.fold)));
document.querySelectorAll("[data-page]").forEach(
  (b) =>
    (b.onclick = () => {
      pause();
      document.querySelectorAll("[data-page]").forEach((btn) => {
        btn.classList.toggle("active", btn === b);
        $(btn.dataset.page).hidden = btn !== b;
      });
      $("export").hidden = b.dataset.page !== "sim";
      if (b.dataset.page === "sim") view.resize();
    }),
);
fold(0);
loadSite();
