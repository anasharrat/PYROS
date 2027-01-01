// Orthographic 3D height field with a CPU-painted arrival-time overlay.
// The fallback projects the same textures in a north-up 2D canvas.
function makeView(host, marker, pick) {
  const T = window.THREE;
  const make = (size = 1) => {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    return c;
  };
  const canvas = make(),
    base = make(1440),
    heat = make(960),
    vector = make();
  host.append(canvas, vector);
  vector.className = "wind";
  const ctx = base.getContext("2d"),
    fire = heat.getContext("2d");
  const pixels = fire.createImageData(960, 960);
  let renderer, scene, cam, mesh, overlay, ray, tex, flame;
  let site,
    photo,
    layer = "terrain",
    start,
    run,
    time,
    params,
    az = 0,
    tilt = 47,
    zoom = 1,
    center = 0;
  let W = 1,
    H = 1,
    span = 220,
    windOn = true,
    drag,
    flat = false,
    last = 0;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const radians = Math.PI / 180;
  if (T && (canvas.getContext("webgl2") || canvas.getContext("webgl"))) {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
    scene = new T.Scene();
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 1400);
    ray = new T.Raycaster();
    tex = new T.CanvasTexture(base);
    flame = new T.CanvasTexture(heat);
    for (let map of [tex, flame]) {
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
    }
    const geo = new T.PlaneGeometry(239, 239, 239, 239).rotateX(-Math.PI / 2);
    mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }));
    overlay = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        map: flame,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        side: T.DoubleSide,
      }),
    );
    scene.add(mesh, overlay);
  } else {
    flat = true;
    document.querySelector("#view3d").disabled = true;
  }
  function height(i) {
    return ((site.height[i] - center) / site.step) * 1.55;
  }
  function load(s) {
    site = s;
    center = site.height.reduce((a, b) => a + b, 0) / site.height.length;
    if (mesh) {
      const g = mesh.geometry;
      for (let i = 0; i < site.height.length; i++) g.attributes.position.setY(i, height(i));
      g.attributes.position.needsUpdate = true;
      g.computeBoundingSphere();
    }
    const img = new Image();
    photo = img;
    img.onload = () => {
      if (img === photo) paintBase();
    };
    img.src = site.texture;
    home();
  }
  const palette = {
    10: "#315e49",
    20: "#949246",
    30: "#a9ad70",
    40: "#bc9154",
    50: "#635b62",
    60: "#635b62",
    80: "#397fa4",
  };
  function paintBase() {
    if (!site) return;
    if (layer === "terrain") {
      if (!photo.naturalWidth) return;
      ctx.drawImage(photo, 0, 0);
    } else {
      const z = site.height,
        min = Math.min(...z),
        max = Math.max(...z);
      for (let i = 0; i < z.length; i++) {
        const h = (z[i] - min) / (max - min);
        ctx.fillStyle =
          layer === "cover"
            ? palette[site.cover[i]]
            : "hsl(" + (195 - 165 * h) + ",32%," + (18 + 48 * h) + "%)";
        ctx.fillRect((i % 240) * 6, Math.floor(i / 240) * 6, 6, 6);
      }
      if (photo.naturalWidth) {
        ctx.globalCompositeOperation = "multiply";
        ctx.globalAlpha = 0.48;
        ctx.drawImage(photo, 0, 0);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      }
    }
    if (tex) tex.needsUpdate = true;
    draw();
  }
  // Sub-cell smoothing is cosmetic. Totals always come from the original cells.
  const grain = new Float32Array(960 * 960);
  for (let i = 0; i < grain.length; i++)
    grain[i] = (Math.imul(i ^ (i >>> 9), 2654435761) >>> 0) / 4294967296;
  function paintFire() {
    const a = run.times,
      buf = pixels.data;
    const near = (i, id, col) =>
      Number.isFinite(a[i]) && Math.abs((i % 240) - col) <= 1 ? a[i] : a[id] + 6;
    buf.fill(0);
    for (let id = 0; id < a.length; id++) {
      if (a[id] > time + 10) continue;
      const col = id % 240,
        row = Math.floor(id / 240);
      for (let iy = 0; iy < 4; iy++)
        for (let ix = 0; ix < 4; ix++) {
          const x = col * 4 + ix,
            y = row * 4 + iy,
            k = y * 960 + x,
            r = grain[k];
          const dx = ix < 2 ? -1 : 1,
            dy = iy < 2 ? -240 : 240;
          const u = Math.abs(ix - 1.5) / 4,
            v = Math.abs(iy - 1.5) / 4;
          const t =
            (a[id] * (1 - u) + near(id + dx, id, col) * u) * (1 - v) +
            (near(id + dy, id, col) * (1 - u) + near(id + dx + dy, id, col) * u) * v;
          const age = time - t + (r - 0.5) * 1.8;
          if (age < -4) continue;
          const rim = Math.exp(-Math.abs(age) * 0.46),
            warm = Math.exp(-Math.abs(age) * 0.11);
          const hot = age < 14;
          const j = k * 4;
          buf[j] = hot ? 250 : 72 + 60 * warm;
          buf[j + 1] = hot ? 21 + 60 * warm + 157 * rim + 23 * r : 25;
          buf[j + 2] = hot ? 6 + 101 * rim : 17;
          buf[j + 3] = age < 0 ? 239 * rim : hot ? 75 + 166 * warm + 54 * r : 100 + 70 * r;
        }
    }
    fire.putImageData(pixels, 0, 0);
    if (flame) flame.needsUpdate = true;
  }
  function draw() {
    if (!site || !W || !H) return;
    const angle = (flat ? 89.995 : tilt) * radians,
      direction = az * radians;
    span = Math.min(206, (152 * W) / H) / zoom;
    const halfY = (span * H) / W / 2;
    let mx, my;
    if (renderer) {
      cam.left = -span / 2;
      cam.right = span / 2;
      cam.top = halfY;
      cam.bottom = -halfY;
      cam.position.set(
        500 * Math.sin(direction) * Math.cos(angle),
        500 * Math.sin(angle),
        500 * Math.cos(direction) * Math.cos(angle),
      );
      cam.lookAt(0, 0, 0);
      cam.updateProjectionMatrix();
      mesh.scale.y = overlay.scale.y = flat ? 0.00001 : 1;
      renderer.render(scene, cam);
      if (start != null) {
        const pos = new T.Vector3(
          (start % 240) - 119.5,
          flat ? 0 : height(start),
          Math.floor(start / 240) - 119.5,
        ).project(cam);
        mx = ((pos.x + 1) * W) / 2;
        my = ((1 - pos.y) * H) / 2;
      }
    } else {
      const c = canvas.getContext("2d"),
        s = (W * 240) / span;
      c.clearRect(0, 0, W, H);
      for (const img of [base, heat]) c.drawImage(img, (W - s) / 2, (H - s) / 2, s, s);
      mx = W / 2 + (((start % 240) - 119.5) * W) / span;
      my = H / 2 + ((Math.floor(start / 240) - 119.5) * W) / span;
    }
    marker.style.left = mx + "px";
    marker.style.top = my + "px";
    document.querySelector("#north").style.transform = "rotate(" + az + "deg)";
    document.querySelector("#scale").style.width = (20 * W) / span + "px";
    document.querySelector("#view3d").textContent = flat ? "2D" : "3D";
    document.querySelector("#view3d").setAttribute("aria-pressed", String(!flat));
  }
  function resize() {
    W = host.clientWidth;
    H = host.clientHeight;
    if (!W || !H) return;
    vector.width = W;
    vector.height = H;
    if (renderer) renderer.setSize(W, H, false);
    else {
      canvas.width = W;
      canvas.height = H;
    }
    draw();
  }
  function trace(ms) {
    requestAnimationFrame(trace);
    if (!windOn || !params || !W || !H || ms - last < 42) return;
    const c = vector.getContext("2d");
    last = ms;
    c.clearRect(0, 0, W, H);
    if (!params.wind) return;
    const b = params.bearing * radians,
      a = az * radians;
    const x = Math.sin(b + a),
      y = -Math.cos(b + a) * (flat ? 1 : Math.sin(tilt * radians));
    const d = ms * 0.00065 * params.wind;
    c.lineWidth = 1.2;
    c.lineCap = "round";
    for (let i = 0; i < Math.min(270, (W * H) / 3650); i++) {
      const u = ((((grain[5 * i] * (W + 80) + x * d) % (W + 80)) + W + 80) % (W + 80)) - 40;
      const v = ((((grain[7 * i + 1] * (H + 80) + y * d) % (H + 80)) + H + 80) % (H + 80)) - 40;
      const s = 6 + grain[13 * i + 7] * 16;
      c.strokeStyle = "rgba(227,243,247," + (0.11 + 0.18 * Math.sin(ms / 1150 + i) ** 2) + ")";
      c.beginPath();
      c.moveTo(u, v);
      c.lineTo(u + x * s, v + y * s);
      c.stroke();
    }
  }
  function locate(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / W,
      y = (e.clientY - rect.top) / H;
    let col, row;
    if (renderer) {
      ray.setFromCamera(new T.Vector2(x * 2 - 1, 1 - y * 2), cam);
      const hit = ray.intersectObject(mesh)[0];
      if (!hit) return;
      col = Math.round(hit.point.x + 119.5);
      row = Math.round(hit.point.z + 119.5);
    } else {
      col = Math.floor(120 + (x - 0.5) * span);
      row = Math.floor(120 + ((y - 0.5) * span * H) / W);
    }
    if (col >= 0 && col < 240 && row >= 0 && row < 240) pick(row * 240 + col);
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, a: az, t: tilt, move: false };
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) drag.move = true;
    if (flat || !drag.move) return;
    az = drag.a + (e.clientX - drag.x) * 0.29;
    tilt = clamp(drag.t + (e.clientY - drag.y) * 0.21, 29, 83);
    draw();
  };
  canvas.onpointerup = (e) => {
    if (drag && !drag.move) locate(e);
    drag = null;
  };
  canvas.onpointercancel = () => {
    drag = null;
  };
  function magnify(f) {
    zoom = clamp(zoom * f, 0.65, 3);
    draw();
  }
  canvas.onwheel = (e) => {
    e.preventDefault();
    magnify(e.deltaY > 0 ? 0.9 : 1.11);
  };
  function home() {
    zoom = 1;
    tilt = 47;
    az = 0;
    draw();
  }
  new ResizeObserver(resize).observe(host);
  resize();
  requestAnimationFrame(trace);
  return {
    load,
    home,
    magnify,
    resize,
    mode() {
      if (renderer) {
        flat = !flat;
        home();
      }
    },
    layer(k) {
      layer = k;
      paintBase();
    },
    wind(on) {
      windOn = on;
      vector.style.display = on ? "block" : "none";
    },
    update(r, p, t) {
      run = r;
      params = p;
      time = t;
      start = p.start;
      paintFire();
      draw();
    },
  };
}
