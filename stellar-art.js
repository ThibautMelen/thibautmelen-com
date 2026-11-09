const fieldMarks = ".:;~+*x/";
const fieldClamp = value => Math.max(0, Math.min(1, value));
const fieldFade = value => value * value * (3 - 2 * value);

export function prepareStellarField({ width, height, sink, spectrum, seeds, palette, dark, anchors }) {
  const reach = Math.hypot(Math.max(sink.x, width - sink.x), Math.max(sink.y, height - sink.y) / .74);
  const count = width < 600 ? 6 : 9;
  const ribbons = [];
  for (let index = 0; index < count; index++) {
    const { a, b, c, d } = seeds[index * 11];
    const angle = (index + .6 * a) / count * Math.PI * 2;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const edge = Math.min((cosine >= 0 ? width - sink.x : -sink.x) / cosine,
      (sine >= 0 ? height - sink.y : -sink.y) / sine);
    ribbons.push({
      angle, radius: Math.min(reach, Math.max(24, edge) * (1.05 + d * .15)),
      delay: b * .115, lifetime: .66 + c * .12, tailOffset: a * .09,
      twist: 2.20 + d * 1.16, hue: palette[2 + Math.floor(c * 13)],
    });
  }

  // The visible anchors stay fixed for an activation. Scrolling or resizing stops the effect.
  const stride = width < 600 ? 2 : 1;
  const fragments = [];
  for (let index = 0; index * stride < seeds.length; index++) {
    const { a, b, c, d } = seeds[index * stride];
    const anchor = index % 5 && anchors.length
      ? anchors[(index - 1 - Math.floor(index / 5)) % anchors.length]
      : undefined;
    const x = anchor ? anchor.x + (a - .5) * Math.min(anchor.width, 520) * .91 : a * width;
    const y = anchor ? anchor.y + (b - .5) * Math.min(anchor.height, 210) * .82 : b * height;
    const dx = x - sink.x;
    const dy = y - sink.y;
    const radius = Math.hypot(dx, dy);
    if (radius < 30) continue;
    const mark = anchor?.marks?.[Math.floor(b * anchor.marks.length)];
    fragments.push({
      angle: Math.atan2(dy, dx), radius, delay: c * .19, lifetime: .46 + d * .24,
      twist: 1.85 + c * 1.22, hueOffset: d * 10, opacity: .37 + c * .49,
      glyph: mark?.trim() && b > .32 ? mark : fieldMarks[index % fieldMarks.length],
      trail: index % 3 === 0 ? .014 + b * .021 : 0, trailOpacity: .14 + c * .24,
    });
  }

  return { width, height, sink, spectrum, palette, dark, ribbons, fragments, point: { x: 0, y: 0 } };
}

// Every streamline tightens as it turns, so its motion reads inward even near the center.
function fieldSpiral(sink, angle, radius, pull, twist, point) {
  const spin = angle + twist * pull ** 1.72;
  const distance = radius * (1 - pull) ** 1.23;
  point.x = sink.x + Math.cos(spin) * distance;
  point.y = sink.y + Math.sin(spin) * distance;
}

function fieldRibbons(context, field, progress, point) {
  const { sink, spectrum, dark, ribbons } = field;
  context.lineCap = "round";
  for (const { angle, radius, delay, lifetime, tailOffset, twist, hue } of ribbons) {
    const age = (progress - .075 - delay) / lifetime;
    if (age <= 0 || age >= 1) continue;
    const head = age ** 1.19;
    const tail = Math.max(0, head - .28 - tailOffset);
    const opacity = fieldFade(fieldClamp(age / .16)) * (1 - fieldFade(fieldClamp((age - .64) / .36)));
    context.beginPath();
    fieldSpiral(sink, angle, radius, tail, twist, point);
    context.moveTo(point.x, point.y);
    for (let step = 1; step <= 16; step++) {
      fieldSpiral(sink, angle, radius, tail + (head - tail) * step / 16, twist, point);
      context.lineTo(point.x, point.y);
    }
    context.strokeStyle = hue;
    context.globalAlpha = opacity * (dark ? .16 : .12);
    context.lineWidth = 9 - age * 5;
    context.stroke();
    context.strokeStyle = spectrum;
    context.globalAlpha = opacity * (dark ? .52 : .43);
    context.lineWidth = 2.1 - age * .9;
    context.stroke();
    context.strokeStyle = hue;
    context.globalAlpha = opacity * .38;
    context.lineWidth = .75;
    context.stroke();
  }
}

