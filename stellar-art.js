const fieldMarks = ".:;~+*x/";
const fieldInk = "/\\|=~+x#%";
const fieldClamp = value => Math.max(0, Math.min(1, value));
const fieldFade = value => value * value * (3 - 2 * value);
const fieldTurn = Math.PI * 2;

export function prepareStellarField({ width, height, sink, spectrum, seeds, palette, dark, anchors }) {
  const reach = Math.hypot(Math.max(sink.x, width - sink.x), Math.max(sink.y, height - sink.y) / .74);
  const count = width < 600 ? 5 : 7;
  const ribbons = [];
  for (let index = 0; index < count; index++) {
    const { a, b, c, d } = seeds[index * 11];
    const angle = (index + .6 * a) / count * fieldTurn;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const edge = Math.min((cosine >= 0 ? width - sink.x : -sink.x) / cosine,
      (sine >= 0 ? height - sink.y : -sink.y) / sine);
    ribbons.push({
      angle, radius: Math.min(reach, Math.max(24, edge) * (1.05 + d * .15)),
      delay: b * .09, lifetime: .68 + c * .12, tailOffset: a * .09,
      twist: 2.20 + d * 1.16, hue: palette[2 + Math.floor(c * 13)],
    });
  }

  const fragments = [];
  const artwork = anchors.filter(anchor => anchor.artwork);
  const other = anchors.filter(anchor => !anchor.artwork);
  const narrow = width < 600;
  const quota = Math.min(64, Math.ceil((narrow ? 104 : 192) / Math.max(1, artwork.length)));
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
    const dx = x - sink.x;
    const dy = y - sink.y;
    const radius = Math.hypot(dx, dy);
    const marks = isArt ? fieldInk : fieldMarks;
    const delay = .016 + c * (isArt ? .12 : .19);
    const kick = (isArt ? 13 : 9) + b * (isArt ? 28 : 15);
    const scatterAngle = d * fieldTurn;
    fragments.push({
      angle: Math.atan2(dy, dx), radius, delay, lifetime: .94 - delay - b * .12,
      twist: 1.92 + c * 1.14, hueOffset: d * 10, opacity: isArt || sample ? .64 + c * .34 : .36 + c * .40,
      glyph: sample?.glyph, mark: marks[index % marks.length], split: .50 + b * .17,
      scatterX: Math.cos(scatterAngle) * kick, scatterY: Math.sin(scatterAngle) * kick,
      trail: index % 3 === 0 ? .018 + b * .021 : 0, trailOpacity: .18 + c * .24,
    });
  }

  for (const anchor of artwork) {
    for (let index = 0; index < quota; index++) {
      addFragment(anchor, index, quota);
    }
  }
  if (other.length) {
    for (let index = 0; index < (narrow ? 32 : 56); index++) {
      addFragment(other[index % other.length]);
    }
  }

  return { width, height, sink, spectrum, palette, dark, ribbons, fragments, point: { x: 0, y: 0 } };
}

// Every streamline tightens as it turns, so its motion reads inward even near the center.
function fieldSpiral(sink, angle, radius, pull, twist, point) {
  const spin = angle + twist * pull ** 2.34;
  const distance = radius * (1 - pull) ** 1.08;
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
    context.globalAlpha = opacity * (dark ? .095 : .064);
    context.lineWidth = 9 - age * 5;
    context.stroke();
    context.strokeStyle = spectrum;
    context.globalAlpha = opacity * (dark ? .34 : .27);
    context.lineWidth = 2.1 - age * .9;
    context.stroke();
    context.strokeStyle = hue;
    context.globalAlpha = opacity * .23;
    context.lineWidth = .75;
    context.stroke();
  }
}

function fieldFragments(context, field, progress, point) {
  const { sink, palette, dark, fragments } = field;
  context.lineWidth = 1;
  for (const fragment of fragments) {
    const { angle, radius, delay, lifetime, twist, hueOffset, glyph, mark, split, scatterX, scatterY, trail, trailOpacity } = fragment;
    const age = (progress - delay) / lifetime;
    if (age <= 0 || age >= 1) continue;
    const scatter = Math.sin(Math.PI * fieldClamp(age / .32));
    const spreadX = scatterX * scatter;
    const spreadY = scatterY * scatter;
    const pull = fieldClamp((age - .11) / .89) ** 1.26;
    const opacity = fieldFade(fieldClamp(age / .075)) * (1 - fieldFade(fieldClamp((age - .84) / .16)));
    const hue = palette[2 + Math.floor((hueOffset + pull * 6) % 13)];
    fieldSpiral(sink, angle, radius, pull, twist, point);
    const x = point.x + spreadX;
    const y = point.y + spreadY;
    if (trail && pull > .03) {
      context.beginPath();
      context.moveTo(x, y);
      for (let step = 1; step <= 4; step++) {
        fieldSpiral(sink, angle, radius, Math.max(0, pull - step * trail), twist, point);
        context.lineTo(point.x + spreadX, point.y + spreadY);
      }
      context.globalAlpha = opacity * trailOpacity;
      context.strokeStyle = hue;
      context.stroke();
    }
    context.globalAlpha = opacity * fragment.opacity * (dark ? 1 : .86);
    context.fillStyle = hue;
    context.fillText(glyph && age < split ? glyph : mark, x, y);
    if (glyph && age < .28) {
      context.globalAlpha *= .7 * scatter;
      context.fillText(mark, x - spreadX * .64, y - spreadY * .64);
    }
  }
}

