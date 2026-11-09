const figure = document.querySelector(".coastal-scene");
const canvas = figure?.querySelector(".scene-canvas");
const poster = figure?.querySelector(".scene-poster");

const width = 440;
const height = 250;
const turn = Math.PI * 2;
const ink = "#0920b9";
const glyphs = ".:~-=+*x%#@";

const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));

function ring(count, radius, y, rough = 0) {
  return Array.from({ length: count }, (_, index) => {
    const angle = index * turn / count;
    const size = radius * (1 + rough * Math.sin(angle * 5 + y * 4));
    return [Math.cos(angle) * size, y, Math.sin(angle) * size];
  });
}

function joinRings(faces, low, high, material) {
  low.forEach((point, index) => {
    const next = (index + 1) % low.length;
    faces.push({ points: [point, high[index], high[next], low[next]], material });
  });
}

function prism(faces, front, thickness, material) {
  const back = front.map(([x, y, z]) => [x, y, z - thickness]);
  faces.push({ points: front, material }, { points: [...back].reverse(), material });
  front.forEach((point, index) => {
    const next = (index + 1) % front.length;
    faces.push({ points: [point, back[index], back[next], front[next]], material });
  });
}

function buildWindmill() {
  const faces = [];
  const submerged = ring(12, 1.35, -.15, .16).map(([x, y, z]) => [x, y, z * .75]);
  const rocks = ring(12, 1.27, .06, .16).map(([x, y, z]) => [x, y + .07 * Math.sin(x * 12), z * .75]);
  const shelf = ring(12, .98, .27, .12).map(([x, y, z]) => [x, y + .05 * Math.sin(x * 7), z * .76]);
  joinRings(faces, submerged, rocks, .66);
  joinRings(faces, rocks, shelf, .54);
  faces.push({ points: [...shelf].reverse(), material: .31 });

  const foot = ring(16, .66, .23);
  const base = ring(16, .63, .37);
  const cornice = ring(16, .47, 2.17);
  const roofEdge = ring(16, .58, 2.18);
  const roofTop = ring(16, .045, 2.95);
  joinRings(faces, foot, base, .46);
  joinRings(faces, base, cornice, .42);
  joinRings(faces, cornice, roofEdge, .83);
  joinRings(faces, roofEdge, roofTop, .96);

  // The doorway sits on the front of the taper, so it follows the wall.
  const door = [
    [-.14, .37], [.14, .37], [.14, .78], [.10, .88],
    [0, .93], [-.10, .88], [-.14, .78],
  ].map(([x, y]) => [x, y, .662 - (y - .37) * .09]);
  faces.push({ points: door, material: .9 });
  faces.push({
    points: [[-.115, 1.42, .57], [.115, 1.42, .57], [.115, 1.68, .55], [-.115, 1.68, .55]],
    material: .64,
  });
  return faces;
}

function buildSails(angle) {
  const faces = [];
  for (let index = 0; index < 4; index += 1) {
    const phase = angle + index * turn / 4;
    const x = Math.cos(phase);
    const y = Math.sin(phase);
    const plane = (radius, tangent, depth) => [
      radius * x - tangent * y,
      2.38 + radius * y + tangent * x,
      .68 + depth,
    ];

    prism(faces, [
      plane(.04, -.060, 0), plane(1.68, -.060, 0),
      plane(1.68, .062, 0), plane(.04, .062, 0),
    ], .09, .94);

    for (let panel = 0; panel < 3; panel += 1) {
      const start = .45 + panel * .37;
      const end = start + .35;
      prism(faces, [
        plane(start, -.25 - panel * .045, .025), plane(end, -.32 - panel * .045, .025),
        plane(end, -.036, .018), plane(start, -.036, .018),
      ], .045, .50 + panel * .07);
    }
  }
  const hub = Array.from({ length: 12 }, (_, index) => {
    const angle = index * turn / 12;
    return [Math.cos(angle) * .15, 2.38 + Math.sin(angle) * .15, .81];
  });
  prism(faces, hub, .13, .89);
  return faces;
}

function createCamera(yaw, pitch) {
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  return ([x, y, z]) => {
    const viewDepth = x * sinYaw + z * cosYaw;
    return [
      224 + (x * cosYaw - z * sinYaw) * 43,
      181 - (y * cosPitch - viewDepth * sinPitch) * 43,
      viewDepth * cosPitch + y * sinPitch,
    ];
  };
}