function fieldFragments(context, field, progress, point) {
  const { sink, palette, dark, fragments } = field;
  context.lineWidth = 1;
  for (const fragment of fragments) {
    const { angle, radius, delay, lifetime, twist, hueOffset, glyph, trail, trailOpacity } = fragment;
    const age = (progress - .025 - delay) / lifetime;
    if (age <= 0 || age >= 1) continue;
    const pull = age ** 1.25;
    const opacity = fieldFade(fieldClamp(age / .135)) * (1 - fieldFade(fieldClamp((age - .61) / .39)));
    const hue = palette[2 + Math.floor((hueOffset + pull * 6) % 13)];
    fieldSpiral(sink, angle, radius, pull, twist, point);
    const { x, y } = point;
    if (trail) {
      context.beginPath();
      context.moveTo(x, y);
      for (let step = 1; step <= 4; step++) {
        fieldSpiral(sink, angle, radius, Math.max(0, pull - step * trail), twist, point);
        context.lineTo(point.x, point.y);
      }
      context.globalAlpha = opacity * trailOpacity;
      context.strokeStyle = hue;
      context.stroke();
    }
    context.globalAlpha = opacity * fragment.opacity * (dark ? 1 : .86);
    context.fillStyle = hue;
    context.fillText(glyph, x, y);
  }
}

export function paintStellarField(context, field, progress) {
  const { width, height, spectrum, dark, point } = field;
  const wash = fieldFade(fieldClamp(progress / .19)) * (1 - fieldFade(fieldClamp((progress - .39) / .58)));
  context.save();
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = `600 ${width < 600 ? 10 : 12}px ui-monospace, Menlo, monospace`;
  context.fillStyle = spectrum;
  context.globalAlpha = wash * (dark ? .10 : .081);
  context.fillRect(0, 0, width, height);
  fieldRibbons(context, field, progress, point);
  fieldFragments(context, field, progress, point);
  context.restore();
}

const novaTau = 2 * Math.PI;
const novaClamp = (value) => Math.max(0, Math.min(1, value));
const novaEase = (value) => value * value * (3 - 2 * value);
const novaOut = (value) => 1 - (1 - value) ** 2;
const novaSigns = ".:+*x";
const novaRim = ".-~+:";
const novaFragments = ".;:/\\+*x#";
const novaIgnition = .216;
const novaPlumes = [
  { angle: -2.48, reach: 1.38, hue: 3, curl: .49 },
  { angle: -1.29, reach: 1.90, hue: 13, curl: -.45 },
  { angle: -.36, reach: 1.84, hue: 10, curl: .38 },
  { angle: .72, reach: 1.36, hue: 8, curl: -.33 },
  { angle: 1.78, reach: 1.66, hue: 4, curl: .51 },
  { angle: 2.72, reach: 1.47, hue: 12, curl: -.46 },
];

