import { clearStellarLetters, paintStellarLetters, prepareStellarLetters } from "./stellar-letters.js";
import { paintStellarRelics, prepareStellarRelics } from "./stellar-relics.js";

const fieldMarks = ".:;~+*x/";
const fieldInk = "/\\|=~+x#%";
const fieldClamp = value => Math.max(0, Math.min(1, value));
const fieldFade = value => value * value * (3 - 2 * value);
const fieldTurn = Math.PI * 2;
const fieldCycle = (clock, period, offset) => (clock / period + offset) % 1;
const fieldPull = age => fieldClamp((age - .10) / .90) ** 1.27;

export function prepareStellarField({ width, height, sink, spectrum, seeds, palette, dark, anchors, letters }) {
  const artwork = anchors.filter(anchor => anchor.artwork);
  const other = anchors.filter(anchor => !anchor.artwork);
  const narrow = width < 600;
  const sources = [...artwork].sort((a, b) => b.width * b.height - a.width * a.height).slice(0, narrow ? 3 : 6);
  const ribbons = sources.map((anchor, index) => {
    const { a, b, c, d } = seeds[index * 11];
    const sample = anchor.points[Math.floor((.37 + .28 * a) * anchor.points.length)] ?? anchor;
    return {
      anchor, x: sample.x, y: sample.y,
      period: 1.85 + d * .66, offset: (index + b * .45) / sources.length, length: .13 + a * .10,
      twist: 4.5 + b * 1.15, hue: palette[[3, 13, 11, 4, 8, 14][index]],
    };
  });

  const fragments = [];
  const quota = Math.min(54, Math.ceil((narrow ? 82 : 155) / Math.max(1, artwork.length)));
  let sequence = 0;

  // Give each visible drawing its own packet of ink, sampled across the source.
  // An oval footprint still gives sparse or unreadable artwork a visible origin.
  function addFragment(anchor, bin = 0, bins = 1) {
    const index = sequence++;
    const { a, b, c, d } = seeds[index % seeds.length];
    const sample = anchor.points[Math.floor((bin + a) / bins * anchor.points.length)];
    const isArt = anchor.artwork;
    const bearing = b * fieldTurn;
    const spread = Math.sqrt(a);
    const x = sample?.x ?? anchor.x + Math.cos(bearing) * anchor.width * .46 * spread;
    const y = sample?.y ?? anchor.y + Math.sin(bearing) * anchor.height * .42 * spread;
    const marks = isArt ? fieldInk : fieldMarks;
    const kick = (isArt ? 6 : 5) + b * (isArt ? 20 : 12);
    const scatterAngle = d * fieldTurn;
    const mark = marks[index % marks.length];
    // Slightly stagger three packets per artwork so the silhouettes appear to shed ink in gusts.
    const offset = isArt ? (bin % 3 / 3 + .13 * c + .29 * (anchor.x / width + anchor.y / height)) % 1 : c;
    fragments.push({
      anchor, x, y, period: isArt ? 2.02 + b * .44 : 1.35 + b * .79, offset,
      twist: 4.45 + d * 1.25, hueOffset: d * 12, opacity: isArt ? .62 + c * .35 : .28 + c * .38,
      glyph: sample?.density > .48 ? "#" : mark, mark, split: .42 + b * .17,
      scatterX: Math.cos(scatterAngle) * kick, scatterY: Math.sin(scatterAngle) * kick,
      trail: index % 3 === 0 ? .015 + b * .017 : 0, trailOpacity: .16 + c * .24,
    });
  }

  for (const anchor of artwork) {
    for (let index = 0; index < quota; index++) {
      addFragment(anchor, index, quota);
    }
  }
  if (other.length) {
    for (let index = 0; index < (narrow ? 27 : 46); index++) {
      addFragment(other[index % other.length]);
    }
  }

  const relics = prepareStellarRelics({ width, height, sink, palette, dark, seeds });
  const lettering = prepareStellarLetters({ letters, width, sink, palette, dark });
  return {
    width, height, sink, spectrum, palette, dark, ribbons, fragments, relics, lettering, point: { x: 0, y: 0 },
    dispose: () => clearStellarLetters(lettering),
  };
}

function fieldOrigin({ anchor, x, y }, point) {
  const { pose, originX, originY } = anchor;
  if (!pose) {
    point.x = x;
    point.y = y;
    return;
  }
  const dx = x - originX;
  const dy = y - originY;
  point.x = originX + pose.x + pose.a * dx + pose.c * dy;
  point.y = originY + pose.y + pose.b * dx + pose.d * dy;
}

