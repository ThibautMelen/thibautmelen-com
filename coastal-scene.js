const figure = document.querySelector(".coastal-scene");
const canvas = figure?.querySelector(".scene-canvas");
const poster = figure?.querySelector(".scene-poster");

const width = 440;
const height = 250;
const turn = Math.PI * 2;
const ink = "#091887";
const waterInk = "#2249cf";
const glyphs = ".:~-=+*x%#@";
const wakeDuration = .96;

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
  const shore = (radius, level, phase) => ring(14, radius, level, .13)
    .map(([x, y, z], index) => [
      x * 1.15 + .06 * Math.sin(index * 4.4 + phase),
      y + .075 * Math.sin(index * 2.7 + phase),
      z * .77 + .065 * Math.cos(index * 3.2 + phase),
    ]);
  const submerged = shore(1.34, -.13, .35);
  const wetRock = shore(1.29, .025, .85);
  const ledge = shore(1.15, .17, 1.6);
  const shelf = shore(.93, .34, 2);
  joinRings(faces, submerged, wetRock, .79);
  joinRings(faces, wetRock, ledge, .56);
  joinRings(faces, ledge, shelf, .68);
  shelf.forEach((point, index) => faces.push({
    points: [[0, .34, 0], shelf[(index + 1) % shelf.length], point],
    material: .34 + .09 * Math.sin(index * 3.2),
  }));

  const courses = [
    [.68, .30, .70], [.65, .41, .58], [.62, .49, .43],
    [.56, 1.03, .54], [.56, 1.07, .43],
    [.51, 1.60, .51], [.51, 1.64, .43],
    [.46, 2.17, .76], [.56, 2.17, .91], [.56, 2.24, .88],
    [.43, 2.46, .71], [.27, 2.71, .80], [.035, 3.03, .89],
  ];
  const rings = courses.map(([radius, y]) => ring(16, radius, y));
  for (let index = 1; index < rings.length; index += 1) {
    joinRings(faces, rings[index - 1], rings[index], courses[index - 1][2]);
  }

  // The doorway sits on the front of the taper, so it follows the wall.
  const arch = [
    [-1, 0], [1, 0], [1, .71], [.72, .90],
    [0, 1], [-.72, .90], [-1, .71],
  ];
  const cutout = (x, y, size, rise, depth, material) => ({
    points: arch.map(([u, v]) => [x + u * size, y + v * rise, depth - v * rise * .095]),
    material,
  });
  faces.push(cutout(-.03, .40, .205, .66, .657, .34));
  faces.push(cutout(-.03, .40, .146, .54, .674, .98));
  faces.push(cutout(.025, 1.36, .105, .28, .553, .84));
  faces.push(cutout(-.21, 1.81, .079, .20, .485, .66));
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
      2.47 + radius * y + tangent * x,
      .69 + radius * .026 - tangent * .17 + depth,
    ];

    prism(faces, [
      plane(.04, -.073, 0), plane(1.70, -.057, 0),
      plane(1.70, .073, 0), plane(.04, .079, 0),
    ], .085, .94);
    prism(faces, [
      plane(.43, -.25, .014), plane(1.66, -.49, .014),
      plane(1.66, -.40, .014), plane(.43, -.18, .014),
    ], .055, .82);

    for (let panel = 0; panel < 4; panel += 1) {
      const start = .43 + panel * .305;
      const end = start + .260;
      prism(faces, [
        plane(start, -.21 - panel * .056, .031), plane(end, -.28 - panel * .053, .031),
        plane(end, -.042, .023), plane(start, -.042, .023),
      ], .033, .52 + panel * .053);
    }
  }
  const hub = (radius, depth) => Array.from({ length: 12 }, (_, index) => {
    const theta = index * turn / 12;
    return [Math.cos(theta) * radius, 2.47 + Math.sin(theta) * radius, depth];
  });
  prism(faces, hub(.179, .88), .26, .96);
  prism(faces, hub(.087, .924), .048, .42);
  return faces;
}

