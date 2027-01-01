// Pure deterministic grid model. Distances in metres, time in scenario minutes.
const Spread = (() => {
  const fuels = { 10: 1, 20: 1.12, 30: 1.28, 40: 0.62, 90: 0.34, 95: 0.42, 100: 0.5 };
  const horizon = 240,
    residence = 14;
  function decode(site) {
    const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const buf = new DataView(bytes(site.height).buffer);
    const height = Int16Array.from({ length: site.n ** 2 }, (_, i) => buf.getInt16(2 * i, true));
    return { ...site, height, cover: bytes(site.cover) };
  }
  class Queue {
    a = [];
    push(i, t) {
      const a = this.a;
      let j = a.length;
      while (j > 0) {
        const p = (j - 1) >> 1;
        if (a[p].t <= t) break;
        a[j] = a[p];
        j = p;
      }
      a[j] = { i, t };
    }
    pop() {
      const a = this.a,
        first = a[0],
        last = a.pop();
      if (a.length) {
        let j = 0;
        while (2 * j + 1 < a.length) {
          let k = 2 * j + 1;
          if (k + 1 < a.length && a[k + 1].t < a[k].t) k++;
          if (a[k].t >= last.t) break;
          a[j] = a[k];
          j = k;
        }
        a[j] = last;
      }
      return first;
    }
  }
  function field(seed, x, y) {
    let v = Math.imul(x + seed, 1597334677) ^ Math.imul(y, 3812015801);
    v = Math.imul(v ^ (v >>> 16), 2246822507);
    return ((v ^ (v >>> 13)) >>> 0) / 4294967296;
  }
  function patch(seed, x, y) {
    const a = Math.floor(x),
      b = Math.floor(y),
      u = x - a,
      v = y - b;
    return (
      (field(seed, a, b) * (1 - u) + field(seed, a + 1, b) * u) * (1 - v) +
      (field(seed, a, b + 1) * (1 - u) + field(seed, a + 1, b + 1) * u) * v
    );
  }
  function simulate(site, p, limit = horizon) {
    const { height, cover, n, step } = site;
    const { start, wind, bearing, temp, rh, seed } = p;
    const size = n * n,
      rad = (bearing * Math.PI) / 180;
    if (!fuels[cover[start]]) throw Error("Choose vegetated land");
    const speed = new Float64Array(size),
      times = new Float64Array(size).fill(Infinity);
    const base = 7.3 * Math.exp(0.024 * (temp - 25) - 0.016 * (rh - 35));
    for (let i = 0; i < size; i++) {
      const x = i % n,
        y = Math.floor(i / n);
      const variability = p.uniform
        ? 1
        : Math.exp(1.45 * (patch(seed, x / 6, y / 6) - 0.5) + 1.1 * (field(seed, x, y) - 0.5));
      speed[i] = base * (fuels[cover[i]] || 0) * variability;
    }
    const dirs = [];
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++) {
        if (!x && !y) continue;
        const len = Math.hypot(x, y),
          dot = (x * Math.sin(rad) - y * Math.cos(rad)) / len;
        dirs.push({ x, y, d: step * len, windFactor: Math.exp(0.042 * wind * dot) });
      }
    const queue = new Queue();
    times[start] = 0;
    queue.push(start, 0);
    const counts = new Uint32Array(limit + 1);
    let boundary = Infinity;
    while (queue.a.length) {
      const { i, t } = queue.pop();
      if (t !== times[i]) continue;
      const col = i % n,
        row = Math.floor(i / n);
      counts[Math.ceil(t)]++;
      if (col === 0 || row === 0 || col === n - 1 || row === n - 1)
        boundary = Math.min(t, boundary);
      for (const { x, y, d, windFactor } of dirs) {
        if (col + x < 0 || col + x >= n || row + y < 0 || row + y >= n) continue;
        const j = i + x + n * y;
        if (!speed[j] || times[j] <= t) continue;
        // Do not bridge corners of excluded cells.
        if (x && y && (!speed[i + x] || !speed[i + y * n])) continue;
        const slope = p.flat ? 0 : Math.max(-0.5, Math.min(0.5, (height[j] - height[i]) / d));
        const rate = (speed[i] + speed[j]) * 0.5 * windFactor * Math.exp(1.85 * slope);
        const next = t + d / rate;
        if (next <= limit && next < times[j]) {
          times[j] = next;
          queue.push(j, next);
        }
      }
    }
    for (let i = 1; i <= limit; i++) counts[i] += counts[i - 1];
    return { times, counts, boundary, ha: (step * step) / 10000 };
  }
  function stats(run, t) {
    const area = run.counts[t] * run.ha;
    return {
      area,
      active: area - (run.counts[t - residence] || 0) * run.ha,
      clipped: run.boundary <= t,
    };
  }
  function coords(site, id) {
    const { lat, lon, n, dx, dy } = site;
    return [lat - (Math.floor(id / n) + 0.5 - n / 2) * dy, lon + ((id % n) + 0.5 - n / 2) * dx];
  }
  return { simulate, decode, fuels, stats, horizon, residence, coords };
})();
if (typeof module !== "undefined") module.exports = Spread;
