import { currentPalette, sampleRefraction } from "./ascii-refraction.js";

const ramp = ".,:~-+=*x%";
const foamRamp = ".:~-=+*";
const colors = {
  light: ["#284a99", "#5a78ad", "#7198cb", "#385788", "#3568bd", "#168ba2", "#3f7dcc", "#7961bb"],
  dark: ["#7996e0", "#7696c5", "#b6cdeb", "#465f9a", "#eef6ff", "#75e4f6", "#d2edff", "#c0a5ff"],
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

const nearProfile = [
  ...profile,
  [2.42, .015, .52, .48], [3.12, .012, .46, .40], [3.83, .008, .37, .32],
];

const curl = [0, 0, .03, .08, .16, .31, .66, 1.11, 1.30, 1.20, .71, .34, .10, 0];
const breakers = [
  { z: -3.00, x: 2.2, breadth: 2.14, height: .61, spread: .76, phase: 2.40, lean: -.42, gain: .39, travel: .73 },
  { z: -.83, x: -2.75, breadth: 2.89, height: 2.18, spread: 1.10, phase: .34, lean: .68, gain: .86, travel: 1.04 },
  { z: 1.72, x: 1.68, breadth: 2.78, height: 1.04, spread: .95, phase: 4.80, lean: -.47, gain: .69, travel: 1.52 },
];

// A transverse crest turns into the opening instead of continuing along the swell.
const lip = [
  [-5.25, .30, .87], [-4.46, .77, 1.10], [-3.82, 1.48, 1.12], [-3.39, 2.25, .98],
  [-2.96, 2.87, .76], [-2.43, 3.24, .60], [-1.79, 3.31, .45], [-1.18, 3.14, .34],
  [-.72, 2.89, .27], [-.48, 2.55, .21], [-.53, 2.23, .17], [-.79, 2.08, .13], [-1.07, 2.13, .08],
];
const lipLayers = [
  [0, .65, .98], [.16, .47, .73], [.30, .68, .21], [.54, .78, .025], [.78, .57, .12], [1, .37, .17],
];

const edge = (a, b, x, y) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);