function novaFocus(context, scene, progress, size) {
  const {radius, palette, seeds, glyphs} = scene;
  const pull = novaEase(novaClamp(progress / .228));
  const spin = 1.35 * pull ** 2;
  const cosine = Math.cos(spin);
  const sine = Math.sin(spin);
  const spread = 1 - .91 * pull;
  const release = novaEase(novaClamp(progress / .065)) * (1 - novaEase(novaClamp((progress - .21) / .084)));
  const total = glyphs.length || seeds.length;
  const count = Math.min(total, 218);

  context.font = `600 ${size}px ui-monospace, monospace`;
  for (let index = 0; index < count; index++) {
    const source = Math.floor(index * total / count);
    const seed = seeds[index % seeds.length];
    const glyph = glyphs[source];
    const arm = Math.floor(seed.a * 7);
    const sweep = seed.b * .9;
    const theta = arm * novaTau / 7 + sweep * 1.62 + seed.c * .3;
    const x = glyph?.x ?? Math.cos(theta) * sweep;
    const y = glyph?.y ?? Math.sin(theta) * sweep * .76;
    const flicker = .79 + .21 * Math.sin(seed.d * 29 + progress * 160);
    const hue = 2 + Math.floor((seed.c * .49 + pull * .48) * 12);
    context.globalAlpha = release * flicker * Math.min(.92, (glyph?.opacity ?? .6) * (.95 + pull * 1.2));
    context.fillStyle = palette[hue];
    context.fillText(glyph?.glyph || novaSigns[arm % novaSigns.length],
      (x * cosine - y * sine) * radius * spread,
      (x * sine + y * cosine) * radius * spread);
  }

  // A few detached sparks visibly fall inwards before the core releases.
  const feed = Math.sin(Math.PI * novaClamp(progress / .24));
  for (let index = 0; index < Math.min(42, seeds.length); index++) {
    const seed = seeds[index];
    const theta = seed.a * novaTau + spin * (1.1 + seed.c * .4);
    const distance = radius * (.49 + seed.b * .81) * (1 - .89 * pull);
    context.globalAlpha = feed * (.27 + seed.d * .52);
    context.fillStyle = palette[3 + Math.floor(seed.c * 10)];
    context.fillText(index % 3 ? "." : "+", Math.cos(theta) * distance, Math.sin(theta) * distance * .84);
    if (seed.d > .53) {
      context.globalAlpha *= .5;
      context.fillText(":", Math.cos(theta - .15) * distance * 1.09, Math.sin(theta - .15) * distance * .92);
    }
  }
}

function novaCore(context, scene, progress, size) {
  const {radius, palette, dark, seeds} = scene;
  const impulse = novaEase(novaClamp((progress - .166) / .069)) * (1 - novaEase(novaClamp((progress - .242) / .25)));
  if (impulse <= 0) return;

  const spread = radius * (.13 + .42 * novaOut(novaClamp((progress - novaIgnition) / .22)));
  const glow = context.createRadialGradient(0, 0, 0, 0, 0, spread);
  glow.addColorStop(0, dark ? "#fff9ed" : "#fff1cc");
  glow.addColorStop(.22, dark ? "#ffd891e0" : "#f29848bc");
  glow.addColorStop(.46, dark ? "#ff938a72" : "#d94d897a");
  glow.addColorStop(.68, dark ? "#9e66ff43" : "#8a5de540");
  glow.addColorStop(1, "#c07eff00");
  context.globalAlpha = impulse * (dark ? .91 : .86);
  context.fillStyle = glow;
  context.fillRect(-spread, -spread, spread * 2, spread * 2);

  context.font = `700 ${size * 1.22}px ui-monospace, monospace`;
  for (let index = 0; index < Math.min(42, seeds.length); index++) {
    const seed = seeds[index];
    const theta = seed.a * novaTau + index * .24;
    const distance = Math.sqrt(seed.b) * spread;
    context.globalAlpha = impulse * (.34 + .64 * seed.c);
    context.fillStyle = palette[4 + Math.floor(seed.d * 11)];
    context.fillText(novaFragments[index % novaFragments.length],
      Math.cos(theta) * distance, Math.sin(theta) * distance * .82);
  }

  const flash = impulse * (1 - novaEase(novaClamp((progress - .24) / .12)));
  const beam = radius * (.16 + .68 * novaOut(novaClamp((progress - .183) / .11)));
  context.save();
  context.rotate(-.36);
  const flare = context.createLinearGradient(-beam, 0, beam, 0);
  flare.addColorStop(0, "#ff8fb500");
  flare.addColorStop(.36, dark ? "#ff9abca0" : "#ce4a7080");
  flare.addColorStop(.5, dark ? "#fffdf4" : "#ba522d");
  flare.addColorStop(.72, dark ? "#ffe0a39c" : "#db8f2980");
  flare.addColorStop(1, "#ffd08500");
  context.globalAlpha = flash * .93;
  context.fillStyle = flare;
  context.beginPath();
  context.moveTo(-beam, 0);
  context.quadraticCurveTo(0, -size * .6, beam, 0);
  context.quadraticCurveTo(0, size * .6, -beam, 0);
  context.fill();
  context.restore();

  context.font = `700 ${size * 2.14}px ui-monospace, monospace`;
  context.globalAlpha = impulse;
  context.fillStyle = dark ? "#fff4d9" : "#a94515";
  context.fillText("*", 0, 0);
}

