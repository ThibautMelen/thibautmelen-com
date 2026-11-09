const ramp = ".:-~=+*x%#@";
const foamRamp = ".:~-=+*";
const colors = {
  light: ["#142c88", "#2453b8", "#4b79dc", "#0d226c", "#1744c7"],
  dark: ["#7e9cff", "#8aafff", "#dceaff", "#3d5eaf", "#edf5ff"],
};

const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const hump = (x) => Math.exp(-(x * x));

// Profiles run from the back of the swell to its hollow face and broken foot.
const profile = [
  [-2.10, .015, .15, 0], [-1.58, .08, .22, 0], [-1.10, .19, .28, 0],
  [-.72, .36, .37, .01], [-.43, .58, .44, .06], [-.19, .82, .48, .18],
  [.13, 1, .45, .57], [.47, .99, .37, .88], [.73, .86, .43, .71],
  [.67, .70, .66, .25], [.37, .53, .85, .04], [.46, .29, .76, .14],
  [1.08, .09, .56, .42], [1.80, .015, .30, .19],
];

const curl = [0, 0, .03, .08, .16, .31, .66, 1.11, 1.30, 1.20, .71, .34, .10, 0];
const breakers = [
  { z: -3.50, x: 3.2, breadth: 3.65, height: 1.02, spread: .91, phase: 2.40, lean: -.52, gain: .65 },
  { z: -.90, x: -2.75, breadth: 2.78, height: 2.06, spread: 1.13, phase: .34, lean: .50, gain: .86 },
  { z: 2.52, x: 3.30, breadth: 3.80, height: 1.11, spread: 1.12, phase: 4.80, lean: -.39, gain: .76 },
];

// A transverse crest turns into the opening instead of continuing along the swell.
const lip = [
  [-5.25, .30, .87], [-4.46, .69, 1.16], [-3.78, 1.39, 1.19], [-3.30, 2.12, 1.05],
  [-2.88, 2.71, .85], [-2.36, 3.03, .67], [-1.77, 3.09, .49], [-1.24, 2.97, .36],
  [-.86, 2.72, .28], [-.73, 2.43, .23], [-.83, 2.23, .18], [-1.06, 2.16, .14], [-1.28, 2.23, .08],
];
const lipLayers = [
  [0, .62, .98], [.15, .38, .64], [.28, .62, .12], [.52, .78, .02], [.77, .60, .11], [1, .40, .20],
];

const edge = (a, b, x, y) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);