// Rotate the deformed source position into a progressively flatter, tighter orbit.
function fieldSpiral(sink, dx, dy, pull, twist, point) {
  const spin = twist * pull ** 1.72;
  const squeeze = (1 - pull) ** 1.19;
  const cosine = Math.cos(spin);
  const sine = Math.sin(spin);
  point.x = sink.x + (dx * cosine - dy * sine) * squeeze;
  point.y = sink.y + (dx * sine + dy * cosine) * squeeze * (1 - pull * .50);
}

function fieldRibbons(context, field, strength, clock, point) {
  const { sink, spectrum, dark, ribbons } = field;
  context.lineCap = "round";
  for (const ribbon of ribbons) {
    const { period, offset, length, twist, hue } = ribbon;
    const age = fieldCycle(clock, period, offset);
    const head = fieldPull(age);
    if (head === 0) continue;
    const tail = Math.max(0, head - length);
    const opacity = strength * fieldFade(fieldClamp((age - .10) / .18)) * (1 - fieldFade(fieldClamp((age - .80) / .20)));
    fieldOrigin(ribbon, point);
    const dx = point.x - sink.x;
    const dy = point.y - sink.y;
    context.beginPath();
    fieldSpiral(sink, dx, dy, tail, twist, point);
    context.moveTo(point.x, point.y);
    for (let step = 1; step <= 12; step++) {
      fieldSpiral(sink, dx, dy, tail + (head - tail) * step / 12, twist, point);
      context.lineTo(point.x, point.y);
    }
    context.strokeStyle = hue;
    context.globalAlpha = opacity * (dark ? .14 : .093);
    context.lineWidth = 5.5 - age * 2;
    context.stroke();
    context.strokeStyle = spectrum;
    context.globalAlpha = opacity * (dark ? .42 : .34);
    context.lineWidth = 1.35;
    context.stroke();
    context.strokeStyle = hue;
    context.globalAlpha = opacity * .48;
    context.lineWidth = 1.1;
    context.setLineDash([1.2, 4]);
    context.lineDashOffset = -age * 30;
    context.stroke();
    context.setLineDash([]);
  }
}

function fieldFragments(context, field, strength, clock, point) {
  const { sink, palette, dark, fragments } = field;
  context.lineWidth = 1;
  for (const fragment of fragments) {
    const { anchor, period, offset, twist, hueOffset, glyph, mark, split, scatterX, scatterY, trail, trailOpacity } = fragment;
    const age = fieldCycle(clock, period, offset);
    const scatter = Math.sin(Math.PI * fieldClamp(age / .31));
    const pull = fieldPull(age);
    const opacity = strength * fieldFade(fieldClamp(age / .073)) * (1 - fieldFade(fieldClamp((age - .89) / .11)));
    const hue = anchor.artwork && age < .17 ? palette[1 + Math.floor(hueOffset % 3)]
      : palette[2 + Math.floor((hueOffset + pull * 7) % 13)];
    fieldOrigin(fragment, point);
    const dx = point.x - sink.x + scatterX * scatter;
    const dy = point.y - sink.y + scatterY * scatter;
    fieldSpiral(sink, dx, dy, pull, twist, point);
    const { x, y } = point;
    if (trail && pull > .03) {
      context.beginPath();
      context.moveTo(x, y);
      for (let step = 1; step <= 3; step++) {
        fieldSpiral(sink, dx, dy, Math.max(0, pull - step * trail), twist, point);
        context.lineTo(point.x, point.y);
      }
      context.globalAlpha = opacity * trailOpacity;
      context.strokeStyle = hue;
      context.stroke();
    }
    context.globalAlpha = opacity * fragment.opacity * (dark ? 1 : .86);
    context.fillStyle = hue;
    context.fillText(age < split ? glyph : mark, x, y);
    if (glyph !== mark && age < .28) {
      context.globalAlpha *= .7 * scatter;
      context.fillText(mark, x - scatterX * scatter * .64, y - scatterY * scatter * .64);
    }
  }
}