function novaMist(context, scene, progress) {
  const age = (progress - novaIgnition) / .7;
  if (age <= 0 || age >= 1) return;
  const {radius, palette, dark} = scene;
  const bloom = novaOut(age);
  const fade = novaEase(novaClamp(age / .16)) * (1 - age) ** 1.7;
  for (const plume of novaPlumes) {
    const angle = plume.angle + plume.curl * bloom;
    const travel = radius * plume.reach * (.08 + bloom * .53);
    const width = radius * (.25 + bloom * .45);
    context.save();
    context.translate(Math.cos(angle) * travel, Math.sin(angle) * travel * .81);
    context.rotate(angle);
    context.scale(1, .40 + age * .22);
    const mist = context.createRadialGradient(-width * .21, 0, 0, 0, 0, width);
    const color = palette[plume.hue];
    mist.addColorStop(0, color);
    mist.addColorStop(.46, `${color}72`);
    mist.addColorStop(1, `${color}00`);
    context.globalAlpha = fade * (dark ? .33 : .25);
    context.fillStyle = mist;
    context.fillRect(-width, -width, width * 2, width * 2);
    context.restore();
  }
}

function novaOrbit(context, {radius, palette, dark}, progress) {
  const age = (progress - novaIgnition) / .48;
  if (age <= 0 || age >= 1) return;

  const span = radius * (.66 + .77 * novaOut(age));
  const rise = span * (.63 + age * .09);
  const light = novaEase(novaClamp(age / .16)) * (1 - novaEase(age));
  context.save();
  context.rotate(-.29 + age * .14);
  const spectrum = context.createLinearGradient(-span, -rise * .52, span, rise * .55);
  spectrum.addColorStop(0, palette[3]);
  spectrum.addColorStop(.25, palette[5]);
  spectrum.addColorStop(.49, palette[8]);
  spectrum.addColorStop(.73, palette[11]);
  spectrum.addColorStop(1, palette[13]);
  context.strokeStyle = spectrum;
  context.lineCap = "round";
  context.beginPath();
  context.ellipse(0, 0, span, rise, 0, 0, novaTau);
  context.globalAlpha = light * (dark ? .19 : .13);
  context.lineWidth = 7;
  context.stroke();
  context.globalAlpha = light * (dark ? .85 : .73);
  context.lineWidth = 1.25;
  context.stroke();
  context.beginPath();
  context.ellipse(0, 0, span * 1.055, rise * 1.075, 0, .42, 2.76);
  context.moveTo(Math.cos(3.65) * span * 1.055, Math.sin(3.65) * rise * 1.075);
  context.ellipse(0, 0, span * 1.055, rise * 1.075, 0, 3.65, 5.96);
  context.globalAlpha = light * .34;
  context.lineWidth = .7;
  context.stroke();
  context.restore();
}

