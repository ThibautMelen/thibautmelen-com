import { currentPalette, sampleRefraction } from "./ascii-refraction.js";

const ramp = ".,:~-+=*x%";
const foamRamp = ".:~-=+*";
const colors = {
  light: ["#284a99", "#5a78ad", "#7198cb", "#385788", "#386cb0"],
  dark: ["#7996e0", "#7696c5", "#b6cdeb", "#465f9a", "#e0edff"],
};

const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const hump = (x) => Math.exp(-(x * x));
const smooth = (value) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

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
  { z: -3.00, x: 2.2, breadth: 2.24, height: .61, spread: .76, phase: 2.40, lean: -.42, gain: .46, travel: .73 },
  { z: -.83, x: -2.75, breadth: 2.89, height: 2.12, spread: 1.10, phase: .34, lean: .63, gain: .83, travel: 1.04 },
  { z: 1.72, x: 1.68, breadth: 2.89, height: 1.04, spread: .95, phase: 4.80, lean: -.47, gain: .75, travel: 1.52 },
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

function triangle(buffer, a, b, c, tone, foam, crest = false) {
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
      buffer.crest[offset] = crest;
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
    crest: new Uint8Array(width * height),
    splash: new Float32Array(columns * rows),
  };
}

function swellAt(breaker, x, time, fall) {
  const phase = breaker.phase + x * .61 - time * 1.22;
  const movement = time * .71 + breaker.phase;
  const travel = breaker.travel * Math.sin(movement);
  const envelope = hump((x - breaker.x + travel) / breaker.breadth);
  const amplitude = .14 + breaker.height * envelope
    * (.85 + .15 * Math.sin(phase)) * (breaker === breakers[1] ? 1 - fall * .24 : 1);
  const z = breaker.z + .64 * Math.sin(phase) + .23 * Math.sin(x * 1.22 + movement)
    + (.17 + breaker.travel * .30) * Math.sin(movement);
  return { amplitude, z, envelope };
}