export function paintStellarField(context, field, progress, clock) {
  if (progress <= 0) return;
  const { width, height, spectrum, dark, point } = field;
  const strength = fieldFade(fieldClamp(progress / .45));
  context.save();
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = `650 ${width < 600 ? 11 : 13}px ui-monospace, Menlo, monospace`;
  context.fillStyle = spectrum;
  context.globalAlpha = strength * (dark ? .045 : .027);
  context.fillRect(0, 0, width, height);
  fieldRibbons(context, field, strength, clock, point);
  fieldFragments(context, field, strength, clock, point);
  paintStellarRelics(context, field.relics, progress, clock);
  paintStellarLetters(context, field.lettering, progress, clock);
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
const holeTilt = -.15;
const holeCosine = Math.cos(holeTilt);
const holeSine = Math.sin(holeTilt);
const holeMarks = "...::;~~-=+*x%/";
const holeCool = [1, 2, 3, 4, 13, 14];
const holeWarm = [8, 9, 10, 11, 12];
const holeArms = [
  { angle: -.38, sweep: 4.62, reach: 1, lift: 1, color: 3, light: .86 },
  { angle: 1.72, sweep: 5.15, reach: .76, lift: .83, color: 13, light: .61 },
  { angle: 3.96, sweep: 4.47, reach: .91, lift: 1.13, color: 11, light: .73 },
];
const holeRibbons = [
  [1.12, 1.23, .28, 2.82, .76, .34, true],
  [1.065, 1.12, .12, 2.89, .65, .64, true],
  [1.03, 1.06, .08, 2.96, 1.25, .71, false],
  [1, 1, .18, 2.91, 2.15, .26, false],
  [.975, .91, .09, 2.77, .89, .86, true],
  [.94, .86, .44, 2.72, .61, .58, true],
];
const holeFilaments = [14, 3, 2, 6, 9, 4, 3, 9];
const holeShadowX = 1.23;
const holeShadowY = 1.26;
const holeInterior = [
  [0, "#010106"], [.65, "#02030a"], [.75, "#070a16"],
  [.86, "#0d1022b0"], [.94, "#17204246"], [1, "#17204200"],
].map(([offset, color]) => ({
  offset, color, opacity: color.length === 9 ? Number.parseInt(color.slice(-2), 16) / 255 : 1,
}));

function holeEase(progress, start, end) {
  const t = Math.max(0, Math.min(1, (progress - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

function holeGlow(context, xRadius, yRadius, dark) {
  context.save();
  context.scale(xRadius, yRadius);
  const gradient = context.createRadialGradient(-.09, -.04, .22, 0, 0, 1);
  gradient.addColorStop(0, "#635cf130");
  gradient.addColorStop(.34, dark ? "#7769f2a3" : "#795bd376");
  gradient.addColorStop(.53, dark ? "#5b78f36d" : "#627cd649");
  gradient.addColorStop(.75, dark ? "#7563e433" : "#8e67ce25");
  gradient.addColorStop(.89, dark ? "#8549c016" : "#677fc90b");
  gradient.addColorStop(1, "#5279df00");
  context.fillStyle = gradient;
  context.fillRect(-1, -1, 2, 2);
  context.restore();
}

function holeRimHaze(context, xRadius, yRadius, opacity, dark) {
  context.save();
  context.scale(xRadius, yRadius);
  const rim = context.createRadialGradient(-.06, 0, .54, 0, 0, 1);
  rim.addColorStop(0, "#8074fb00");
  rim.addColorStop(.38, dark ? "#7286fa46" : "#766ad236");
  rim.addColorStop(.66, dark ? "#a887ef38" : "#9b7cde28");
  rim.addColorStop(1, "#9b7cde00");
  context.globalAlpha = opacity;
  context.fillStyle = rim;
  context.fillRect(-1, -1, 2, 2);
  context.restore();
}

function holeShadow(context, xRadius, yRadius, opacity) {
  context.save();
  context.scale(xRadius * holeShadowX, yRadius * holeShadowY);
  const interior = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const { offset, color } of holeInterior) interior.addColorStop(offset, color);
  context.globalAlpha = opacity;
  context.fillStyle = interior;
  context.fillRect(-1, -1, 2, 2);
  context.restore();
}

function holeLabelContrast(horizonX, horizonY, textX, textY, shadow) {
  const x = textX * holeCosine / (horizonX * holeShadowX);
  const y = textY * holeCosine / (horizonY * holeShadowY);
  const leanX = textY * holeSine / (horizonX * holeShadowX);
  const leanY = textX * holeSine / (horizonY * holeShadowY);
  const edge = Math.max(Math.hypot(x + leanX, y - leanY), Math.hypot(x - leanX, y + leanY));
  // Use the weakest shadow under the label, at its farthest corner.
  for (let index = 1; index < holeInterior.length; index++) {
    const stop = holeInterior[index];
    if (edge > stop.offset) continue;
    const previous = holeInterior[index - 1];
    const fraction = (edge - previous.offset) / (stop.offset - previous.offset);
    const opacity = previous.opacity + (stop.opacity - previous.opacity) * fraction;
    return Math.min(1, opacity * shadow / .86);
  }
  return 0;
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
function holeRibbon(context, xRadius, yRadius, drop, start, end, phase, color, width, opacity, broken = false) {
  context.globalAlpha = opacity;
  context.strokeStyle = color;
  context.lineWidth = width;
  context.beginPath();
  const steps = Math.max(3, Math.ceil((end - start) * 10));
  for (let step = 0; step <= steps; step++) {
    const angle = start + (end - start) * step / steps;
    const fold = .68 + .32 * Math.cos(angle * 3 + phase * .39);
    const ripple = fold * (.031 * Math.sin(angle * 9 - phase) + .011 * Math.sin(angle * 17 + phase * .63));
    const x = Math.cos(angle) * xRadius * (1 + ripple);
    const y = Math.sin(angle) * yRadius * (1 + ripple * 2) + drop;
    if (step) context.lineTo(x, y);
    else context.moveTo(x, y);
  }
  if (broken) {
    context.setLineDash(holeFilaments);
    context.lineDashOffset = -phase * 7;
  }
  context.stroke();
  if (broken) context.setLineDash([]);
}

function holeFlowPoint(flow, arm, pull, spread, point, plunge = 0) {
  const drift = (1 - pull) ** 1.25;
  const bearing = flow.spin + arm.angle + arm.sweep * pull ** 1.24 + spread * (.26 + .74 * drift) + .88 * plunge;
  const ripple = Math.sin(5 * bearing - flow.spin * 3) * drift;
  const x = flow.innerX + flow.reachX * arm.reach * drift * (1 + ripple * .055);
  const y = flow.innerY + flow.reachY * arm.lift * drift * (1 + ripple * .086);
  const depth = Math.sin(bearing);
  const fall = 1 - .73 * plunge;
  point.x = Math.cos(bearing) * x * fall;
  point.y = (depth * y + flow.drop * drift) * fall;
  point.depth = depth;
}

function holeVortex(context, flow, spectrum, palette, visible, front, point) {
  for (const arm of holeArms) {
    context.beginPath();
    let drawing = false;
    for (let step = 0; step <= 33; step++) {
      holeFlowPoint(flow, arm, step / 33, 0, point);
      const onSide = front ? point.depth >= -.09 : point.depth <= .09;
      if (onSide) {
        if (drawing) context.lineTo(point.x, point.y);
        else context.moveTo(point.x, point.y);
      }
      drawing = onSide;
    }
    const opacity = visible * arm.light * (front ? 1 : .68);
    context.strokeStyle = palette[arm.color];
    context.globalAlpha = opacity * .068;
    context.lineWidth = front ? 10 : 7;
    context.stroke();
    context.strokeStyle = spectrum;
    context.globalAlpha = opacity * .18;
    context.lineWidth = front ? 3.8 : 2.5;
    context.stroke();
    context.globalAlpha = opacity * .73;
    context.lineWidth = front ? 1.06 : .74;
    context.setLineDash(holeFilaments);
    context.lineDashOffset = -flow.phase * 6 - arm.angle * 17;
    context.stroke();
    context.setLineDash([]);
  }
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

function holeThermalRim(context, width, dark) {
  const rim = context.createLinearGradient(-width, 12, width, -21);
  rim.addColorStop(0, dark ? "#7596ff00" : "#527dc700");
  rim.addColorStop(.16, dark ? "#b7f8ff" : "#1699c6");
  rim.addColorStop(.25, dark ? "#f6fdff" : "#4b76db");
  rim.addColorStop(.44, dark ? "#a887f989" : "#9377c689");
  rim.addColorStop(.73, dark ? "#ffbc89cb" : "#d57557ab");
  rim.addColorStop(1, dark ? "#f386ad00" : "#b6538f00");
  return rim;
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

function holeHotspots(context, { diskX, diskY, diskDrop, radius, dark }, clock, visible, spectrum, rim) {
  for (let index = 0; index < 2; index++) {
    const orbit = (clock * (.78 + .09 * index) + .25 + .52 * index) % 1;
    const angle = .13 + orbit * 2.82;
    const bloom = visible * holeEase(orbit, 0, .21) * (1 - holeEase(orbit, .80, 1));
    const x = diskX * (1.028 - index * .08);
    const y = diskY * (1.073 - index * .15);
    const trailing = angle - .28 - .09 * Math.sin(orbit * Math.PI);
    const cool = Math.cos(angle) < 0;
    holeArc(context, x, y, diskDrop, trailing, angle + .09, spectrum, 7 - index * 2, bloom * .22);
    holeArc(context, x, y, diskDrop, trailing + .06, angle + .045, rim, 1.35, bloom);
    if (index === 0) {
      holeFlare(context, Math.cos(angle) * x, Math.sin(angle) * y + diskDrop, radius * .094,
        bloom * .62, cool, dark);
    }
  }
}

function holeStream(context, scene, flow, clock, opacity, front, fontSize, point) {
  const { palette, seeds, linkWidth, linkHeight } = scene;
  context.font = `${front ? 700 : 500} ${fontSize * (front ? 1 : .84)}px ui-monospace, Menlo, monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";

  for (let index = 0; index < Math.min(104, seeds.length); index++) {
    const { a, b, c, d } = seeds[index];
    const arm = holeArms[index % holeArms.length];
    const age = (clock * (.38 + c * .25) + b) % 1;
    const pull = age ** 1.36;
    const spread = (a - .5) * (.26 + d * .87);
    const plunge = holeEase(age, .62, .99);
    holeFlowPoint(flow, arm, pull, spread, point, plunge);
    if ((point.depth >= 0) !== front) continue;
    const x = point.x;
    const y = point.y + (d - .5) * 13 * (1 - pull);
    // Foreground fragments can cross the shadow, with the label's text band kept clear.
    if (front && Math.abs(x * holeCosine - y * holeSine) < linkWidth * .55
      && Math.abs(x * holeSine + y * holeCosine) < linkHeight * .60 + 7) continue;

    const flare = holeEase(age, 0, .14) * (1 - holeEase(plunge, .59, 1));
    const blueshift = x < 0;
    const colors = blueshift ? holeCool : holeWarm;
    const flicker = .72 + .28 * Math.sin(clock * 15 + b * 18);
    const heat = .51 + .49 * holeEase(pull, .23, .71);
    context.globalAlpha = opacity * flare * (front ? 1 : .59) * (blueshift ? 1 : .84) * flicker * heat;
    context.fillStyle = palette[colors[Math.floor(d * colors.length)]];
    context.fillText(holeMarks[Math.floor(c * holeMarks.length)], x, y);
    if (front && d > .61) {
      const tailAge = Math.max(0, age - .021 - .027 * c);
      const tailPull = tailAge ** 1.36;
      holeFlowPoint(flow, arm, tailPull, spread, point, holeEase(tailAge, .62, .99));
      const tailX = point.x;
      const tailY = point.y + (d - .5) * 13 * (1 - tailPull);
      if (Math.abs(tailX * holeCosine - tailY * holeSine) < linkWidth * .55
        && Math.abs(tailX * holeSine + tailY * holeCosine) < linkHeight * .60 + 7) continue;
      context.globalAlpha *= .64;
      context.fillText(c > .45 ? "~" : ":", tailX, tailY);
    }
  }
}

export function paintBlackHole(context, scene, progress, clock = progress) {
  const { radius, dark, linkWidth, linkHeight, palette } = scene;
  const visible = holeEase(progress, .012, .41);
  const shadow = holeEase(progress, .045, .78);
  if (visible <= 0) return 0;

  const ignition = holeEase(progress, .20, .41) * (1 - holeEase(progress, .55, .86));
  const build = .68 + .32 * holeEase(progress, .02, .72);
  const textX = linkWidth * .5 + 2;
  const textY = linkHeight * .5 + 2;
  const shadowScale = .83 + .17 * holeEase(progress, .045, .53);
  const rimX = Math.max(radius * .62, textX + 15);
  const horizonX = rimX * shadowScale;
  const horizonY = Math.max(rimX * .53, textY * 1.84 + textX * Math.abs(holeSine)) * shadowScale;
  const diskX = Math.max(radius * 1.13, horizonX * 1.31) * (build + ignition * .04);
  const diskY = horizonY * (.68 + ignition * .065) * build;
  const diskDrop = horizonY * .29;
  const fontSize = Math.max(8, Math.min(11, radius * .079));
  const pulse = Math.sin(clock * 7.2) * .05;
  const phase = clock * 13.5;
  const far = Math.PI;
  const glowWhite = dark ? "#edf8ff" : "#5980e0";
  const flow = {
    innerX: horizonX * 1.045, innerY: horizonY * 1.065,
    reachX: Math.min(radius * 1.93, diskX * 1.54) - horizonX,
    reachY: horizonY * .68 * build,
    drop: diskDrop, spin: (clock * .79) % holeTurn, phase,
  };
  const point = { x: 0, y: 0, depth: 0 };

  context.save();
  context.lineCap = "round";
  context.rotate(holeTilt);
  context.globalAlpha = visible * (dark ? .78 : .64);
  holeGlow(context, diskX * 1.33, horizonY * 2.06, dark);
  const spectrum = holeSpectrum(context, radius * 1.86, dark);
  const rim = holeThermalRim(context, diskX * 1.19, dark);

  // Draw the far lanes and infalling dust before the event horizon occludes them.
  holeRimHaze(context, diskX * 1.25, horizonY * 1.52, visible * (.61 + ignition * .16), dark);
  holeVortex(context, flow, spectrum, palette, visible, false, point);
  holeRibbon(context, diskX * 1.05, diskY * 1.07, diskDrop, far + .09, holeTurn - .07,
    phase, spectrum, 1.7, visible * .62, true);
  holeRibbon(context, diskX * .94, diskY * .90, diskDrop, far + .23, holeTurn - .15,
    phase + 2, spectrum, 1, visible * .42);
  holeStream(context, scene, flow, clock, visible, false, fontSize, point);

  // Gravitational bending pulls the far disk up around the shadow as a set of unequal arcs.
  const lensY = -horizonY * .03;
  holeArc(context, horizonX * 1.075, horizonY * 1.20, lensY, far + .09, holeTurn - .06, rim, 7, shadow * .24);
  holeRibbon(context, horizonX * 1.075, horizonY * 1.17, lensY, far + .015, holeTurn - .08,
    phase * .54, spectrum, 1.8, shadow * (.75 + ignition * .17), true);
  holeArc(context, horizonX * 1.045, horizonY * 1.12, lensY, far + .10, holeTurn - .13, rim, 1.25, shadow * .86);
  holeArc(context, horizonX * 1.105, horizonY * 1.24, lensY, far + .12, far + 1.31 + pulse, glowWhite, 1.2, shadow * .66);
  const drift = (clock * .48 + .19) % 1;
  const glint = far + .34 + 2.14 * drift;
  const glintLight = Math.sin(far * drift) * shadow;
  const glintX = horizonX * 1.145;
  const glintY = horizonY * 1.25;
  holeArc(context, glintX, glintY, lensY, glint - .28, glint + .19, glowWhite, 1.2,
    glintLight * (.62 + ignition * .31));
  holeFlare(context, Math.cos(glint) * glintX, Math.sin(glint) * glintY + lensY, radius * .085,
    glintLight * (.60 + ignition * .30), glint < far * 1.5, dark);
  holeArc(context, horizonX * 1.102, horizonY * 1.21, lensY, far + 1.94, holeTurn - .22, spectrum, 1.2, shadow * .55);

  holeShadow(context, horizonX, horizonY, shadow);

  // A colder secondary photon ring is visible beneath the foreground plasma.
  holeArc(context, horizonX * 1.019, horizonY * 1.065, 0, .25, far - .16, rim, 3.7, shadow * .38);
  holeRibbon(context, horizonX * 1.045, horizonY * 1.105, 0, .49, far - .24, phase * .70,
    rim, .86, shadow * .82, true);

  holeArc(context, diskX * 1.045, diskY * 1.07, diskDrop, .06, far - .05, spectrum, 8, visible * .11);
  holeVortex(context, flow, spectrum, palette, visible, true, point);
  for (const [x, y, start, end, width, opacity, broken] of holeRibbons) {
    holeRibbon(context, diskX * x, diskY * y, diskDrop, start, end, phase + x * 9, spectrum,
      width, visible * opacity, broken);
  }
  holeHotspots(context, { diskX, diskY, diskDrop, radius, dark }, clock, visible, spectrum, rim);
  holeStream(context, scene, flow, clock, visible, true, fontSize, point);
  context.restore();
  return holeLabelContrast(horizonX, horizonY, textX, textY, shadow);
}