function novaShock(context, scene, progress, size, second) {
  const start = second ? .335 : novaIgnition;
  const age = (progress - start) / (second ? .61 : .64);
  if (age <= 0 || age >= 1) return;

  const {radius, palette, dark, seeds} = scene;
  const fade = novaEase(novaClamp(age / .11)) * (1 - age) ** .92;
  const distance = radius * (.12 + novaOut(age) * (second ? 1.54 : 1.72));
  const count = second ? 85 : 105;
  const slope = second ? -.19 : .26;
  const tiltX = Math.cos(slope);
  const tiltY = Math.sin(slope);
  context.font = `${second ? 500 : 700} ${size * (second ? .92 : 1.08)}px ui-monospace, monospace`;

  for (let index = 0; index < count; index++) {
    const seed = seeds[(index + (second ? 61 : 0)) % seeds.length];
    const theta = (index + .58 * seed.a) / count * novaTau;
    const filament = .47 + .53 * Math.cos(theta * 3 + (second ? 3.1 : 0)) ** 2;
    if (seed.d > filament) continue;
    const uneven = 1 + .085 * Math.sin(theta * 5 + age * 7) + .11 * (seed.b - .5);
    const x = Math.cos(theta) * distance * uneven;
    const y = Math.sin(theta) * distance * uneven * (second ? .81 : .72);
    const hue = 2 + Math.floor((theta / novaTau * .86 + .13 * seed.c) * 13);
    context.globalAlpha = novaClamp(fade * (.39 + .60 * seed.c) * (dark ? 1.06 : 1.27));
    context.fillStyle = palette[hue];
    context.fillText(novaRim[(index + Math.floor(seed.a * 4)) % novaRim.length],
      x * tiltX - y * tiltY, x * tiltY + y * tiltX);
  }
}

function novaEjecta(context, scene, progress, size) {
  const {radius, palette, dark, seeds} = scene;
  for (let layer = 0; layer < 2; layer++) {
    context.font = `${layer ? 700 : 500} ${size * (layer ? 1.14 : .82)}px ui-monospace, monospace`;
    for (let index = layer; index < seeds.length; index += 2) {
      const seed = seeds[index];
      const age = (progress - novaIgnition - seed.c * (layer ? .074 : .19)) / (.55 + seed.d * .23);
      if (age <= 0 || age >= 1) continue;
      const plume = novaPlumes[index % novaPlumes.length];
      const bloom = novaOut(age);
      const arc = plume.curl * bloom;
      const spread = (seed.a - .5) * (layer ? .34 : .79) * (.65 + .35 * bloom);
      const theta = plume.angle + arc + spread;
      const distance = radius * (.06 + plume.reach * (.28 + .72 * seed.b) * bloom);
      const x = Math.cos(theta) * distance;
      const y = Math.sin(theta) * distance * (.77 + seed.c * .17);
      const hue = plume.hue + Number(seed.d > .67);
      const fade = novaEase(novaClamp(age / .09)) * (1 - age) ** (layer ? .86 : 1.58);
      const opacity = novaClamp(fade * (.51 + .49 * seed.d) * (dark ? 1.13 : 1.38));
      context.globalAlpha = opacity;
      context.fillStyle = palette[hue];
      context.fillText(novaFragments[Math.floor(seed.c * novaFragments.length)], x, y);
      if (layer && seed.b > .52 && age < .78) {
        context.globalAlpha = opacity * .51;
        context.fillText(":", Math.cos(theta - arc * .15) * distance * .83, y * .82);
        context.globalAlpha = opacity * .25;
        context.fillText(".", Math.cos(theta - arc * .27) * distance * .68, y * .66);
      }
    }
  }
}

/** Paint one transparent frame. Glyph x/y are offsets in units of the art half-width. */
export function paintNova(context, scene, progress) {
  if (progress < 0 || progress >= 1 || !scene.seeds.length) return;
  const size = Math.max(8, Math.min(13, scene.radius * .097));
  context.save();
  context.textAlign = "center";
  context.textBaseline = "middle";
  novaMist(context, scene, progress);
  if (progress < .302) novaFocus(context, scene, progress, size);
  if (progress > novaIgnition) {
    novaOrbit(context, scene, progress);
    novaEjecta(context, scene, progress, size);
    novaShock(context, scene, progress, size, false);
    novaShock(context, scene, progress, size, true);
  }
  novaCore(context, scene, progress, size);
  context.restore();
}

const holeTurn = Math.PI * 2;
const holeTilt = -.28;
const holeCosine = Math.cos(holeTilt);
const holeSine = Math.sin(holeTilt);
const holeMarks = "...::;~~-=+*x%/";
const holeCool = [1, 2, 3, 4, 13, 14];
const holeWarm = [8, 9, 10, 11, 12];
const holeRibbons = [
  [1.18, 1.28, .14, 2.72, 1.5, .42],
  [1.10, 1.14, .40, 3.08, 3.5, .53],
  [1.025, 1.02, .08, 2.98, 8.5, .75],
  [.99, .93, .18, 2.86, 2.4, .95],
  [.91, .84, .30, 2.45, 1.25, .60],
];