function rasterOcean(buffer, columns, rows, aspect, time) {
  const scaleY = buffer.height / 5.72;
  const scaleX = buffer.width / (5.72 * aspect);
  const cameraX = -.44 * clamp(1.9 - aspect);
  const phase = ((time + 1.56) % 5.45) / 5.45;
  const rise = smooth(phase / .29) * (1 - smooth((phase - .37) / .36));
  const fall = smooth((phase - .34) / .28) * (1 - smooth((phase - .63) / .37));
  const project = (x, y, z) => [
    buffer.width * .50 + (x - .13 * z - cameraX) * scaleX,
    buffer.height * .62 + (.34 * z - .94 * y + .045 * x) * scaleY,
    z + .36 * y + .06 * x,
  ];
  buffer.depth.fill(-Infinity);
  buffer.tone.fill(0);
  buffer.foam.fill(0);
  buffer.crest.fill(0);
  const { splash } = buffer;
  splash.fill(0);

  function sprayAt(x, y, z, strength) {
    const [u, v] = project(x, y, z);
    const col = Math.floor(u / 2);
    const row = Math.floor(v / 2);
    if (col < 0 || col >= columns || row < 0 || row >= rows) return;
    const offset = row * columns + col;
    splash[offset] = Math.max(splash[offset], strength);
  }

  for (const breaker of breakers) {
    function section(x) {
      const { amplitude, z, envelope } = swellAt(breaker, x, time, fall);
      const lean = breaker.lean * clamp(amplitude / breaker.height);
      const points = profile.map(([offset, height], index) => {
        const water = .079 * Math.sin(x * 1.85 + offset * 2.7 - time * 1.47 + breaker.phase);
        return project(x + curl[index] * lean, height * amplitude + water, z + offset * breaker.spread);
      });
      return { points, envelope };
    }

    let left = section(-9.8);
    for (let column = 1; column <= 62; column += 1) {
      const x = -9.8 + column * .316;
      const right = section(x);
      const ink = breaker.gain * (.13 + .87 * (left.envelope + right.envelope) / 2);
      for (let row = 0; row < profile.length - 1; row += 1) {
        const [, , base, whitecap] = profile[row];
        const thread = Math.sin(x * 2.5 + row * 1.32 - time * 1.77);
        const grain = Math.sin(x * 6.53 - row * 2.21 + time * 1.31);
        const tone = clamp((base + .062 * thread + .032 * grain) * ink);
        const foam = (whitecap * (.55 + .27 * thread + .17 * grain)
          + (row > 9 ? .14 * Math.max(0, thread + grain * .5) : 0)) * ink;
        triangle(buffer, left.points[row], right.points[row], right.points[row + 1], tone, foam);
        triangle(buffer, left.points[row], right.points[row + 1], left.points[row + 1], tone, foam);
      }
      left = right;
    }

    for (let particle = 0; particle < 28; particle += 1) {
      const seed = particle * 1.618 + breaker.phase;
      const drift = (time * .51 + particle * .373) % 1;
      const x = breaker.x + Math.sin(seed * 3.3) * breaker.breadth * .9 + drift * .49;
      const { amplitude, z } = swellAt(breaker, x, time, fall);
      if (amplitude < .88) continue;
      const leap = Math.sin(drift * Math.PI);
      const driftX = breaker.lean * clamp(amplitude / breaker.height) * (.85 + .42 * drift);
      sprayAt(x + driftX, amplitude * (.94 + leap * .26) + .25 * Math.sin(seed),
        z + .53 + drift * 1.05, leap * (.23 + .48 * Math.abs(Math.sin(seed))));
    }
  }
  const shift = .21 * Math.sin(time * .98) + .27 * rise;
  const heave = .11 * Math.sin(time * 1.17);
  const crest = lip.map(([x, y, thickness], index) => {
    const reach = smooth((index - 2) / (lip.length - 3));
    const pitch = fall * (.81 + 1.29 * reach);
    const drop = fall * (.11 + .76 * reach);
    return [
      x + shift + pitch,
      .14 + (y - .14) * (.54 + .46 * rise) - drop + heave * (.26 + .74 * reach),
      thickness * (1 + fall * (.16 + .27 * reach)),
    ];
  });
  const sections = crest.map(([x, y, thickness], index) => {
    const before = crest[Math.max(0, index - 1)];
    const after = crest[Math.min(crest.length - 1, index + 1)];
    const dx = after[0] - before[0];
    const dy = after[1] - before[1];
    const length = Math.hypot(dx, dy);
    return lipLayers.map(([part]) => {
      const distance = thickness * part;
      return project(x + distance * dy / length, y - distance * dx / length,
        .37 + .28 * Math.sin(part * Math.PI) + index * (.017 + .025 * fall));
    });
  });
  for (let section = 0; section < sections.length - 1; section += 1) {
    const a = sections[section];
    const b = sections[section + 1];
    for (let layer = 0; layer < lipLayers.length - 1; layer += 1) {
      const [, density, froth] = lipLayers[layer];
      const texture = Math.sin(section * 1.18 + layer * .81 - time * 1.53);
      const tone = density + .08 * texture;
      const foam = froth * (.92 + .08 * texture + .14 * fall);
      triangle(buffer, a[layer], b[layer], b[layer + 1], tone, foam, true);
      triangle(buffer, a[layer], b[layer + 1], a[layer + 1], tone, foam, true);
    }
  }

  // Foam is thrown over the lip, then falls into the advancing foreground wash.
  for (let particle = 0; particle < 67; particle += 1) {
    const seed = particle * 1.618;
    const spread = .5 + .5 * Math.sin(seed * 3.81);
    const release = .264 + ((particle * .38197) % 1) * .31;
    const age = (phase - release) / .31;
    if (age < 0 || age > 1) continue;
    const x = -1.82 + shift + .74 * fall + (1.18 + 2.74 * spread) * age + .30 * Math.sin(seed);
    const y = 2.76 + heave - .62 * fall + age * (.69 + spread * 1.04) - 2.81 * age * age
      + .29 * Math.sin(seed * 2.73);
    const z = .60 + age * (1.22 + .62 * spread);
    const brightness = Math.min(1, age * 11) * (1 - age) * (.37 + .49 * spread);
    sprayAt(x, y, z, brightness);
  }

  for (let trail = 0; trail < 5; trail += 1) {
    const drift = (time * .36 + trail * .20) % 1;
    const strength = Math.sin(drift * Math.PI) * (.35 + .44 * fall);
    const center = -.91 + 2.45 * Math.sin(time * .71 + trail * 2.1) + .79 * fall;
    for (let point = 0; point < 26; point += 1) {
      const along = (point - 12.5) / 12.5;
      const taper = (1 - Math.abs(along)) ** .72;
      const x = center + along * (3.21 + 1.35 * drift);
      const edge = Math.sin(point * .83 - time * 1.28 + trail);
      if (edge < -.18) continue;
      const z = 1.28 + 3.90 * drift + .29 * Math.sin(x * 1.07 - time * 1.55) + along * .38;
      sprayAt(x, .05 + .10 * edge, z, strength * (.57 + .43 * Math.abs(edge)) * taper);
    }
  }
  const [x, y] = project(-1.48 + shift + 1.32 * fall,
    .14 + 1.84 * (.54 + .46 * rise) - .56 * fall + heave, .59 + .31 * fall);
  return {
    splash,
    barrel: { x: x / 2, y: y / 2, rx: scaleX * (.84 + .22 * fall) / 2, ry: scaleY * (.33 + .24 * rise) / 2 },
  };
}