function triangle(buffer, a, b, c, tone, foam) {
  const area = edge(a, b, c[0], c[1]);
  if (Math.abs(area) < .008) return;
  const left = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
  const right = Math.min(buffer.width - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
  const top = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
  const bottom = Math.min(buffer.height - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
  const inverse = 1 / area;
  for (let row = top; row <= bottom; row += 1) {
    for (let column = left; column <= right; column += 1) {
      const u = edge(b, c, column + .5, row + .5) * inverse;
      const v = edge(c, a, column + .5, row + .5) * inverse;
      const w = 1 - u - v;
      if (Math.min(u, v, w) < -.0001) continue;
      const offset = row * buffer.width + column;
      const depth = u * a[2] + v * b[2] + w * c[2];
      if (depth <= buffer.depth[offset]) continue;
      buffer.depth[offset] = depth;
      buffer.tone[offset] = tone;
      buffer.foam[offset] = foam;
    }
  }
}

function makeBuffer(columns, rows) {
  const width = columns * 2;
  const height = rows * 2;
  return {
    width,
    height,
    depth: new Float32Array(width * height),
    tone: new Float32Array(width * height),
    foam: new Float32Array(width * height),
    splash: new Float32Array(columns * rows),
  };
}

function swellAt(breaker, x, time) {
  const phase = breaker.phase + x * .58 - time * .70;
  const movement = time * .46 + breaker.phase;
  const amplitude = .29 + breaker.height * hump((x - breaker.x + .42 * Math.sin(movement)) / breaker.breadth)
    * (.90 + .10 * Math.sin(phase));
  const z = breaker.z + .42 * Math.sin(phase) + .14 * Math.sin(x * 1.22 + movement)
    + .19 * Math.sin(movement);
  return { amplitude, z };
}

function rasterOcean(buffer, columns, rows, aspect, time) {
  const scaleY = buffer.height / 5.72;
  const scaleX = buffer.width / (5.72 * aspect);
  const project = (x, y, z) => [
    buffer.width * .50 + (x - .13 * z) * scaleX,
    buffer.height * .62 + (.34 * z - .94 * y + .045 * x) * scaleY,
    z + .36 * y + .06 * x,
  ];
  buffer.depth.fill(-Infinity);
  buffer.tone.fill(0);
  buffer.foam.fill(0);
  const { splash } = buffer;
  splash.fill(0);

  for (const breaker of breakers) {
    function section(x) {
      const { amplitude, z } = swellAt(breaker, x, time);
      const lean = breaker.lean * clamp(amplitude / breaker.height);
      return profile.map(([offset, height], index) => {
        const water = .053 * Math.sin(x * 1.85 + offset * 2.7 - time * .93 + breaker.phase);
        return project(x + curl[index] * lean, height * amplitude + water, z + offset * breaker.spread);
      });
    }

    let left = section(-9.8);
    for (let column = 1; column <= 62; column += 1) {
      const x = -9.8 + column * .316;
      const right = section(x);
      for (let row = 0; row < profile.length - 1; row += 1) {
        const [, , base, whitecap] = profile[row];
        const thread = Math.sin(x * 2.9 + row * 1.32 - time * .89);
        const grain = Math.sin(x * 6.53 - row * 2.21 + time * .72);
        const tone = clamp((base + .077 * thread + .038 * grain) * breaker.gain);
        const foam = (whitecap * (.55 + .27 * thread + .17 * grain)
          + (row > 9 ? .16 * Math.max(0, thread + grain * .5) : 0)) * breaker.gain;
        triangle(buffer, left[row], right[row], right[row + 1], tone, foam);
        triangle(buffer, left[row], right[row + 1], left[row + 1], tone, foam);
      }
      left = right;
    }

    for (let particle = 0; particle < 24; particle += 1) {
      const seed = particle * 1.618 + breaker.phase;
      const drift = (time * .31 + particle * .373) % 1;
      const x = breaker.x + Math.sin(seed * 3.3) * breaker.breadth * .9 + drift * .29;
      const { amplitude, z } = swellAt(breaker, x, time);
      if (amplitude < .88) continue;
      const leap = Math.sin(drift * Math.PI);
      const driftX = breaker.lean * clamp(amplitude / breaker.height) * (.85 + .42 * drift);
      const [u, v] = project(x + driftX, amplitude * (.94 + leap * .24) + .25 * Math.sin(seed),
        z + .53 + drift * .81);
      const col = Math.floor(u / 2);
      const row = Math.floor(v / 2);
      if (col < 0 || col >= columns || row < 0 || row >= rows) continue;
      const offset = row * columns + col;
      splash[offset] = Math.max(splash[offset], leap * (.22 + .41 * Math.abs(Math.sin(seed))));
    }
  }
  const shift = .26 * Math.sin(time * .62);
  const heave = .08 * Math.sin(time * .78);
  const sections = lip.map(([x, y, thickness], index) => {
    const before = lip[Math.max(0, index - 1)];
    const after = lip[Math.min(lip.length - 1, index + 1)];
    const dx = after[0] - before[0];
    const dy = after[1] - before[1];
    const length = Math.hypot(dx, dy);
    return lipLayers.map(([part]) => {
      const distance = thickness * part;
      return project(x + shift + distance * dy / length, y + heave - distance * dx / length,
        .37 + .28 * Math.sin(part * Math.PI) + index * .017);
    });
  });
  for (let section = 0; section < sections.length - 1; section += 1) {
    const a = sections[section];
    const b = sections[section + 1];
    for (let layer = 0; layer < lipLayers.length - 1; layer += 1) {
      const [, density, froth] = lipLayers[layer];
      const texture = Math.sin(section * 1.18 + layer * .81 - time * .72);
      const tone = density + .08 * texture;
      const foam = froth * (.92 + .08 * texture);
      triangle(buffer, a[layer], b[layer], b[layer + 1], tone, foam);
      triangle(buffer, a[layer], b[layer + 1], a[layer + 1], tone, foam);
    }
  }

  for (let trail = 0; trail < 3; trail += 1) {
    for (let particle = 0; particle < 8; particle += 1) {
      const progress = (particle + .45 * Math.sin(time * .88 + trail)) / 7;
      const [u, v] = project(-2.06 + trail * .51 + progress * (1.53 + trail * .23) + shift,
        3.14 - trail * .24 + .36 * Math.sin(progress * Math.PI) + heave, .61);
      const col = Math.floor(u / 2);
      const row = Math.floor(v / 2);
      if (col < 0 || col >= columns || row < 0 || row >= rows) continue;
      const offset = row * columns + col;
      splash[offset] = Math.max(splash[offset], .58 - .32 * clamp(progress));
    }
  }
  const [x, y] = project(-1.48 + shift, 1.98 + heave, .59);
  return { splash, barrel: { x: x / 2, y: y / 2, rx: scaleX * .84 / 2, ry: scaleY * .57 / 2 } };
}

function oceanCells(buffer, columns, rows, aspect, time, paint) {
  const { splash, barrel } = rasterOcean(buffer, columns, rows, aspect, time);
  for (let row = 0; row < rows; row += 1) {
    const floor = clamp((rows - row - .5) / 5.5);
    const barrelY = (row + .5 - barrel.y) / barrel.ry;
    for (let column = 0; column < columns; column += 1) {
      const offset = row * 2 * buffer.width + column * 2;
      const below = offset + buffer.width;
      const tone = (buffer.tone[offset] + buffer.tone[offset + 1] + buffer.tone[below] + buffer.tone[below + 1]) / 4;
      const spray = splash[row * columns + column];
      const foam = (buffer.foam[offset] + buffer.foam[offset + 1] + buffer.foam[below] + buffer.foam[below + 1]) / 4;
      if (tone < .085 && spray < .18 && foam < .22) continue;
      const edgeFade = clamp((Math.min(column, columns - column - 1) + .6) / 6) * floor;
      const glint = .5 + .5 * Math.sin(column * .64 + row * 1.39 - time * .61);
      let glyph = ramp[Math.min(ramp.length - 1, Math.floor(tone * 11.8))];
      let color = tone > .57 ? 0 : 1;
      let opacity = clamp((.17 + tone * 1.02) * edgeFade);
      let hollow = 0;
      if (barrelY > -1.22 && barrelY < 1.08) {
        const u = (column + .5 - barrel.x) / barrel.rx;
        if (Math.abs(u) < 1.22) {
          const v = barrelY + u * .22;
          const radius = Math.hypot(u, v);
          if (radius < 1.03 && barrelY < .92) hollow = clamp((1.03 - radius) * 3.9);
        }
      }
      if (foam > .22 || (spray > .18 && tone < .17)) {
        glyph = foamRamp[Math.floor(clamp(foam * .75 + spray * .60 + glint * .17) * (foamRamp.length - 1))];
        color = foam > .72 ? 4 : 2;
        opacity = clamp((.26 + Math.max(foam, spray) * .83) * edgeFade);
      }
      if (hollow > .13 && tone > .15 && foam < .65) {
        color = 3;
        glyph = ramp[Math.floor(2 + glint * 3 + hollow)];
        opacity = (.27 + .38 * hollow) * edgeFade;
      }
      if (opacity > .035) paint(glyph, color, opacity, column, row);
    }
  }
}

export function stillOcean(columns, rows, aspect, paint) {
  oceanCells(makeBuffer(columns, rows), columns, rows, aspect, 0, paint);
}

function cacheGlyphs(context, palette, stepY) {
  const letters = [...new Set(ramp + foamRamp)];
  const size = Math.ceil(stepY * 1.75);
  context.canvas.width = size * letters.length;
  context.canvas.height = size * palette.length;
  context.font = `500 ${stepY * 1.32}px ui-monospace, Menlo, monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  palette.forEach((color, row) => {
    context.fillStyle = color;
    letters.forEach((glyph, column) => context.fillText(glyph, (column + .5) * size, (row + .5) * size));
  });
  return { size, slots: new Map(letters.map((glyph, index) => [glyph, index])) };
}

function mountOcean() {
  const footer = document.querySelector(".storm-ocean");
  const canvas = footer?.querySelector(".storm-canvas");
  const poster = footer?.querySelector(".storm-poster");
  if (!canvas || !poster || !("IntersectionObserver" in window) || !("ResizeObserver" in window)) return;
  const context = canvas.getContext("2d");
  const sprites = document.createElement("canvas").getContext("2d");
  if (!context || !sprites) return;

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const events = new AbortController();
  const listener = { signal: events.signal };
  let reduced = motion.matches;
  let visible = false;
  let dirty = true;
  let time = 0;
  let previous = null;
  let frame = 0;
  let columns, rows, aspect, buffer, atlas;

  function paint() {
    try {
      const { width, height } = canvas;
      const stepX = width / columns;
      const stepY = height / rows;
      if (!atlas) {
        const theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
        atlas = cacheGlyphs(sprites, colors[theme], stepY);
      }
      context.clearRect(0, 0, width, height);
      const { size, slots } = atlas;
      oceanCells(buffer, columns, rows, aspect, reduced ? 0 : time, (glyph, color, opacity, column, row) => {
        context.globalAlpha = opacity;
        context.drawImage(sprites.canvas, slots.get(glyph) * size, color * size, size, size,
          (column + .5) * stepX - size / 2, (row + .5) * stepY - size / 2, size, size);
      });
      context.globalAlpha = 1;
      dirty = false;
      if (canvas.hidden) {
        canvas.hidden = false;
        poster.hidden = true;
      }
    } catch {
      dispose();
    }
  }

  function schedule() {
    if (frame || !visible || !buffer || document.hidden || events.signal.aborted) return;
    if (dirty || !reduced) frame = requestAnimationFrame(tick);
  }

  function tick(now) {
    frame = 0;
    if (!visible || document.hidden) return;
    if (previous === null) previous = now;
    const gap = now - previous;
    if (dirty || (!reduced && gap >= 47)) {
      time += reduced ? 0 : Math.min(gap / 1000, .10);
      previous = now;
      paint();
    }
    schedule();
  }

  function resize() {
    if (!visible) return;
    const rect = footer.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    const width = Math.round(rect.width * dpr);
    const height = Math.round(rect.height * dpr);
    if (buffer && width === canvas.width && height === canvas.height) return;
    canvas.width = width;
    canvas.height = height;
    columns = Math.round(clamp(rect.width / 6.5, 42, 152));
    rows = Math.round(clamp(rect.height / 7.7, 24, 48));
    aspect = rect.width / rect.height;
    buffer = makeBuffer(columns, rows);
    atlas = null;
    dirty = true;
    schedule();
  }

  function update() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    previous = null;
    schedule();
  }

  function onMotion(event) {
    reduced = event.matches;
    dirty = true;
    update();
  }

  function dispose() {
    if (frame) cancelAnimationFrame(frame);
    events.abort();
    motion.removeEventListener("change", onMotion);
    visibility.disconnect();
    size.disconnect();
    canvas.hidden = true;
    poster.hidden = false;
  }

  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) resize();
    update();
  });
  const size = new ResizeObserver(resize);
  document.addEventListener("portfolio-theme-change", () => {
    atlas = null;
    dirty = true;
    if (visible && buffer && !canvas.hidden && !document.hidden) paint();
    else schedule();
  }, listener);
  document.addEventListener("visibilitychange", update, listener);
  canvas.addEventListener("contextlost", dispose, listener);
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) dispose();
  }, listener);
  motion.addEventListener("change", onMotion);
  visibility.observe(footer);
  size.observe(footer);
}

if (typeof document !== "undefined") mountOcean();