function triangle(buffer, a, b, c, tone, foam, crest = false) {
  const area = edge(a, b, c[0], c[1]);
  if (Math.abs(area) < .008) return;
  const left = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
  const right = Math.min(buffer.width - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
  if (left > right) return;
  const top = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
  const bottom = Math.min(buffer.height - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
  const inverse = 1 / area;
  const uDx = c[0] - b[0], uDy = c[1] - b[1];
  const vDx = a[0] - c[0], vDy = a[1] - c[1];
  for (let row = top; row <= bottom; row += 1) {
    const uRow = uDx * (row + .5 - b[1]);
    const vRow = vDx * (row + .5 - c[1]);
    for (let column = left; column <= right; column += 1) {
      const x = column + .5;
      const u = (uRow - uDy * (x - b[0])) * inverse;
      const v = (vRow - vDy * (x - c[0])) * inverse;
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

function makeRipples(columns, rows) {
  // The spatial ripples stay fixed while the wave phase travels through them.
  const ripples = new Float64Array(columns * rows * 2);
  for (let row = 0; row < rows; row += 1) {
    const y = (row + .5) / rows;
    for (let column = 0; column < columns; column += 1) {
      const x = (column + .5) / columns;
      const offset = (row * columns + column) * 2;
      ripples[offset] = 1.8 * Math.sin(24 * x - 17 * y);
      ripples[offset + 1] = 1.6 * Math.sin(20 * x - 6 * y);
    }
  }
  return ripples;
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
    splashDepth: new Float32Array(columns * rows),
    ripples: makeRipples(columns, rows),
    sections: Array.from({ length: 2 }, () => nearProfile.map(() => [0, 0, 0])),
  };
}

function swellAt(breaker, x, time, fall, sample) {
  const phase = breaker.phase + x * .61 - time * 1.22;
  const movement = time * .71 + breaker.phase;
  const travel = breaker.travel * Math.sin(movement);
  const envelope = hump((x - breaker.x + travel) / breaker.breadth);
  const amplitude = .14 + breaker.height * envelope
    * (.85 + .15 * Math.sin(phase)) * (breaker === breakers[1] ? 1 - fall * .24 : 1);
  const z = breaker.z + .64 * Math.sin(phase) + .23 * Math.sin(x * 1.22 + movement)
    + (.17 + breaker.travel * .30) * Math.sin(movement);
  sample.amplitude = amplitude;
  sample.z = z;
  sample.envelope = envelope;
  return sample;
}

function rasterOcean(buffer, columns, rows, aspect, time, bleed = false) {
  const scaleY = buffer.height / 5.72;
  const scaleX = buffer.width / ((bleed ? 5.30 : 5.72) * aspect);
  const horizon = bleed ? .56 : .62;
  const depthPitch = bleed ? .49 : .34;
  const cameraX = -.44 * clamp(1.9 - aspect);
  const phase = ((time + 1.78) % 6.2) / 6.2;
  const rise = smooth(phase / .28) * (1 - smooth((phase - .37) / .43));
  const fall = smooth((phase - .31) / .27) * (1 - smooth((phase - .61) / .38));
  const impact = smooth((phase - .45) / .17) * (1 - smooth((phase - .67) / .30));
  const project = (x, y, z, point = []) => {
    point[0] = buffer.width * .50 + (x - .13 * z - cameraX) * scaleX;
    point[1] = buffer.height * horizon + (depthPitch * z - .94 * y + .045 * x) * scaleY;
    point[2] = z + .36 * y + .06 * x;
    return point;
  };
  buffer.depth.fill(-Infinity);
  buffer.tone.fill(0);
  buffer.foam.fill(0);
  buffer.crest.fill(0);
  const { splash, splashDepth } = buffer;
  splash.fill(0);
  const projectedSpray = [0, 0, 0];
  const swell = { amplitude: 0, z: 0, envelope: 0 };

  function sprayAt(x, y, z, strength) {
    const [u, v, depth] = project(x, y, z, projectedSpray);
    const col = Math.floor(u / 2);
    const row = Math.floor(v / 2);
    if (col < 0 || col >= columns || row < 0 || row >= rows) return;
    const offset = row * columns + col;
    if (strength > splash[offset]) {
      splash[offset] = strength;
      splashDepth[offset] = depth;
    }
  }

  for (const breaker of breakers) {
    const foreground = bleed && breaker === breakers[2];
    const crossSection = foreground ? nearProfile : profile;
    function section(x, points) {
      const { amplitude, z, envelope } = swellAt(breaker, x, time, fall, swell);
      const lean = breaker.lean * clamp(amplitude / breaker.height);
      for (let index = 0; index < crossSection.length; index += 1) {
        const [offset, height] = crossSection[index];
        const water = .079 * Math.sin(x * 1.85 + offset * 2.7 - time * 1.47 + breaker.phase);
        project(x + (curl[index] ?? 0) * lean, height * amplitude + water, z + offset * breaker.spread, points[index]);
      }
      return envelope;
    }

    // Rasterize a strip at a time, reusing the two projected cross-sections.
    let [left, right] = buffer.sections;
    let leftEnvelope = section(-9.8, left);
    for (let column = 1; column <= 62; column += 1) {
      const x = -9.8 + column * .316;
      const rightEnvelope = section(x, right);
      const ink = breaker.gain * (.13 + .87 * (leftEnvelope + rightEnvelope) / 2);
      const nearInk = foreground ? Math.max(ink, .42 + .07 * Math.sin(x * .76 - time * .87)) : ink;
      for (let row = 0; row < crossSection.length - 1; row += 1) {
        const [, , base, whitecap] = crossSection[row];
        const thread = Math.sin(x * 2.5 + row * 1.32 - time * 1.77);
        const grain = Math.sin(x * 6.53 - row * 2.21 + time * 1.31);
        const surfaceInk = foreground && row >= profile.length - 2 ? nearInk : ink;
        const tone = clamp((base + .062 * thread + .032 * grain) * surfaceInk);
        const foam = (whitecap * (.55 + .27 * thread + .17 * grain)
          + (row > 9 ? .14 * Math.max(0, thread + grain * .5) : 0)) * surfaceInk;
        triangle(buffer, left[row], right[row], right[row + 1], tone, foam);
        triangle(buffer, left[row], right[row + 1], left[row + 1], tone, foam);
      }
      const previous = left;
      left = right;
      right = previous;
      leftEnvelope = rightEnvelope;
    }

    for (let particle = 0; particle < 28; particle += 1) {
      const seed = particle * 1.618 + breaker.phase;
      const drift = (time * .51 + particle * .373) % 1;
      const x = breaker.x + Math.sin(seed * 3.3) * breaker.breadth * .9 + drift * .49;
      const { amplitude, z } = swellAt(breaker, x, time, fall, swell);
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
    const pitch = fall * (.64 + 2.09 * reach);
    const drop = fall * (.12 + 1.19 * reach);
    return [
      x + shift + pitch,
      .14 + (y - .14) * (.56 + .44 * rise) - drop + heave * (.26 + .74 * reach),
      thickness * (1 + fall * (.22 + .34 * reach)),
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
        .39 + .31 * Math.sin(part * Math.PI) + index * (.017 + .049 * fall));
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

  // The thin throw lifts off the lip before the brighter impact fan breaks forward.
  for (let particle = 0; particle < 88; particle += 1) {
    const seed = particle * 1.618;
    const spread = .5 + .5 * Math.sin(seed * 3.81);
    const foreground = particle >= 52;
    const release = (foreground ? .46 : .22) + ((particle * .38197) % 1) * (foreground ? .25 : .31);
    const age = (phase - release) / (foreground ? .27 : .37);
    if (age < 0 || age > 1) continue;
    const x = shift + .32 * Math.sin(seed) + (foreground
      ? -.68 + 1.95 * fall + (spread - .23) * 4.4 * age
      : -1.80 + 1.22 * fall + (1.29 + 2.85 * spread) * age);
    const y = .25 * Math.sin(seed * 2.73) + (foreground
      ? .57 + age * (2.19 + 1.12 * spread) - 2.48 * age * age
      : 2.83 + heave - .91 * fall + age * (.86 + 1.18 * spread) - 3.27 * age * age);
    const z = foreground ? 1.32 + age * (1.18 + 1.33 * spread) : .48 + age * (1.38 + .80 * spread);
    const brightness = smooth(age / .12) * (1 - smooth((age - .38) / .62)) * (.32 + .62 * spread)
      * (foreground ? .36 + .64 * impact : .83);
    sprayAt(x, y, z, brightness);
  }

  for (let trail = 0; trail < 5; trail += 1) {
    const drift = (time * .36 + trail * .20) % 1;
    const strength = Math.sin(drift * Math.PI) * (.35 + .47 * impact);
    const center = -.91 + 2.45 * Math.sin(time * .71 + trail * 2.1) + 1.02 * fall;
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
  const [x, y] = project(-1.67 + shift + 1.79 * fall,
    .14 + 2.04 * (.56 + .44 * rise) - .91 * fall + heave, .61 + .57 * fall);
  return {
    splash,
    phase,
    barrel: {
      x: x / 2, y: y / 2,
      rx: scaleX * (1.02 + .27 * fall) / 2,
      ry: scaleY * (.43 + .34 * rise) * (1 - .23 * fall) / 2,
    },
  };
}

function oceanCells(buffer, columns, rows, aspect, time, paint, field, bleed = false) {
  const { splash, barrel } = field ?? rasterOcean(buffer, columns, rows, aspect, time, bleed);
  const { ripples } = buffer;
  for (let row = 0; row < rows; row += 1) {
    const y = (row + .5) / rows;
    const floor = smooth((.995 - y) / .19);
    const sky = smooth((y - .045) / .14);
    const barrelY = (row + .5 - barrel.y) / barrel.ry;
    for (let column = 0; column < columns; column += 1) {
      const offset = row * 2 * buffer.width + column * 2;
      const below = offset + buffer.width;
      const tone = (buffer.tone[offset] + buffer.tone[offset + 1] + buffer.tone[below] + buffer.tone[below + 1]) / 4;
      const particle = row * columns + column;
      let spray = splash[particle];
      if (spray > .12) {
        const front = Math.max(buffer.depth[offset], buffer.depth[offset + 1], buffer.depth[below], buffer.depth[below + 1]);
        spray *= 1 - .68 * smooth((front - buffer.splashDepth[particle] - .12) / .91);
      }
      const foam = (buffer.foam[offset] + buffer.foam[offset + 1] + buffer.foam[below] + buffer.foam[below + 1]) / 4;
      if (tone < .085 && spray < .18 && foam < .22) continue;
      const crest = (buffer.crest[offset] + buffer.crest[offset + 1] + buffer.crest[below] + buffer.crest[below + 1]) / 4;
      const x = (column + .5) / columns;
      const frameFade = bleed ? 1 : smooth(x / .19) * smooth((1 - x) / .24) * floor;
      const edgeFade = frameFade * (.55 + .45 * Math.max(sky, crest * .43));
      const current = .5 + .5 * Math.sin(6.8 * x + 7.3 * y - time * .81 + ripples[particle * 2]);
      const ribbon = .5 + .5 * Math.sin(55 * y + 18 * x + time * .94 + ripples[particle * 2 + 1]);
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
          const v = barrelY + u * .29;
          hollow = smooth((1.03 - u * u - v * v) / .66);
        }
      }
      if (crest > .40 && foam < .33 && glint > .70) glyph = column < barrel.x ? "/" : "\\";
      if (foam > .25 || spray > .33 || (spray > .18 && tone < .17)) {
        glyph = foamRamp[Math.floor(clamp(foam * .75 + spray * .74 + glint * .17) * (foamRamp.length - 1))];
        if (spray > .50 && spray > foam && glint > .53) glyph = spray > .71 ? "*" : "+";
        color = breaking > .56 || (breaking > .45 && crest > .27) ? 4 : 2;
        opacity = clamp((.17 + breaking * .81 + crest * .15) * edgeFade);
      }
      if (hollow > .13 && crest < .68 && foam < .48 && spray < .33) {
        color = 3;
        glyph = ramp[Math.floor(1 + glint * 2 + shade * 1.4)];
        opacity *= 1 - .93 * hollow;
      }
      if (opacity > .035) {
        const wash = Math.max(breaking, crest * shade * .66) * edgeFade;
        paint(glyph, color, opacity, column, row, wash);
      }
    }
  }
}

export function stillOcean(columns, rows, aspect, paint, bleed = false) {
  oceanCells(makeBuffer(columns, rows), columns, rows, aspect, 0, paint, undefined, bleed);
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
  const sheen = wordmark?.querySelector(".storm-letter-sheen");
  const sheenGradient = wordmark?.querySelector("#storm-letter-surge");
  if (!canvas || !poster || !foamCuts || !sheen || !sheenGradient
    || !("IntersectionObserver" in window) || !("ResizeObserver" in window)) return;
  const context = canvas.getContext("2d");
  const sprites = document.createElement("canvas").getContext("2d");
  if (!context || !sprites) return;

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const forcedColors = matchMedia("(forced-colors: active)");
  const root = document.documentElement;
  const events = new AbortController();
  const listener = { signal: events.signal };
  let reduced = motion.matches;
  let visible = false;
  let dirty = true;
  let time = 0;
  let previous = null;
  let scrollingUntil = 0;
  let frame = 0;
  let columns, rows, aspect, viewWidth, viewHeight, buffer, atlas;
  let lettering;
  let bleed = false;
  let field, sampledTime, tintContext, tintAtlas, lens, touchPointer;
  let sheenCenter = 0;
  let sheenStrength = 0;

  function lightContours(weight, weightedX) {
    if (reduced) {
      sheenStrength = 0;
    } else {
      if (weight > 0) {
        const target = weightedX / weight;
        sheenCenter += (target - sheenCenter) * (sheenStrength > .01 ? .38 : 1);
      }
      sheenStrength += (clamp(weight * 1.48, 0, .94) - sheenStrength) * .42;
    }
    const opacity = sheenStrength < .012 ? "0" : sheenStrength.toFixed(2);
    if (sheen.getAttribute("opacity") !== opacity) sheen.setAttribute("opacity", opacity);
    if (opacity === "0") return;
    // The same foam cells that cut the ink locate the light running along the outline.
    const spread = Math.round(lettering.width * (.20 + .17 * sheenStrength));
    const origin = Math.round(sheenCenter - spread / 2);
    const gradient = `translate(${origin} 0) scale(${spread} 1)`;
    if (sheenGradient.getAttribute("gradientTransform") !== gradient) sheenGradient.setAttribute("gradientTransform", gradient);
  }

  function paint() {
    try {
      const { width, height } = canvas;
      const stepX = width / columns;
      const stepY = height / rows;
      const sceneTime = reduced ? 0 : time;
      if (!atlas) {
        const theme = root.dataset.theme === "dark" ? "dark" : "light";
        atlas = cacheGlyphs(sprites, colors[theme], stepY);
      }
      const activeLens = lens?.level > .01 ? lens : null;
      if (activeLens && !tintAtlas) {
        tintContext ??= document.createElement("canvas").getContext("2d");
        if (tintContext) tintAtlas = cacheGlyphs(tintContext, currentPalette().slice(2), stepY);
      }
      if (!field || sampledTime !== sceneTime) {
        field = rasterOcean(buffer, columns, rows, aspect, sceneTime, bleed);
        sampledTime = sceneTime;
      }
      // The passing crest carries the same cold-to-violet light as the wordmark.
      const { phase } = field;
      const surge = !reduced && !forcedColors.matches && !activeLens
        && !root.matches("[data-stellar-wave], [data-theme-shift], [data-theme-transition]")
        ? smooth((phase - .30) / .14) * (1 - smooth((phase - .64) / .17)) : 0;
      const surgeCenter = columns * (.18 + .64 * smooth((phase - .31) / .45));
      const surgeWidth = columns * .18;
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
      let washWeight = 0;
      let washPosition = 0;
      oceanCells(buffer, columns, rows, aspect, sceneTime, (glyph, color, opacity, column, row, wash) => {
        let shine = 0;
        if (surge && (color === 2 || color === 4) && wash > .34) {
          const offset = (column + .5 - surgeCenter - (row - rows * .55) * .36) / surgeWidth;
          shine = surge * smooth(1 - Math.abs(offset)) * smooth((wash - .32) / .39);
          const grain = ((column * 13 + row * 7) % 19) / 19;
          if (shine > .08 + .25 * grain) {
            color = offset > .15 ? 5 : offset < -.16 ? 7 : 6;
            opacity = clamp(opacity * (1 + .22 * shine));
          }
        }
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
            const spread = .21 + wash * .65;
            const halfX = stepX * lettering.scaleX * spread;
            const halfY = stepY * lettering.scaleY * spread;
            // Cut the ink where the same projected foam glyph passes in front.
            const left = Math.round(cutX - halfX);
            const right = Math.round(cutX + halfX);
            cuts += `M${left} ${Math.round(cutY - halfY * .65)} ${right} ${Math.round(cutY - halfY)}V${Math.round(cutY + halfY * .65)}L${left} ${Math.round(cutY + halfY)}Z`;
            const weight = (wash - .24) ** 2 * (1 + 2.1 * shine);
            washWeight += weight;
            washPosition += cutX * weight;
          }
        }
      }, field, bleed);
      if (foamCuts.getAttribute("d") !== cuts) foamCuts.setAttribute("d", cuts);
      lightContours(washWeight, washPosition);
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
    const interval = lens ? 31 : now < scrollingUntil ? 62 : 47;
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
    const nextBleed = getComputedStyle(footer).getPropertyValue("--storm-bleed").trim() === "1";
    if (buffer && width === canvas.width && height === canvas.height
      && rect.width === viewWidth && rect.height === viewHeight && bleed === nextBleed) return;
    clearLens();
    const ink = wordmark.getBoundingClientRect();
    const { width: inkWidth, height: inkHeight } = wordmark.viewBox.baseVal;
    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    lettering = {
      left: (ink.left - rect.left) * scaleX,
      right: (ink.right - rect.left) * scaleX,
      top: (ink.top - rect.top) * scaleY,
      bottom: (ink.bottom - rect.top) * scaleY,
      width: inkWidth,
      scaleX: inkWidth / (ink.width * scaleX),
      scaleY: inkHeight / (ink.height * scaleY),
    };
    canvas.width = width;
    canvas.height = height;
    viewWidth = rect.width;
    viewHeight = rect.height;
    bleed = nextBleed;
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

  function resetLens() {
    clearLens();
    schedule();
  }

  function releaseLens() {
    if (!lens || lens.release) return;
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
    sheen.setAttribute("opacity", "0");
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
  document.addEventListener("portfolio-stellar-will-start", resetLens, listener);
  window.addEventListener("scroll", () => {
    if (visible) scrollingUntil = performance.now() + 120;
    if (!lens?.touch) releaseLens();
  }, { ...listener, passive: true });
  window.addEventListener("blur", resetLens, listener);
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
      resetLens();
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