function oceanCells(buffer, columns, rows, aspect, time, paint, field = rasterOcean(buffer, columns, rows, aspect, time)) {
  const { splash, barrel } = field;
  for (let row = 0; row < rows; row += 1) {
    const y = (row + .5) / rows;
    const floor = smooth((.995 - y) / .19);
    const sky = smooth((y - .045) / .14);
    const barrelY = (row + .5 - barrel.y) / barrel.ry;
    for (let column = 0; column < columns; column += 1) {
      const offset = row * 2 * buffer.width + column * 2;
      const below = offset + buffer.width;
      const tone = (buffer.tone[offset] + buffer.tone[offset + 1] + buffer.tone[below] + buffer.tone[below + 1]) / 4;
      const spray = splash[row * columns + column];
      const foam = (buffer.foam[offset] + buffer.foam[offset + 1] + buffer.foam[below] + buffer.foam[below + 1]) / 4;
      if (tone < .085 && spray < .18 && foam < .22) continue;
      const crest = (buffer.crest[offset] + buffer.crest[offset + 1] + buffer.crest[below] + buffer.crest[below + 1]) / 4;
      const x = (column + .5) / columns;
      const edgeFade = smooth(x / .19) * smooth((1 - x) / .24) * floor * (.55 + .45 * sky);
      const current = .5 + .5 * Math.sin(6.8 * x + 7.3 * y - time * .81 + 1.8 * Math.sin(24 * x - 17 * y));
      const ribbon = .5 + .5 * Math.sin(55 * y + 18 * x + time * .94 + 1.6 * Math.sin(20 * x - 6 * y));
      const body = tone * (.49 + .51 * ribbon) * (.63 + .37 * current);
      const breaking = Math.max(foam, spray);
      if (crest < .25 && breaking < .38 && (body < .105 || (ribbon < .29 && tone < .49))) continue;
      const glint = .5 + .5 * Math.sin(column * .64 + row * 1.39 - time * .61);
      const shade = body * (1 - crest) + tone * crest;
      let glyph = ramp[Math.min(ramp.length - 1, Math.floor(shade * 10.3))];
      let color = crest > .29 || shade > .55 ? 0 : 1;
      let opacity = clamp((.11 + shade * .83 + crest * .14) * edgeFade);
      let hollow = 0;
      if (barrelY > -1.22 && barrelY < 1.08) {
        const u = (column + .5 - barrel.x) / barrel.rx;
        if (Math.abs(u) < 1.22) {
          const v = barrelY + u * .22;
          const radius = Math.hypot(u, v);
          if (radius < 1.03 && barrelY < .92) hollow = clamp((1.03 - radius) * 3.9);
        }
      }
      if (crest > .40 && foam < .33 && glint > .70) glyph = column < barrel.x ? "/" : "\\";
      if (foam > .25 || spray > .35 || (spray > .18 && tone < .17)) {
        glyph = foamRamp[Math.floor(clamp(foam * .75 + spray * .60 + glint * .17) * (foamRamp.length - 1))];
        color = breaking > .52 && (crest > .27 || y > .45) ? 4 : 2;
        opacity = clamp((.17 + breaking * .72 + crest * .13) * edgeFade);
      }
      if (hollow > .13 && tone > .15 && foam < .65 && spray < .37) {
        color = 3;
        glyph = ramp[Math.floor(2 + glint * 3 + hollow)];
        opacity = (.20 + .35 * hollow) * edgeFade;
      }
      if (opacity > .035) {
        const wash = Math.max(breaking, crest * shade * .66) * edgeFade;
        paint(glyph, color, opacity, column, row, wash);
      }
    }
  }
}