function holeEase(progress, start, end) {
  const t = Math.max(0, Math.min(1, (progress - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

function holeGlow(context, xRadius, yRadius, dark) {
  context.save();
  context.scale(xRadius, yRadius);
  const gradient = context.createRadialGradient(-.24, -.02, .04, 0, 0, 1);
  gradient.addColorStop(0, dark ? "#77a1f67a" : "#716cdb51");
  gradient.addColorStop(.40, dark ? "#6b58ef67" : "#7355d23a");
  gradient.addColorStop(.68, dark ? "#477cea3a" : "#4879d121");
  gradient.addColorStop(.87, dark ? "#8549c01a" : "#677fc911");
  gradient.addColorStop(1, "#5279df00");
  context.fillStyle = gradient;
  context.fillRect(-1, -1, 2, 2);
  context.restore();
}

function holeArc(context, xRadius, yRadius, y, start, end, color, width, opacity) {
  context.globalAlpha = opacity;
  context.strokeStyle = color;
  context.lineWidth = width;
  context.beginPath();
  context.ellipse(0, y, xRadius, yRadius, 0, start, end);
  context.stroke();
}

// Slightly warped, torn lanes make the plasma feel turbulent rather than solid.
function holeRibbon(context, xRadius, yRadius, drop, start, end, phase, color, width, opacity) {
  context.globalAlpha = opacity;
  context.strokeStyle = color;
  context.lineWidth = width;
  context.beginPath();
  const steps = Math.max(3, Math.ceil((end - start) * 10));
  for (let step = 0; step <= steps; step++) {
    const angle = start + (end - start) * step / steps;
    const ripple = .026 * Math.sin(angle * 9 - phase) + .013 * Math.sin(angle * 17 + phase * .63);
    const x = Math.cos(angle) * xRadius * (1 + ripple);
    const y = Math.sin(angle) * yRadius * (1 + ripple * 2) + drop;
    if (step) context.lineTo(x, y);
    else context.moveTo(x, y);
  }
  context.stroke();
}

function holeSpectrum(context, width, dark) {
  // The approaching side burns blue-white, with copper and magenta across the far side.
  const spectrum = context.createLinearGradient(-width, 0, width, 0);
  spectrum.addColorStop(0, dark ? "#466aff08" : "#384fcc05");
  spectrum.addColorStop(.13, dark ? "#638dff" : "#3c50ce");
  spectrum.addColorStop(.23, dark ? "#6ef0ff" : "#0098bd");
  spectrum.addColorStop(.31, dark ? "#f1fbff" : "#638af1");
  spectrum.addColorStop(.45, dark ? "#b69aff" : "#7e50d0");
  spectrum.addColorStop(.62, dark ? "#ffb777" : "#c15e1f");
  spectrum.addColorStop(.80, dark ? "#ff86ba" : "#c34883");
  spectrum.addColorStop(.93, dark ? "#bc82f0" : "#a05ab5");
  spectrum.addColorStop(1, dark ? "#9e74e800" : "#a05ab500");
  return spectrum;
}

function holeFlare(context, x, y, radius, opacity, cool, dark) {
  context.save();
  context.translate(x, y);
  context.scale(1.5, .53);
  const glow = context.createRadialGradient(0, 0, 0, 0, 0, radius);
  glow.addColorStop(0, dark ? "#f4fbff" : "#f8f7ff");
  glow.addColorStop(.19, cool ? "#9df5ff" : "#ffe2ad");
  glow.addColorStop(.48, cool ? "#638ff694" : "#fa90ad77");
  glow.addColorStop(1, cool ? "#4865fa00" : "#d572cf00");
  context.globalAlpha = opacity;
  context.fillStyle = glow;
  context.fillRect(-radius, -radius, radius * 2, radius * 2);
  context.restore();
}

function holeStream(context, scene, progress, opacity, front, diskX, diskY, diskDrop, fontSize) {
  const { palette, seeds, linkWidth, linkHeight, radius } = scene;
  context.font = `${front ? 700 : 500} ${fontSize * (front ? 1 : .84)}px ui-monospace, Menlo, monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";

  for (const { a, b, c, d } of seeds) {
    const age = (progress - b * .29) / (.63 + c * .20);
    if (age <= 0 || age >= 1) continue;
    const pull = age ** 1.72;
    const stream = d < .30;
    const origin = stream ? (a < .5 ? 0 : Math.PI) + (b - .5) * .84 : a * holeTurn;
    const angle = origin + 3.6 * age + pull * (2.7 + c * .80);
    const direction = Math.sin(angle);
    if ((direction >= 0) !== front) continue;
    const orbit = (1.05 + (stream ? .48 : .23) * c) * (1 - pull) + (.42 + .18 * d) * pull;
    const scatter = (d - .5) * radius * .42 * (1 - pull);
    const x = Math.cos(angle) * diskX * orbit;
    const y = direction * diskY * orbit + scatter + diskDrop;
    // Foreground fragments can cross the shadow, with the label's text band kept clear.
    if (front && Math.abs(x * holeCosine - y * holeSine) < linkWidth * .55
      && Math.abs(x * holeSine + y * holeCosine) < linkHeight * .60 + 7) continue;

    const flare = holeEase(age, 0, .14) * (1 - holeEase(age, .64, 1));
    const blueshift = Math.cos(angle) < 0;
    const colors = blueshift ? holeCool : holeWarm;
    const flicker = .76 + .24 * Math.sin(progress * 26 + b * 18);
    context.globalAlpha = opacity * flare * (front ? 1 : .69) * (blueshift ? 1 : .79) * flicker;
    context.fillStyle = palette[colors[Math.floor(d * colors.length)]];
    context.fillText(holeMarks[Math.floor(c * holeMarks.length)], x, y);
    if (front && (stream || d > .72)) {
      const tail = angle - .085 - .13 * c;
      const tailX = Math.cos(tail) * diskX * orbit;
      const tailY = Math.sin(tail) * diskY * orbit + scatter + diskDrop;
      if (Math.abs(tailX * holeCosine - tailY * holeSine) < linkWidth * .55
        && Math.abs(tailX * holeSine + tailY * holeCosine) < linkHeight * .60 + 7) continue;
      context.globalAlpha *= .42;
      context.fillText(c > .45 ? "-" : ".", tailX, tailY);
    }
  }
}

export function paintBlackHole(context, scene, progress) {
  const { radius, dark, linkWidth, linkHeight } = scene;
  const visible = holeEase(progress, .018, .24) * (1 - holeEase(progress, .75, 1));
  const shadow = holeEase(progress, .068, .185) * (1 - holeEase(progress, .80, .93));
  if (visible <= 0) return false;

  const ignition = holeEase(progress, .17, .23) * (1 - holeEase(progress, .25, .49));
  const build = .76 + .24 * holeEase(progress, .03, .33) - .11 * holeEase(progress, .80, 1);
  const textRadius = Math.hypot(linkWidth * .5 + 3, linkHeight * .5 + 3);
  const horizon = Math.max(radius * .60, textRadius * 1.09) * (.83 + .17 * holeEase(progress, .035, .18));
  const diskX = Math.max(radius * 1.24, horizon * 1.64) * (build + ignition * .04);
  const diskY = radius * (.34 + ignition * .04) * build;
  const diskDrop = horizon * .20;
  const fontSize = Math.max(8, Math.min(11, radius * .079));
  const pulse = Math.sin(progress * 24) * .05;
  const phase = progress * 27;
  const far = Math.PI;
  const glowWhite = dark ? "#edf8ff" : "#5980e0";

  context.save();
  context.lineCap = "round";
  context.rotate(holeTilt);
  context.globalAlpha = visible * (dark ? .94 : .79);
  holeGlow(context, diskX * 1.30, horizon * 1.64, dark);
  const spectrum = holeSpectrum(context, diskX * 1.22, dark);

  // Draw the far lanes and infalling dust before the event horizon occludes them.
  holeArc(context, diskX * 1.10, diskY * 1.14, diskDrop, far + .09, holeTurn - .06, spectrum, 17, visible * .12);
  holeRibbon(context, diskX * 1.05, diskY * 1.07, diskDrop, far + .09, holeTurn - .07,
    phase, spectrum, 3.4, visible * .54);
  holeRibbon(context, diskX * .94, diskY * .90, diskDrop, far + .23, holeTurn - .15,
    phase + 2, spectrum, 1, visible * .42);
  holeStream(context, scene, progress, visible, false, diskX, diskY, diskDrop, fontSize);

  // Gravitational bending pulls the far disk up around the shadow as a set of unequal arcs.
  const lensY = -horizon * .03;
  holeArc(context, horizon * 1.075, horizon * 1.17, lensY, far + .02, holeTurn - .02, spectrum, 17, shadow * .16);
  holeRibbon(context, horizon * 1.07, horizon * 1.13, lensY, far + .015, holeTurn - .08,
    phase * .31, spectrum, 5.6, shadow * (.67 + ignition * .17));
  holeArc(context, horizon * 1.034, horizon * 1.093, lensY, far + .10, holeTurn - .13, spectrum, 2.6, shadow * .94);
  holeArc(context, horizon * 1.105, horizon * 1.20, lensY, far + .12, far + 1.31 + pulse, glowWhite, 1.4, shadow * .72);
  holeArc(context, horizon * 1.145, horizon * 1.265, lensY, far + .35, far + 1.16 + pulse, spectrum, .9, shadow * .49);
  holeArc(context, horizon * 1.102, horizon * 1.175, lensY, far + 1.94, holeTurn - .22, spectrum, 1.3, shadow * .59);

  // Keep the central shadow deep and the native link on a quiet, opaque ground.
  context.globalAlpha = shadow;
  const interior = context.createRadialGradient(0, 0, horizon * .34, 0, 0, horizon);
  interior.addColorStop(0, "#010106");
  interior.addColorStop(.80, "#03040b");
  interior.addColorStop(.97, "#0a0d1c");
  interior.addColorStop(1, "#11152b");
  context.fillStyle = interior;
  context.beginPath();
  context.arc(0, 0, horizon, 0, holeTurn);
  context.fill();

  // A colder secondary photon ring is visible beneath the foreground plasma.
  holeArc(context, horizon * 1.019, horizon * 1.035, 0, .24, far - .18, spectrum, 4, shadow * .29);
  holeArc(context, horizon * 1.032, horizon * 1.052, 0, .48, far - .36, glowWhite, 1.2, shadow * .73);

  holeArc(context, diskX * 1.07, diskY * 1.12, diskDrop, .03, far - .035, spectrum, 20, visible * .17);
  for (const [x, y, start, end, width, opacity] of holeRibbons) {
    holeRibbon(context, diskX * x, diskY * y, diskDrop, start, end, phase + x * 9, spectrum,
      width, visible * opacity);
  }
  for (let index = 0; index < 8; index++) {
    const start = .27 + index * .34 + .07 * Math.sin(phase * .23 + index);
    const width = index > 4 ? 1.35 : .8;
    holeRibbon(context, diskX * 1.13, diskY * (1.25 + .09 * (index % 3)), diskDrop, start,
      start + .09 + .035 * (index % 4), phase + index, spectrum, width, visible * (.50 + .25 * (index % 2)));
  }
  holeArc(context, diskX * .96, diskY * .87, diskDrop, 1.99 - pulse, far - .21, glowWhite, 1.5, visible * .85);
  holeFlare(context, -diskX * .77, diskY * .62 + diskDrop, radius * .15,
    visible * (.58 + ignition * .24 + pulse), true, dark);
  holeFlare(context, diskX * .85, diskY * .48 + diskDrop, radius * .092,
    visible * (.37 + ignition * .20), false, dark);
  holeStream(context, scene, progress, visible, true, diskX, diskY, diskDrop, fontSize);
  context.restore();
  return shadow >= .53 && horizon >= textRadius;
}