function createCamera(yaw, pitch) {
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  return ([x, y, z]) => {
    const viewDepth = x * sinYaw + z * cosYaw;
    const depth = viewDepth * cosPitch + y * sinPitch;
    const scale = 42 / (1 - depth * .049);
    return [
      224 + (x * cosYaw - z * sinYaw) * scale,
      173 - (y * cosPitch - viewDepth * sinPitch) * scale,
      depth,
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
  const lit = clamp((-.58 * nx + .67 * ny + .46 * nz) / (Math.hypot(nx, ny, nz) || 1), -1, 1);
  return clamp(material * (.77 - lit * .38), .075, .99);
}

function createMeshBuffer(columns, rows) {
  return {
    columns,
    rows,
    depth: new Float32Array(columns * rows),
    density: new Float32Array(columns * rows),
  };
}

const edge = (a, b, x, y) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);

function writeTriangle(a, b, c, density, buffer) {
  const area = edge(a, b, c[0], c[1]);
  if (Math.abs(area) < .002) return;
  const left = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
  const right = Math.min(buffer.columns - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
  const top = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
  const bottom = Math.min(buffer.rows - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      const u = edge(b, c, x + .5, y + .5) / area;
      const v = edge(c, a, x + .5, y + .5) / area;
      const w = 1 - u - v;
      if (Math.min(u, v, w) < -.0001) continue;
      const depth = u * a[2] + v * b[2] + w * c[2];
      const offset = y * buffer.columns + x;
      if (depth <= buffer.depth[offset]) continue;
      buffer.depth[offset] = depth;
      buffer.density[offset] = density;
    }
  }
}

function sampleMesh(buffer, faces, project) {
  buffer.depth.fill(-Infinity);
  buffer.density.fill(0);
  for (const face of faces) {
    const points = face.points.map((point) => {
      const [x, y, depth] = project(point);
      return [x * buffer.columns / width, y * buffer.rows / height, depth];
    });
    const density = face.density ?? shade(face);
    // Fan-triangulate the face so each glyph sample has its own occlusion depth.
    for (let index = 1; index < points.length - 1; index += 1) {
      writeTriangle(points[0], points[index], points[index + 1], density, buffer);
    }
  }
}

function waveHeight(x, z, time) {
  return .057 * Math.sin(1.66 * x + 1.3 * z - time * .82)
    + .032 * Math.sin(2.8 * z - .51 * x + time * .62);
}

function drawSea(context, project, time) {
  const [shadowX, shadowY] = project([.27, 0, .12]);
  context.save();
  context.translate(shadowX, shadowY);
  context.rotate(-.24);
  context.scale(1, .34);
  const shadow = context.createRadialGradient(-7, 0, 2, 4, 0, 66);
  shadow.addColorStop(0, "rgba(0, 0, 0, .52)");
  shadow.addColorStop(.56, "rgba(0, 0, 0, .21)");
  shadow.addColorStop(1, "rgba(0, 0, 0, 0)");
  context.fillStyle = shadow;
  context.fillRect(-65, -66, 135, 132);
  context.restore();

  context.lineCap = "round";
  for (let lane = 0; lane < 26; lane += 1) {
    const z = -3.7 + lane * .278;
    const extent = 4.75 * Math.sqrt(clamp(1 - (z / 3.9) ** 2));
    const fade = clamp(1 - (z / 4.05) ** 2) * (.64 + .36 * clamp((z + 3.7) / 6.6));
    const left = -extent + .19 * Math.sin(lane * 7.2);
    const right = extent - .47 + .23 * Math.cos(lane * 4.5);

    for (let segment = 0; segment < 5; segment += 1) {
      const start = left + (right - left) * segment / 5;
      const end = left + (right - left) * (segment + 1) / 5 + .025;
      const strength = .55 + .45 * Math.cos(lane * 1.47 + segment * .73 - time * .56);
      const crest = (x) => {
        const currentZ = z + .26 * Math.sin(x * 1.16 + z * .78 + time * .57)
          + .074 * Math.sin(x * 2.38 - time * .43);
        return project([x, waveHeight(x, currentZ, time), currentZ]);
      };
      const density = (.12 + .41 * strength) * fade * (segment % 4 === 0 ? .63 : 1);
      drawWaterStroke(context, start, end, 7, crest, density, 1.55 + 2.4 * strength);
    }
  }

  for (let ripple = 0; ripple < 4; ripple += 1) {
    const radius = 1.25 + ripple * .27;
    const phase = time * .54 + ripple * .82;
    const shore = (angle) => {
      const distance = radius + .077 * Math.sin(angle * 4.1 - phase);
      const x = distance * Math.cos(angle) * 1.15;
      const z = distance * Math.sin(angle) * .73;
      return project([x, waveHeight(x, z, time) * .75 + .015, z]);
    };
    drawWaterStroke(context, .21 + ripple * .07, 1.48 + ripple * .08, 12, shore, .33 - ripple * .048, 1.7);
    drawWaterStroke(context, 1.61, 2.98 - ripple * .08, 12, shore, .38 - ripple * .047, 2);
  }
}

function drawWaterStroke(context, start, end, steps, project, density, thickness) {
  context.strokeStyle = `rgba(0, 0, 0, ${density})`;
  context.lineWidth = thickness;
  context.beginPath();
  for (let step = 0; step <= steps; step += 1) {
    const [x, y] = project(start + (end - start) * step / steps);
    if (step === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.stroke();
}

function sampleWater(data, reflection, offset, opacity) {
  const channel = offset * 4;
  const wave = (255 - data[channel]) * data[channel + 3] / (255 * 255);
  return wave + reflection.density[offset] * opacity * (1 - wave);
}

function wakeSheen(wake, x, y) {
  const across = (x - wake.x) * wake.direction;
  if (across < -18) return 0;
  // Foreshorten the wavefront to sit on the same plane as the shore.
  const depth = (y - wake.y - across * .105) * 2.65;
  const distance = Math.hypot(across, depth) - wake.radius;
  const crest = clamp(1 - Math.abs(distance) / wake.band);
  const trail = clamp(1 - Math.abs(distance + 14) / (wake.band * 1.4));
  return (crest ** 2 + .23 * trail ** 2) * wake.energy * clamp((across + 18) / 35);
}

function drawGlyphs(context, samples, solid, reflection, reveal, time, waterline, wake) {
  const columns = solid.columns / 2;
  const rows = solid.rows / 2;
  const stepX = width / columns;
  const stepY = height / rows;
  const stride = solid.columns;
  const data = samples.data;
  const density = (offset, opacity) => solid.density[offset] || sampleWater(data, reflection, offset, opacity);
  context.clearRect(0, 0, width, height);
  context.font = `500 ${stepY * 1.35}px ui-monospace, Menlo, monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";

  for (let row = 0; row < rows; row += 1) {
    const y = (row + .5) * stepY;
    const below = y - waterline;
    const edgeFade = clamp((height - y) / 17);
    const ripple = .48 + .43 * Math.cos(below * .52 - time * 1.53);
    const reflectionOpacity = clamp(below / 9) * clamp(1 - below / 78) * (.17 + .47 * ripple);
    for (let column = 0; column < columns; column += 1) {
      const offset = row * 2 * stride + column * 2;
      const tone = (density(offset, reflectionOpacity) + density(offset + 1, reflectionOpacity)
        + density(offset + stride, reflectionOpacity) + density(offset + stride + 1, reflectionOpacity)) / 4;
      if (tone < .076) continue;

      const hasSolid = solid.density[offset] + solid.density[offset + 1]
        + solid.density[offset + stride] + solid.density[offset + stride + 1] > .16;
      const x = (column + .5) * stepX;
      const glint = wake && !hasSolid ? wakeSheen(wake, x, y) : 0;
      const luminousTone = tone + .115 * glint;
      const index = Math.min(glyphs.length - 1, Math.floor(luminousTone * (hasSolid ? 13.1 : 12.1)));
      const wave = .67 - y / height * .59 + x / width * .28;
      const arrive = clamp((reveal - wave) * 3.5);
      const sheen = reveal < 1 ? .09 * clamp(1 - Math.abs(reveal - wave - .18) * 6) : 0;
      context.fillStyle = hasSolid ? ink : waterInk;
      context.globalAlpha = clamp(.16 + luminousTone * 1.49 + sheen + .12 * glint, 0, .99)
        * (.32 + .68 * arrive) * edgeFade;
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
  let solid;
  let reflection;
  let visible = true;
  let paused = document.documentElement.dataset.motion === "paused";
  let elapsed = 0;
  let previous = null;
  let frame = 0;
  let yaw = 0;
  let pitch = 0;
  let targetYaw = 0;
  let targetPitch = 0;
  let settling = null;

  function render() {
    const time = motion.matches ? 0 : elapsed;
    const view = createCamera(.41 + yaw, .45 + pitch);
    const model = [...windmill, ...buildSails(.70 + time * turn / 16)];
    const reflect = ([x, y, z]) => view([
      x + .073 * Math.sin(y * 7.7 - time * 1.54) + .044 * Math.sin(y * 15 + time * .71),
      -.41 * Math.max(0, y) + .34 * waveHeight(x, z, time),
      z + .11,
    ]);
    sampler.clearRect(0, 0, width, height);
    drawSea(sampler, view, time);
    sampleMesh(solid, model, view);
    sampleMesh(reflection, model, reflect);
    const reveal = motion.matches || (paused && elapsed === 0) ? 1 : clamp(time / 1.13);
    let wake = null;
    if (settling) {
      const phase = (time - settling.started) / wakeDuration;
      if (phase >= 1) {
        settling = null;
      } else {
        const [x, y] = view([0, 0, .56]);
        wake = {
          x,
          y,
          direction: settling.direction,
          radius: 10 + 170 * (1 - (1 - phase) ** 1.4),
          band: 10 + phase * 5,
          energy: clamp(phase * 11) * (1 - phase) ** 1.28,
        };
      }
    }
    drawGlyphs(context, sampler.getImageData(0, 0, raster.width, raster.height),
      solid, reflection, reveal, time, view([0, 0, 0])[1], wake);
  }

  function resize() {
    const size = figure.getBoundingClientRect().width || width;
    const ratio = Math.min(devicePixelRatio || 1, 1.75);
    columns = Math.round(clamp(size / 4.65, 58, 94));
    rows = Math.round(columns * height / width * .90);
    raster.width = columns * 2;
    raster.height = rows * 2;
    solid = createMeshBuffer(raster.width, raster.height);
    reflection = createMeshBuffer(raster.width, raster.height);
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
    if (!visible || document.hidden || motion.matches || paused) return;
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
    if (!visible || document.hidden || events.signal.aborted) {
      settling = null;
      return;
    }
    if (motion.matches) {
      settling = null;
      yaw = 0;
      pitch = 0;
      safeRender();
    } else if (!paused) {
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
    if (!pointer.matches || motion.matches || paused || event.pointerType === "touch") return;
    const bounds = figure.getBoundingClientRect();
    targetYaw = (clamp((event.clientX - bounds.left) / bounds.width) - .5) * .087;
    targetPitch = (clamp((event.clientY - bounds.top) / bounds.height) - .5) * .056;
  }, listener);
  figure.addEventListener("pointerleave", () => {
    targetYaw = 0;
    targetPitch = 0;
  }, listener);
  document.addEventListener("visibilitychange", update, listener);
  document.addEventListener("portfolio-motion", (event) => {
    paused = event.detail?.paused === true;
    update();
  }, listener);
  document.addEventListener("portfolio-orbit-settle", (event) => {
    if (!visible || document.hidden || paused || motion.matches) return;
    const direction = event.detail?.direction;
    if (direction === 1 || direction === -1) settling = { direction, started: elapsed };
  }, listener);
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