export function stillOcean(columns, rows, aspect, paint) {
  oceanCells(makeBuffer(columns, rows), columns, rows, aspect, 0, paint);
}

function cacheGlyphs(context, palette, stepY) {
  const letters = [...new Set(ramp + foamRamp + "/\\")];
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
  const wordmark = footer?.querySelector(".footer-wordmark");
  const foamCuts = wordmark?.querySelector(".storm-foam-cuts");
  if (!canvas || !poster || !foamCuts || !("IntersectionObserver" in window) || !("ResizeObserver" in window)) return;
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
  let columns, rows, aspect, viewWidth, viewHeight, buffer, atlas;
  let lettering;
  let field, sampledTime, tintContext, tintAtlas, lens, touchPointer;

  function paint() {
    try {
      const { width, height } = canvas;
      const stepX = width / columns;
      const stepY = height / rows;
      const sceneTime = reduced ? 0 : time;
      if (!atlas) {
        const theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
        atlas = cacheGlyphs(sprites, colors[theme], stepY);
      }
      const activeLens = lens?.level > .01 ? lens : null;
      if (activeLens && !tintAtlas) {
        tintContext ??= document.createElement("canvas").getContext("2d");
        if (tintContext) tintAtlas = cacheGlyphs(tintContext, currentPalette().slice(2), stepY);
      }
      if (!field || sampledTime !== sceneTime) {
        field = rasterOcean(buffer, columns, rows, aspect, sceneTime);
        sampledTime = sceneTime;
      }
      context.clearRect(0, 0, width, height);
      const { size, slots } = atlas;
      const refraction = {};
      const compact = viewWidth < 500 ? .78 : 1;
      const radiusX = (activeLens?.touch ? 116 : 100) * compact;
      const radiusY = (activeLens?.touch ? 88 : 73) * compact;
      const warp = reduced ? 0 : activeLens?.touch ? .62 : .90;
      const scaleX = width / viewWidth;
      const scaleY = height / viewHeight;
      let cuts = "";
      oceanCells(buffer, columns, rows, aspect, sceneTime, (glyph, color, opacity, column, row, wash) => {
        const slot = slots.get(glyph) * size;
        let x = (column + .5) * stepX - size / 2;
        let y = (row + .5) * stepY - size / 2;
        let chroma = 0;
        if (activeLens && tintAtlas) {
          const dx = ((column + .5) / columns - activeLens.x) * viewWidth / radiusX;
          const dy = ((row + .5) / rows - activeLens.y) * viewHeight / radiusY;
          const distance = dx * dx + dy * dy;
          if (distance < 1) {
            sampleRefraction(activeLens, dx, dy, distance, refraction);
            chroma = refraction.chroma;
            x += refraction.dx * warp * scaleX;
            y += refraction.dy * warp * scaleY;
          }
        }
        if (chroma < .98) {
          context.globalAlpha = opacity * (1 - chroma);
          context.drawImage(sprites.canvas, slot, color * size, size, size, x, y, size, size);
        }
        if (chroma > .015) {
          context.globalAlpha = clamp(opacity * chroma * (1 + .24 * chroma));
          context.drawImage(tintContext.canvas, slot, (refraction.row - 2) * size, size, size, x, y, size, size);
        }
        if (wash > .24) {
          const centerX = x + size / 2;
          const centerY = y + size / 2;
          if (centerX > lettering.left && centerX < lettering.right
            && centerY > lettering.top && centerY < lettering.bottom) {
            const cutX = (centerX - lettering.left) * lettering.scaleX;
            const cutY = (centerY - lettering.top) * lettering.scaleY;
            const spread = .27 + wash * .50;
            const halfX = stepX * lettering.scaleX * spread;
            const halfY = stepY * lettering.scaleY * spread;
            // Cut the ink where the same projected foam glyph passes in front.
            const left = Math.round(cutX - halfX);
            const right = Math.round(cutX + halfX);
            cuts += `M${left} ${Math.round(cutY - halfY * .65)} ${right} ${Math.round(cutY - halfY)}V${Math.round(cutY + halfY * .65)}L${left} ${Math.round(cutY + halfY)}Z`;
          }
        }
      }, field);
      if (foamCuts.getAttribute("d") !== cuts) foamCuts.setAttribute("d", cuts);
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
    const interval = lens ? 31 : 47;
    if (dirty || (!reduced && gap >= interval)) {
      time += reduced ? 0 : Math.min(gap / 1000, .10);
      if (!reduced && lens) advanceLens(now, gap);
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
    if (buffer && width === canvas.width && height === canvas.height && rect.width === viewWidth && rect.height === viewHeight) return;
    const ink = wordmark.getBoundingClientRect();
    const { width: inkWidth, height: inkHeight } = wordmark.viewBox.baseVal;
    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    lettering = {
      left: (ink.left - rect.left) * scaleX,
      right: (ink.right - rect.left) * scaleX,
      top: (ink.top - rect.top) * scaleY,
      bottom: (ink.bottom - rect.top) * scaleY,
      scaleX: inkWidth / (ink.width * scaleX),
      scaleY: inkHeight / (ink.height * scaleY),
    };
    canvas.width = width;
    canvas.height = height;
    viewWidth = rect.width;
    viewHeight = rect.height;
    columns = Math.round(clamp(rect.width / 6.5, 42, 152));
    rows = Math.round(clamp(rect.height / 7.7, 24, 48));
    aspect = rect.width / rect.height;
    buffer = makeBuffer(columns, rows);
    field = null;
    atlas = null;
    tintAtlas = null;
    dirty = true;
    schedule();
  }

  function update() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    previous = null;
    if (!visible || document.hidden) clearLens();
    schedule();
  }

  function onMotion(event) {
    reduced = event.matches;
    clearLens();
    dirty = true;
    update();
  }

  function advanceLens(now, gap) {
    if (lens.release) {
      const progress = clamp((now - lens.release.at) / (lens.touch ? 320 : 205));
      lens.level = lens.release.level * (1 - smooth(progress));
      if (progress === 1) {
        lens = null;
        return;
      }
    } else {
      const ease = 1 - Math.exp(-gap / 54);
      lens.x += (lens.aimX - lens.x) * ease;
      lens.y += (lens.aimY - lens.y) * ease;
      lens.level += (.91 - lens.level) * ease;
    }
    lens.phase = now * (lens.touch ? .00105 : .00036) % 1;
  }

  function clearLens() {
    touchPointer = undefined;
    if (!lens) return;
    lens = null;
    dirty = true;
  }

  function releaseLens() {
    if (!lens) return;
    if (reduced) clearLens();
    else lens.release = { at: performance.now(), level: lens.level };
    schedule();
  }

  function aim(event) {
    const touch = event.pointerType === "touch";
    if (!event.isPrimary || !visible || document.hidden || (touch && touchPointer !== event.pointerId)) return;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const x = clamp((event.clientX - bounds.left) / bounds.width);
    const y = clamp((event.clientY - bounds.top) / bounds.height);
    if (!lens || lens.touch !== touch) {
      lens = { x, y, touch, level: .27, phase: 0, release: null };
      dirty = true;
    }
    lens.aimX = x;
    lens.aimY = y;
    lens.release = null;
    if (touch || reduced) {
      lens.x = x;
      lens.y = y;
      lens.level = .96;
    }
    if (reduced) dirty = true;
    schedule();
  }

  function dispose() {
    if (frame) cancelAnimationFrame(frame);
    events.abort();
    motion.removeEventListener("change", onMotion);
    visibility.disconnect();
    size.disconnect();
    foamCuts.removeAttribute("d");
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
    tintAtlas = null;
    dirty = true;
    if (visible && buffer && !canvas.hidden && !document.hidden) paint();
    else schedule();
  }, listener);
  document.addEventListener("visibilitychange", update, listener);
  canvas.addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "touch") aim(event);
  }, listener);
  canvas.addEventListener("pointermove", aim, listener);
  canvas.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "touch" && !lens?.touch) releaseLens();
  }, listener);
  canvas.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.pointerType !== "touch") return;
    touchPointer = event.pointerId;
    aim(event);
  }, listener);
  canvas.addEventListener("pointerup", (event) => {
    if (touchPointer !== event.pointerId) return;
    aim(event);
    touchPointer = undefined;
    releaseLens();
  }, listener);
  for (const type of ["pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(type, (event) => {
      if (touchPointer !== event.pointerId && (event.pointerType === "touch" || lens?.touch)) return;
      clearLens();
      schedule();
    }, listener);
  }
  canvas.addEventListener("contextlost", dispose, listener);
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) dispose();
  }, listener);
  motion.addEventListener("change", onMotion);
  visibility.observe(footer);
  size.observe(footer);
}

if (typeof document !== "undefined") mountOcean();