function shade({ points, material }) {
  const [a, b, c] = points;
  const [ux, uy, uz] = b.map((coordinate, index) => coordinate - a[index]);
  const [vx, vy, vz] = c.map((coordinate, index) => coordinate - a[index]);
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const lit = clamp((-.44 * nx + .68 * ny + .57 * nz) / (Math.hypot(nx, ny, nz) || 1), -1, 1);
  return material * (.79 - lit * .24);
}

function drawMesh(context, faces, project) {
  const projected = faces.map((face) => {
    const points = face.points.map(project);
    const depth = points.reduce((sum, point) => sum + point[2], 0) / points.length;
    return { points, depth, density: face.density ?? shade(face) };
  });
  projected.sort((first, second) => first.depth - second.depth);

  for (const face of projected) {
    const lightness = Math.round(255 * (1 - face.density));
    context.fillStyle = `rgb(${lightness} ${lightness} ${lightness})`;
    context.beginPath();
    face.points.forEach(([x, y], index) => {
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.closePath();
    context.fill();
  }
}

function waveHeight(x, z, time) {
  return .045 * Math.sin(1.66 * x + 1.3 * z - time * .78)
    + .026 * Math.sin(2.8 * z - .51 * x + time * .62);
}

function drawSea(context, project, time) {
  const shadow = project([0, 0, .15]);
  const glow = context.createRadialGradient(shadow[0], shadow[1] + 3, 0, shadow[0], shadow[1] + 3, 52);
  glow.addColorStop(0, "rgba(0, 0, 0, .31)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  context.fillStyle = glow;
  context.beginPath();
  context.ellipse(shadow[0], shadow[1] + 3, 53, 16, .12, 0, turn);
  context.fill();

  context.lineCap = "round";
  for (let lane = 0; lane < 24; lane += 1) {
    const z = -3.4 + lane * .286;
    const extent = 4.7 * Math.sqrt(clamp(1 - (z / 3.65) ** 2));
    const depthFade = clamp(1 - Math.abs(z / 3.75) ** 2);
    const left = -extent + .22 * Math.sin(lane * 7.2);
    const right = extent - .45 + .27 * Math.cos(lane * 4.5);

    for (let segment = 0; segment < 4; segment += 1) {
      const start = left + (right - left) * segment / 4;
      const end = left + (right - left) * (segment + 1) / 4 + .05;
      const crestStrength = .52 + .48 * Math.cos(lane * 1.31 + segment * .53 - time * .38);
      const density = (.13 + .29 * crestStrength)
        * depthFade * (segment === 0 || segment === 3 ? .68 : 1);
      context.strokeStyle = `rgba(0, 0, 0, ${density})`;
      context.lineWidth = 1.65 + 2.9 * crestStrength;
      context.beginPath();
      for (let step = 0; step <= 7; step += 1) {
        const x = start + (end - start) * step / 7;
        const crest = z + .24 * Math.sin(x * 1.22 + z * .68 + time * .58)
          + .065 * Math.sin(x * 2.40 - time * .42);
        const [screenX, screenY] = project([x, waveHeight(x, crest, time), crest]);
        if (step === 0) context.moveTo(screenX, screenY);
        else context.lineTo(screenX, screenY);
      }
      context.stroke();
    }
  }
}

function drawGlyphs(context, samples, columns, rows, reveal) {
  const stepX = width / columns;
  const stepY = height / rows;
  const stride = columns * 2 * 4;
  const data = samples.data;
  const darkness = (position) => (255 - data[position]) * data[position + 3];
  context.clearRect(0, 0, width, height);
  context.fillStyle = ink;
  context.font = `500 ${stepY * 1.35}px ui-monospace, Menlo, monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const offset = row * 2 * stride + column * 8;
      const density = (darkness(offset) + darkness(offset + 4)
        + darkness(offset + stride) + darkness(offset + stride + 4)) / (4 * 255 * 255);
      if (density < .07) continue;

      const x = (column + .5) * stepX;
      const y = (row + .5) * stepY;
      const index = Math.min(glyphs.length - 1, Math.floor(density * 13));
      const wave = .64 - y / height * .56 + x / width * .28;
      const appear = .27 + .73 * clamp((reveal - wave) * 3.2);
      context.globalAlpha = clamp(.13 + density * 1.48, 0, .98) * appear;
      context.fillText(glyphs[index], x, y);
    }
  }
  context.globalAlpha = 1;
}

function mount() {
  if (!canvas || !poster) return;
  const context = canvas.getContext("2d");
  const raster = document.createElement("canvas");
  const sampler = raster.getContext("2d", { willReadFrequently: true });
  if (!context || !sampler) return;

  const windmill = buildWindmill().map((face) => ({ ...face, density: shade(face) }));
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const pointer = matchMedia("(hover: hover) and (pointer: fine)");
  const events = new AbortController();
  const listener = { signal: events.signal };
  let columns = 94;
  let rows = 48;
  let visible = true;
  let elapsed = 0;
  let previous = null;
  let frame = 0;
  let yaw = 0;
  let pitch = 0;
  let targetYaw = 0;
  let targetPitch = 0;

  function render() {
    const time = motion.matches ? 0 : elapsed;
    const view = createCamera(.33 + yaw, .40 + pitch);
    sampler.clearRect(0, 0, width, height);
    drawSea(sampler, view, time);
    drawMesh(sampler, [...windmill, ...buildSails(.63 + time * turn / 16)], view);
    const reveal = motion.matches ? 1 : clamp(time / 1.13);
    drawGlyphs(context, sampler.getImageData(0, 0, raster.width, raster.height), columns, rows, reveal);
  }

  function resize() {
    const size = figure.getBoundingClientRect().width || width;
    const ratio = Math.min(devicePixelRatio || 1, 1.75);
    columns = Math.round(clamp(size / 4.65, 58, 94));
    rows = Math.round(columns * height / width * .90);
    raster.width = columns * 2;
    raster.height = rows * 2;
    sampler.setTransform(raster.width / width, 0, 0, raster.height / height, 0, 0);
    canvas.width = Math.round(size * ratio);
    canvas.height = Math.round(size * height / width * ratio);
    context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    if (visible && !document.hidden) safeRender();
  }

  function safeRender() {
    try {
      render();
      canvas.hidden = false;
      poster.hidden = true;
    } catch {
      dispose();
    }
  }

  function tick(now) {
    frame = 0;
    if (!visible || document.hidden || motion.matches) return;
    if (previous === null) previous = now;
    const gap = now - previous;
    const interval = columns < 74 ? 31 : 16;
    if (gap >= interval) {
      previous = now;
      const delta = Math.min(gap, 60) / 1000;
      elapsed += delta;
      const eased = 1 - Math.exp(-5 * delta);
      yaw += (targetYaw - yaw) * eased;
      pitch += (targetPitch - pitch) * eased;
      safeRender();
    }
    if (!events.signal.aborted) frame = requestAnimationFrame(tick);
  }

  function update() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    previous = null;
    if (!visible || document.hidden || events.signal.aborted) return;
    if (motion.matches) {
      yaw = 0;
      pitch = 0;
      safeRender();
    } else {
      frame = requestAnimationFrame(tick);
    }
  }

  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  });
  const sizeObserver = new ResizeObserver(resize);

  function dispose() {
    if (frame) cancelAnimationFrame(frame);
    events.abort();
    visibility.disconnect();
    sizeObserver.disconnect();
    canvas.hidden = true;
    poster.hidden = false;
  }

  figure.addEventListener("pointermove", (event) => {
    if (!pointer.matches || motion.matches || event.pointerType === "touch") return;
    const bounds = figure.getBoundingClientRect();
    targetYaw = (clamp((event.clientX - bounds.left) / bounds.width) - .5) * .068;
    targetPitch = (clamp((event.clientY - bounds.top) / bounds.height) - .5) * .038;
  }, listener);
  figure.addEventListener("pointerleave", () => {
    targetYaw = 0;
    targetPitch = 0;
  }, listener);
  document.addEventListener("visibilitychange", update, listener);
  motion.addEventListener("change", update, listener);
  canvas.addEventListener("contextlost", dispose, listener);
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) dispose();
  }, listener);

  visibility.observe(figure);
  sizeObserver.observe(figure);
  resize();
  update();
}

mount();