export function paintStellarField(context, field, progress) {
  if (progress <= 0) return;
  const { width, height, spectrum, dark, point } = field;
  const wash = fieldFade(fieldClamp(progress / .27)) * (1 - .62 * fieldFade(fieldClamp((progress - .45) / .55)));
  context.save();
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = `650 ${width < 600 ? 11 : 13}px ui-monospace, Menlo, monospace`;
  context.fillStyle = spectrum;
  context.globalAlpha = wash * (dark ? .10 : .081);
  context.fillRect(0, 0, width, height);
  if (progress < .97) {
    fieldRibbons(context, field, progress, point);
    fieldFragments(context, field, progress, point);
  }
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
const holeRibbons = [
  [1.16, 1.28, .17, 2.72, 1.1, .43],
  [1.025, 1.02, .08, 2.98, 2.1, .92],
  [.96, .89, .24, 2.74, 1.1, .70],
];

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
  context.scale(xRadius * 1.23, yRadius * 1.26);
  const interior = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  interior.addColorStop(0, "#010106");
  interior.addColorStop(.65, "#02030a");
  interior.addColorStop(.75, "#070a16");
  interior.addColorStop(.86, "#0d1022b0");
  interior.addColorStop(.94, "#17204246");
  interior.addColorStop(1, "#17204200");
  context.globalAlpha = opacity;
  context.fillStyle = interior;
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

function holeFold(context, x, y, drop, phase, color, opacity) {
  // A continuous plasma sheet tapers at the edges and folds across the near side.
  const curl = Math.sin(phase * .38) * .12;
  const near = drop + y * (1.14 + curl);
  const underside = drop + y * (1.40 + curl);
  context.globalAlpha = opacity;
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(-x * 1.02, drop);
  context.bezierCurveTo(-x * 1.08, drop + y * .65, -x * .63, near, -x * .10, near);
  context.bezierCurveTo(x * .48, near, x * 1.11, drop + y * .54, x * 1.01, drop - y * .11);
  context.bezierCurveTo(x * 1.18, drop + y * .65, x * .52, drop + y * (1.45 - curl), -x * .12, underside);
  context.bezierCurveTo(-x * .71, underside, -x * 1.14, drop + y * .56, -x * 1.02, drop);
  context.closePath();
  context.fill();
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

function holeStream(context, scene, clock, opacity, front, diskX, diskY, diskDrop, fontSize) {
  const { palette, seeds, linkWidth, linkHeight } = scene;
  context.font = `${front ? 700 : 500} ${fontSize * (front ? 1 : .84)}px ui-monospace, Menlo, monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";

  for (let index = 0; index < Math.min(124, seeds.length); index++) {
    const { a, b, c, d } = seeds[index];
    const age = (clock * (.56 + c * .28) + b) % 1;
    const pull = age ** 1.42;
    const stream = d < .30;
    const origin = stream ? (a < .5 ? 0 : Math.PI) + (b - .5) * .84 : a * holeTurn;
    const angle = origin + 3.4 * age + pull * (3.6 + c * 1.1);
    const direction = Math.sin(angle);
    if ((direction >= 0) !== front) continue;
    const side = Math.cos(angle);
    const orbit = (1.05 + (stream ? .48 : .23) * c) * (1 - pull) + (.14 + .17 * d) * pull;
    const scatter = (d - .5) * diskY * .86 * (1 - pull);
    const x = side * diskX * orbit;
    const drop = diskDrop * (1 - pull * .65);
    const y = direction * diskY * orbit + scatter + drop;
    // Foreground fragments can cross the shadow, with the label's text band kept clear.
    if (front && Math.abs(x * holeCosine - y * holeSine) < linkWidth * .55
      && Math.abs(x * holeSine + y * holeCosine) < linkHeight * .60 + 7) continue;

    const flare = holeEase(age, 0, .12) * (1 - holeEase(age, .76, 1));
    const blueshift = side < 0;
    const colors = blueshift ? holeCool : holeWarm;
    const flicker = .76 + .24 * Math.sin(clock * 15 + b * 18);
    context.globalAlpha = opacity * flare * (front ? 1 : .69) * (blueshift ? 1 : .79) * flicker;
    context.fillStyle = palette[colors[Math.floor(d * colors.length)]];
    context.fillText(holeMarks[Math.floor(c * holeMarks.length)], x, y);
    if (front && (stream || d > .72)) {
      const tail = angle - .09 - .17 * c;
      const trailOrbit = orbit + .09 + pull * .07;
      const tailX = Math.cos(tail) * diskX * trailOrbit;
      const tailY = Math.sin(tail) * diskY * trailOrbit + scatter + drop;
      if (Math.abs(tailX * holeCosine - tailY * holeSine) < linkWidth * .55
        && Math.abs(tailX * holeSine + tailY * holeCosine) < linkHeight * .60 + 7) continue;
      context.globalAlpha *= .64;
      context.fillText(c > .45 ? "~" : ":", tailX, tailY);
    }
  }
}

export function paintBlackHole(context, scene, progress, clock = progress) {
  const { radius, dark, linkWidth, linkHeight } = scene;
  const visible = holeEase(progress, .012, .35);
  const shadow = holeEase(progress, .075, .34);
  if (visible <= 0) return false;

  const ignition = holeEase(progress, .15, .33) * (1 - holeEase(progress, .43, .73));
  const build = .68 + .32 * holeEase(progress, .02, .72);
  const textX = linkWidth * .5 + 2;
  const textY = linkHeight * .5 + 2;
  const shadowScale = .87 + .13 * holeEase(progress, .035, .39);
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

  context.save();
  context.lineCap = "round";
  context.rotate(holeTilt);
  context.globalAlpha = visible * (dark ? .94 : .79);
  holeGlow(context, diskX * 1.33, horizonY * 2.06, dark);
  const spectrum = holeSpectrum(context, diskX * 1.22, dark);

  // Draw the far lanes and infalling dust before the event horizon occludes them.
  holeRimHaze(context, diskX * 1.25, horizonY * 1.52, visible * (.81 + ignition * .16), dark);
  holeArc(context, diskX * 1.10, diskY * 1.14, diskDrop, far + .09, holeTurn - .06, spectrum, 12, visible * .12);
  holeRibbon(context, diskX * 1.05, diskY * 1.07, diskDrop, far + .09, holeTurn - .07,
    phase, spectrum, 3.4, visible * .54);
  holeRibbon(context, diskX * .94, diskY * .90, diskDrop, far + .23, holeTurn - .15,
    phase + 2, spectrum, 1, visible * .42);
  holeStream(context, scene, clock, visible, false, diskX, diskY, diskDrop, fontSize);

  // Gravitational bending pulls the far disk up around the shadow as a set of unequal arcs.
  const lensY = -horizonY * .03;
  holeArc(context, horizonX * 1.075, horizonY * 1.20, lensY, far + .02, holeTurn - .02, spectrum, 11, shadow * .16);
  holeRibbon(context, horizonX * 1.075, horizonY * 1.17, lensY, far + .015, holeTurn - .08,
    phase * .31, spectrum, 4.2, shadow * (.65 + ignition * .17));
  holeArc(context, horizonX * 1.045, horizonY * 1.12, lensY, far + .10, holeTurn - .13, spectrum, 1.9, shadow * .94);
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
  holeArc(context, horizonX * 1.019, horizonY * 1.065, 0, .24, far - .18, spectrum, 3, shadow * .29);
  holeArc(context, horizonX * 1.036, horizonY * 1.103, 0, .48, far - .36, glowWhite, 1, shadow * .70);

  holeArc(context, diskX * 1.07, diskY * 1.12, diskDrop, .03, far - .035, spectrum, 11, visible * .16);
  holeFold(context, diskX, diskY, diskDrop, phase, spectrum, visible * (dark ? .56 : .43));
  for (const [x, y, start, end, width, opacity] of holeRibbons) {
    holeRibbon(context, diskX * x, diskY * y, diskDrop, start, end, phase + x * 9, spectrum,
      width, visible * opacity);
  }
  for (let index = 0; index < 4; index++) {
    const flow = (clock * .59 + index * .25) % 1;
    const start = .22 + flow * 2.56;
    const shimmer = holeEase(flow, 0, .18) * (1 - holeEase(flow, .82, 1));
    holeArc(context, diskX * (1.10 + index * .017), diskY * (1.18 + index * .06), diskDrop,
      start, start + .13 + .035 * index, spectrum, 1.1, visible * shimmer * .84);
  }
  holeArc(context, diskX * .96, diskY * .87, diskDrop, 1.99 - pulse, far - .21, glowWhite, 1.5, visible * .85);
  const flare = 2.24 + .42 * Math.cos(clock * 2.15);
  holeFlare(context, Math.cos(flare) * diskX, Math.sin(flare) * diskY + diskDrop, radius * .14,
    visible * (.58 + ignition * .24 + pulse), true, dark);
  holeStream(context, scene, clock, visible, true, diskX, diskY, diskDrop, fontSize);
  context.restore();
  // Test both distinct corners in the tilted oval before switching the live label to white.
  if (shadow < .53) return false;
  const x = textX * holeCosine / horizonX;
  const y = textY * holeCosine / horizonY;
  const leanX = textY * holeSine / horizonX;
  const leanY = textX * holeSine / horizonY;
  return Math.max(Math.hypot(x + leanX, y - leanY), Math.hypot(x - leanX, y + leanY)) <= 1.03;
}
