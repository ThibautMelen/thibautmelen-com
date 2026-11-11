import { clearStellarLetters, paintStellarLetters, prepareStellarLetters } from "./stellar-letters.js";
import { clearStellarApps, paintStellarApps, prepareStellarApps } from "./stellar-apps.js";
import { clearStellarGlass, paintStellarGlass, prepareStellarGlass } from "./stellar-glass.js";
import { paintStellarObjects, prepareStellarObjects } from "./stellar-objects.js?v=2";
import { paintStellarRelics, prepareStellarRelics } from "./stellar-relics.js";

const fieldMarks = ".:;~+*x/";
const fieldInk = "/\\|=~+x#%";
const fieldClamp = value => Math.max(0, Math.min(1, value));
const fieldFade = value => value * value * (3 - 2 * value);
const fieldTurn = Math.PI * 2;
const fieldCycle = (clock, period, offset) => (clock / period + offset) % 1;
const fieldPull = age => fieldClamp((age - .10) / .90) ** 1.27;
const fieldTints = {
  dark: ["#7cbaf4", "#91e5f5", "#b7a4ef", "#f2ae86", "#f6d0a0"],
  light: ["#5a7aaa", "#428ca7", "#816eab", "#b46f58", "#ab8052"],
};

export function prepareStellarField({ width, height, sink, rail, seeds, palette, dark, anchors, letters, gravity, appIcons = [], glassSurfaces = [] }) {
  const artwork = anchors.filter(anchor => anchor.artwork);
  const other = anchors.filter(anchor => !anchor.artwork);
  const narrow = width < 600;
  const tints = dark ? fieldTints.dark : fieldTints.light;
  const sources = [...artwork].sort((a, b) => b.width * b.height - a.width * a.height).slice(0, narrow ? 3 : 6);
  const ribbons = sources.map((anchor, index) => {
    const { a, b, c, d } = seeds[index * 11];
    const sample = anchor.points[Math.floor((.37 + .28 * a) * anchor.points.length)] ?? anchor;
    return {
      anchor, x: sample.x, y: sample.y,
      period: 1.85 + d * .66, offset: (index + b * .45) / sources.length, length: .13 + a * .10,
      twist: 4.5 + b * 1.15, hue: tints[index % tints.length],
    };
  });

  const fragments = [];
  const quota = Math.min(44, Math.ceil((narrow ? 58 : 114) / Math.max(1, artwork.length)));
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
      twist: 4.45 + d * 1.25, hue: tints[Math.floor(d * tints.length)], opacity: isArt ? .60 + c * .34 : .22 + c * .32,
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
    for (let index = 0; index < (narrow ? 18 : 30); index++) {
      addFragment(other[index % other.length]);
    }
  }

  const relics = prepareStellarRelics({ width, height, sink, palette, dark, seeds });
  const objects = prepareStellarObjects({ width, height, sink, rail, dark, seeds });
  const lettering = prepareStellarLetters({ letters, width, sink, tints, dark, gravity });
  const apps = prepareStellarApps({ icons: appIcons, sink, width, height, rail, dark, seeds });
  const glass = prepareStellarGlass({ surfaces: glassSurfaces, sink, width, height, dark, seeds });
  const ejecta = seeds.slice(0, narrow ? 52 : 94).map(({ a, b, c, d }, index) => {
    const angle = index * 2.399963 + a * .48;
    const x = Math.cos(angle);
    const y = Math.sin(angle) * .64;
    const edge = Math.min(
      (x < 0 ? sink.x : width - sink.x) / Math.max(.001, Math.abs(x)),
      (y < 0 ? sink.y : height - sink.y) / Math.max(.001, Math.abs(y)),
    );
    return {
      x, y, reach: (edge * .93 + 96) * (.52 + .75 * b),
      delay: c * .23, trail: 11 + a * 42, heat: .45 + b * .54,
      ink: tints[index % tints.length], glyph: fieldInk[index % fieldInk.length],
      streak: index % 3 === 0, drift: (d - .5) * 35,
    };
  });
  return {
    width, height, sink, rail, dark, gravity, ribbons, fragments, relics, objects, lettering, apps, glass, ejecta, point: { x: 0, y: 0 },
    dispose() {
      clearStellarLetters(lettering);
      clearStellarApps(apps);
      clearStellarGlass(glass);
    },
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

function fieldClearance(rail, x, y) {
  if (!rail) return 1;
  const distance = Math.max(rail.left - x, x - rail.right, rail.top - y, y - rail.bottom, 0);
  return .32 + .68 * fieldFade(fieldClamp(distance / 44));
}

function fieldRibbons(context, field, strength, clock, point, { collapse, reach }) {
  const { sink, rail, dark, ribbons } = field;
  context.lineCap = "round";
  for (const ribbon of ribbons) {
    const { period, offset, length, twist, hue } = ribbon;
    const age = fieldCycle(clock, period, offset);
    const orbit = fieldPull(age);
    const head = orbit + (1 - orbit) * collapse * .92;
    if (head === 0) continue;
    const tail = Math.max(0, head - length);
    const grip = fieldFade(fieldClamp((reach - ribbon.anchor.tide.radius + 24) / 126));
    if (grip === 0) continue;
    const visibility = strength * grip * fieldFade(fieldClamp((age - .10) / .18)) * (1 - fieldFade(fieldClamp((age - .80) / .20)));
    fieldOrigin(ribbon, point);
    const dx = point.x - sink.x;
    const dy = point.y - sink.y;
    context.beginPath();
    fieldSpiral(sink, dx, dy, tail, twist, point);
    const tailClearance = fieldClearance(rail, point.x, point.y);
    context.moveTo(point.x, point.y);
    for (let step = 1; step <= 12; step++) {
      fieldSpiral(sink, dx, dy, tail + (head - tail) * step / 12, twist, point);
      context.lineTo(point.x, point.y);
    }
    const opacity = visibility * Math.min(tailClearance, fieldClearance(rail, point.x, point.y));
    context.strokeStyle = hue;
    context.globalAlpha = opacity * (dark ? .14 : .085);
    context.lineWidth = 4.2 - age * 1.4;
    context.stroke();
    context.globalAlpha = opacity * (dark ? .52 : .39);
    context.lineWidth = .75 + head * .40;
    context.stroke();
  }
}

function fieldFragments(context, field, strength, clock, point, { collapse, reach }) {
  const { sink, rail, dark, fragments } = field;
  context.lineWidth = 1;
  for (const fragment of fragments) {
    const grip = fieldFade(fieldClamp((reach - fragment.anchor.tide.radius + 24) / 126));
    if (grip === 0) continue;
    const { period, offset, twist, hue, glyph, mark, split, scatterX, scatterY, trail, trailOpacity } = fragment;
    const age = fieldCycle(clock, period, offset);
    const scatter = Math.sin(Math.PI * fieldClamp(age / .31));
    const orbit = fieldPull(age);
    const pull = orbit + (1 - orbit) * collapse;
    fieldOrigin(fragment, point);
    const dx = point.x - sink.x + scatterX * scatter;
    const dy = point.y - sink.y + scatterY * scatter;
    fieldSpiral(sink, dx, dy, pull, twist, point);
    const { x, y } = point;
    const opacity = strength * grip * (1 - collapse ** 4) * fieldClearance(rail, x, y)
      * fieldFade(fieldClamp(age / .09)) * (1 - fieldFade(fieldClamp((age - .83) / .17)));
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

function fieldGravityFront(context, { sink, dark, gravity }, cue) {
  if (cue.grip <= 0 || cue.grip >= 1) return;
  const phase = cue.grip;
  const energy = Math.sin(Math.PI * phase) ** .9 * (1 - cue.restore);
  const radius = gravity.origin + (cue.reach - gravity.origin) * (1 - cue.restore);
  const tints = dark ? fieldTints.dark : fieldTints.light;
  context.save();
  context.translate(sink.x, sink.y);
  const edge = context.createLinearGradient(-radius, -radius * .36, radius, radius * .36);
  edge.addColorStop(0, tints[2]);
  edge.addColorStop(.38, tints[0]);
  edge.addColorStop(.69, tints[1]);
  edge.addColorStop(1, tints[3]);
  context.beginPath();
  context.ellipse(0, 0, radius, radius * .64, 0, -.68, 1.17);
  context.moveTo(radius * Math.cos(2.29), radius * .64 * Math.sin(2.29));
  context.ellipse(0, 0, radius, radius * .64, 0, 2.29, 4.47);
  context.strokeStyle = edge;
  context.lineCap = "round";
  context.globalAlpha = energy * (dark ? .11 : .09);
  context.lineWidth = 13;
  context.stroke();
  context.globalAlpha = energy * (dark ? .37 : .28);
  context.lineWidth = 1.15;
  context.stroke();
  context.restore();
}

function fieldRelease(context, { width, sink, dark, ejecta }, { front, impulse, pop }) {
  if (pop < 0 || pop >= 1) return;
  const colors = dark ? fieldTints.dark : fieldTints.light;
  context.save();
  context.translate(sink.x, sink.y);
  if (impulse > .008) {
    const prism = context.createLinearGradient(-front, 0, front, 0);
    prism.addColorStop(0, colors[1]);
    prism.addColorStop(.28, colors[0]);
    prism.addColorStop(.54, colors[2]);
    prism.addColorStop(.82, colors[3]);
    prism.addColorStop(1, colors[4]);
    context.strokeStyle = prism;
    context.lineCap = "round";

    // The fractured glass front leads two thinner pressure waves across the viewport.
    context.save();
    context.rotate(-.08);
    for (let ring = 0; ring < 3; ring++) {
      const radius = front * (1 - ring * .145);
      const gap = .15 + ring * .23 + pop * .14;
      context.beginPath();
      context.ellipse(0, 0, radius, radius * .64, 0, gap, Math.PI - .13);
      const farEdge = Math.PI + gap;
      context.moveTo(radius * Math.cos(farEdge), radius * .64 * Math.sin(farEdge));
      context.ellipse(0, 0, radius, radius * .64, 0, farEdge, 6.19 - ring * .11);
      context.globalAlpha = impulse * (dark ? .13 : .09) / (ring + 1);
      context.lineWidth = ring === 0 ? 28 : 13;
      context.stroke();
      context.globalAlpha = impulse * (dark ? .82 : .60) / (ring + 1);
      context.lineWidth = ring === 0 ? 2.9 : 1.45;
      context.stroke();
    }
    context.restore();
  }

  context.font = `650 ${width < 600 ? 11 : 14}px ui-monospace, Menlo, monospace`;
  for (const shard of ejecta) {
    const age = fieldClamp((pop - .065 - shard.delay) / (.91 - shard.delay));
    if (age === 0 || age === 1) continue;
    const travel = 1 - (1 - age) ** 1.82;
    const distance = 52 + shard.reach * travel;
    const x = shard.x * distance;
    const y = shard.y * distance + shard.drift * travel ** 2;
    const energy = fieldFade(fieldClamp(age / .082)) * (1 - age) ** .84 * shard.heat;
    context.fillStyle = shard.ink;
    context.globalAlpha = energy * (dark ? 1 : .95);
    context.fillText(shard.glyph, x, y);
    if (shard.streak) {
      const length = shard.trail * (1 - age) ** .7;
      context.strokeStyle = shard.ink;
      context.globalAlpha = energy * .64;
      context.lineWidth = 1.2 + energy * 2.2;
      context.beginPath();
      context.moveTo(x - shard.x * length, y - shard.y * length);
      context.lineTo(x, y);
      context.stroke();
    }
  }
  context.restore();
}

export function paintStellarField(context, field, progress, cue) {
  if (progress <= 0) return;
  const { width, point } = field;
  const pressure = progress * (1 - fieldFade(fieldClamp(cue.pop)));
  const strength = fieldFade(fieldClamp((pressure - .07) / .56));
  context.save();
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = `600 ${width < 600 ? 10 : 12}px ui-monospace, Menlo, monospace`;
  fieldGravityFront(context, field, cue);
  if (strength > 0) {
    const flow = cue.spin * 1.28;
    fieldRibbons(context, field, strength * (1 - cue.collapse), flow, point, cue);
    fieldFragments(context, field, strength, flow, point, cue);
    const props = pressure * (1 - cue.collapse * .82);
    const relicClock = cue.age - 1.25;
    if (relicClock > 0) paintStellarRelics(context, field.relics, props, relicClock, cue.collapse);
    const objectClock = cue.age - .62;
    if (objectClock > 0) paintStellarObjects(context, field.objects, props, objectClock, cue.collapse);
  }
  paintStellarGlass(context, field.glass, cue);
  paintStellarApps(context, field.apps, cue);
  paintStellarLetters(context, field.lettering, progress, cue);
  fieldRelease(context, field, cue);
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
  { angle: -.38, sweep: 4.62, reach: 1, lift: 1 },
  { angle: 1.72, sweep: 5.15, reach: .76, lift: .83 },
  { angle: 3.96, sweep: 4.47, reach: .91, lift: 1.13 },
];
const holeStreamFrames = new WeakMap();
const holeShadowX = 1.23;
const holeShadowY = 1.26;
const holeTemperatures = Array.from({ length: 13 }, (_, index) => {
  const mix = (cyan, copper) => Math.round(cyan + (copper - cyan) * index / 12);
  const key = `${mix(146, 255)} ${mix(244, 211)} ${mix(255, 162)}`;
  const haze = `${mix(78, 208)} ${mix(149, 117)} ${mix(216, 88)}`;
  return [`rgb(${key})`, `rgb(${haze} / .53)`, `rgb(${haze} / 0)`];
});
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
  const haze = context.createRadialGradient(-.18, -.16, .28, 0, 0, 1);
  haze.addColorStop(0, "#4b64ad08");
  haze.addColorStop(.36, dark ? "#4e7ec67c" : "#507ca448");
  haze.addColorStop(.60, dark ? "#5258ab4d" : "#6e73ae32");
  haze.addColorStop(.82, dark ? "#815bab20" : "#896fa11d");
  haze.addColorStop(1, "#856a9800");
  context.fillStyle = haze;
  context.fillRect(-1, -1, 2, 2);
  const heat = context.createRadialGradient(.36, .17, .015, .36, .17, .61);
  heat.addColorStop(0, dark ? "#df8a5d5c" : "#d58e554b");
  heat.addColorStop(.43, dark ? "#ba6f792e" : "#c47b6927");
  heat.addColorStop(1, "#a06d9000");
  context.fillStyle = heat;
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

function holeDiskSurface(context, x, y, drop, phase, spectrum, rim, opacity) {
  // Tapered, nested bands share the projected front of the accretion disk.
  const bend = Math.sin(phase * .20) * .15;
  const left = drop + y * (1.09 + bend);
  const right = drop + y * (1.56 - bend);
  const thickness = y * .73;
  const tip = drop - y * .10;
  const band = (start, end, color, strength) => {
    context.beginPath();
    context.moveTo(-x, drop);
    context.bezierCurveTo(-x * .82, left + start, x * .64, right + start, x, tip);
    context.bezierCurveTo(x * .64, right + end, -x * .82, left + end, -x, drop);
    context.closePath();
    context.fillStyle = color;
    context.globalAlpha = opacity * strength;
    context.fill();
  };
  band(0, thickness, spectrum, .55);
  if (!rim) return;
  const shear = Math.sin(phase * .17 + 1.3);
  const ridge = thickness * (.13 + .045 * shear);
  const filament = thickness * (.59 - .065 * shear);
  band(ridge, ridge + thickness * .29, rim, .92);
  band(filament, filament + thickness * .095, rim, .63);
  band(thickness * .78, thickness * .89, spectrum, .36);
  context.beginPath();
  context.moveTo(-x, drop);
  context.bezierCurveTo(-x * .82, left + ridge, x * .64, right + ridge, x, tip);
  context.strokeStyle = "#0a1027";
  context.lineWidth = 1.16;
  context.globalAlpha = opacity * .55;
  context.stroke();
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

function holeLabelBand(x, y, labelX, labelY) {
  return Math.abs(x * holeCosine - y * holeSine) < labelX
    && Math.abs(x * holeSine + y * holeCosine) < labelY;
}

function holeSpectrum(context, width, dark) {
  // Ice-cyan highlights and a hot copper far edge share the same material band.
  const spectrum = context.createLinearGradient(-width, 0, width, 0);
  spectrum.addColorStop(0, "#285a8500");
  spectrum.addColorStop(.13, dark ? "#4b8fbead" : "#4275a492");
  spectrum.addColorStop(.28, dark ? "#8ceaff" : "#1491ad");
  spectrum.addColorStop(.40, dark ? "#d9fbff" : "#6dc8d2");
  spectrum.addColorStop(.49, dark ? "#d2baf7" : "#a295d7");
  spectrum.addColorStop(.61, dark ? "#efb29a" : "#d39982");
  spectrum.addColorStop(.74, dark ? "#ffb373" : "#d37945");
  spectrum.addColorStop(.87, dark ? "#cd674e" : "#ac5443");
  spectrum.addColorStop(1, "#ad5a5900");
  return spectrum;
}

function holeThermalRim(context, width, dark) {
  const rim = context.createLinearGradient(-width, 12, width, -21);
  rim.addColorStop(0, "#5b8eb400");
  rim.addColorStop(.15, dark ? "#9edbf4a3" : "#4389b17d");
  rim.addColorStop(.31, dark ? "#d7faff" : "#4baac0");
  rim.addColorStop(.46, dark ? "#fcf2db" : "#9cabb1");
  rim.addColorStop(.70, dark ? "#ffd38d" : "#dc9054");
  rim.addColorStop(.88, dark ? "#f29b65b5" : "#c17356a8");
  rim.addColorStop(1, "#b96f5100");
  return rim;
}

function holeFlare(context, x, y, drop, angle, radius, opacity, dark, spread = 1) {
  if (opacity < .008) return;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const [edge, haze, faded] = holeTemperatures[Math.round((1 + cosine) * 6)];
  context.save();
  context.translate(x * cosine, y * sine + drop);
  context.rotate(Math.atan2(y * cosine, -x * sine));
  context.scale(1.48 * spread, .49 / Math.sqrt(spread));
  const glow = context.createRadialGradient(0, 0, 0, 0, 0, radius);
  glow.addColorStop(0, dark ? "#f4fbff" : "#f8f7ff");
  glow.addColorStop(.23, edge);
  glow.addColorStop(.51, haze);
  glow.addColorStop(1, faded);
  context.globalAlpha = opacity;
  context.fillStyle = glow;
  context.fillRect(-radius, -radius, radius * 2, radius * 2);
  context.restore();
}

function holeLensedCrescent(context, x, y, clock, spectrum, rim, shadow, dark) {
  const start = Math.PI + .12;
  const end = holeTurn - .16;
  const lift = -.034 * y;
  const fold = Math.sin(clock * 1.9);
  const arch = 1.31 + .035 * fold;
  // The far side is magnified into a crescent, with its inner edge lost in the shadow.
  const extent = x * 1.15;
  context.beginPath();
  context.ellipse(0, lift, extent, y * arch, 0, start, end);
  context.ellipse(0, lift, extent, y * 1.10, 0, end, start, true);
  context.closePath();
  context.fillStyle = spectrum;
  context.globalAlpha = shadow * (dark ? .47 : .33);
  context.fill();
  holeArc(context, x * 1.09, y * (arch - .077), lift, start + .05, end - .06, rim, 1.18, shadow * .87);

  // Two short refracted reflections breathe at the ends of the dark silhouette.
  const wingX = x * 1.137;
  const wingY = y * (arch - .015);
  const left = start + .035 + .025 * fold;
  const right = end - .255 - .025 * fold;
  context.beginPath();
  context.ellipse(0, lift, wingX, wingY, 0, left, left + .23 + .04 * fold);
  context.moveTo(Math.cos(right) * wingX, Math.sin(right) * wingY + lift);
  context.ellipse(0, lift, wingX, wingY, 0, right, right + .21 - .04 * fold);
  context.lineWidth = 1.05;
  context.strokeStyle = rim;
  context.globalAlpha = shadow * (.48 + .10 * fold);
  context.stroke();

  const travel = (clock * .47 + .13) % 1;
  const angle = start + .29 + holeEase(travel, 0, 1) * (end - start - .58);
  const light = shadow * Math.sin(Math.PI * travel) ** 1.36;
  const highX = x * 1.105;
  const highY = y * (arch - .058);
  holeArc(context, highX, highY, lift, angle - .30, angle + .14, rim, 2.72, light * .83);
  holeArc(context, highX, highY, lift, angle - .065, angle + .072,
    dark ? "#f7fcff" : "#fdf9eb", .91, light * .85);
  holeFlare(context, highX, highY, lift, angle, x * .084, light * .68, dark);
}

function holePhotonRing(context, x, y, rim, shadow, flow) {
  // Bend the reflected disk into a taller arc above the horizon. Let its tips
  // fall away into the disk, with the brightest ridge on the approaching side.
  const bend = Math.sin(flow.spin * .78) * .025;
  context.beginPath();
  for (let step = 0; step <= 32; step++) {
    const t = step / 32;
    const angle = 3.19 + 3.06 * t;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const crest = Math.sin(Math.PI * t) ** 1.8;
    const spread = 1.12 + bend * Math.cos(angle * 2) + .055 * flow.aimX * cosine;
    const px = x * spread * cosine;
    const py = y * ((1.13 + crest * (.29 - .065 * flow.aimY)) * sine + .11 * (1 - crest));
    if (step === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  }
  context.strokeStyle = rim;
  context.globalAlpha = shadow * .18;
  context.lineWidth = 8.7;
  context.stroke();
  context.globalAlpha = shadow * .88;
  context.lineWidth = 1.47;
  context.stroke();

  // A fainter optical image sits just inside the bent ridge.
  holeArc(context, x * 1.045, y * 1.177, 0, 3.47, 5.91, rim, .91, shadow * .55);
  holeArc(context, x * 1.043, y * 1.073, 0, .25, 2.87, rim, 4.8, shadow * .12);
  holeArc(context, x * 1.043, y * 1.073, 0, .42, 2.78, rim, .96, shadow * .61);
}

function holeCaptureFilaments(context, flow, x, y, rim, shadow, growth) {
  if (shadow < .025) return;
  context.strokeStyle = rim;
  for (const arm of holeArms) {
    const start = flow.spin * .91 + arm.angle;
    context.beginPath();
    let drawing = false;
    for (let step = 0; step <= 26; step++) {
      const t = step / 26;
      const bearing = start + arm.sweep * .78 * t;
      const radius = 1.28 - .67 * t ** 1.31 + .022 * Math.sin(bearing * 5 + arm.angle);
      const px = Math.cos(bearing) * x * radius;
      const py = Math.sin(bearing) * y * radius * (1 - .18 * t) + y * .19 * (1 - t);
      if (holeLabelBand(px, py, flow.labelX, flow.labelY)) {
        drawing = false;
        continue;
      }
      if (drawing) context.lineTo(px, py);
      else context.moveTo(px, py);
      drawing = true;
    }
    context.globalAlpha = shadow * (.16 + .09 * growth);
    context.lineWidth = 6 + 2 * growth;
    context.stroke();
    context.globalAlpha = shadow * (.58 + .20 * growth);
    context.lineWidth = 1.12 + .45 * growth;
    context.stroke();
  }
}

function holeDiskReflection(context, x, y, drop, flow, visible, rim, dark) {
  const angle = Math.PI / 2 - 1.06 * flow.aimX;
  const curve = y * (1 + .115 * flow.aimY);
  const breath = .83 + .17 * Math.sin(flow.spin * 1.82);
  const shine = visible * breath;
  holeArc(context, x, curve, drop, angle - .28, angle + .24, rim, 5.8, shine * .36);
  holeFlare(context, x, curve, drop, angle, x * .138, shine * .76, dark, 1.56);
  holeArc(context, x, curve, drop, angle - .19, angle + .15, rim, 2.03, shine * .92);
  holeArc(context, x, curve, drop, angle - .047, angle + .039,
    dark ? "#fff4ed" : "#fffbf1", 1.1, shine * .93);
}

function projectHoleStream(scene, flow, point) {
  let frame = holeStreamFrames.get(scene);
  if (!frame) {
    frame = { front: [], rear: [], dots: [] };
    holeStreamFrames.set(scene, frame);
  }
  const { front, rear, dots } = frame;
  front.length = 0;
  rear.length = 0;
  const count = Math.min(flow.detail, scene.seeds.length);
  for (let index = 0; index < count; index++) {
    const { a, b, c, d } = scene.seeds[index];
    const arm = holeArms[index % holeArms.length];
    const age = (flow.spin * (.43 + c * .24) + b) % 1;
    const pull = age ** 1.36;
    const spread = (a - .5) * (.26 + d * .87);
    const plunge = holeEase(age, .62, .99);
    holeFlowPoint(flow, arm, pull, spread, point, plunge);
    const x = point.x;
    const y = point.y + (d - .5) * 13 * (1 - pull);
    const near = point.depth >= 0;
    if (near && holeLabelBand(x, y, flow.labelX, flow.labelY)) continue;
    // Both paint passes use the same projection, including when a fragment crosses the rim.
    const dot = dots[index] ??= { index };
    dot.age = age;
    dot.pull = pull;
    dot.spread = spread;
    dot.plunge = plunge;
    dot.x = x;
    dot.y = y;
    (near ? front : rear).push(dot);
  }
  return frame;
}

function holeStream(context, scene, flow, opacity, front, fontSize, point, frame) {
  if (!frame) return;
  const { palette, seeds } = scene;
  const { labelX, labelY } = flow;
  context.font = `${front ? 700 : 500} ${fontSize * (front ? 1 : .84)}px ui-monospace, Menlo, monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";

  for (const { index, x, y, age, pull, spread, plunge } of front ? frame.front : frame.rear) {
    const { b, c, d } = seeds[index];
    const flare = holeEase(age, 0, .14) * (1 - holeEase(plunge, .59, 1));
    const blueshift = x < 0;
    const colors = blueshift ? holeCool : holeWarm;
    const flicker = .72 + .28 * Math.sin(flow.spin * 17 + b * 18);
    const heat = .51 + .49 * holeEase(pull, .23, .71);
    context.globalAlpha = opacity * flare * (front ? 1 : .59) * (blueshift ? 1 : .84) * flicker * heat;
    context.fillStyle = palette[colors[Math.floor(d * colors.length)]];
    context.fillText(holeMarks[Math.floor(c * holeMarks.length)], x, y);
    if (front && d > .61) {
      const streak = index % 3 === 0;
      const tailAge = Math.max(0, age - (streak ? .052 : .021) - .027 * c);
      const tailPull = tailAge ** 1.36;
      const arm = holeArms[index % holeArms.length];
      holeFlowPoint(flow, arm, tailPull, spread, point, holeEase(tailAge, .62, .99));
      const tailX = point.x;
      const tailY = point.y + (d - .5) * 13 * (1 - tailPull);
      if (holeLabelBand(tailX, tailY, labelX, labelY)) continue;
      context.globalAlpha *= .64;
      if (streak) {
        context.strokeStyle = context.fillStyle;
        context.lineWidth = .8 + .55 * heat;
        context.beginPath();
        context.moveTo(tailX, tailY);
        context.quadraticCurveTo(tailX + (x - tailX) * .60, tailY + (y - tailY) * .38, x, y);
        context.stroke();
      } else {
        context.fillText(c > .45 ? "~" : ":", tailX, tailY);
      }
    }
  }
}

function lensSpectrum(context, x, y, dark) {
  const rim = context.createLinearGradient(-x * .93, -y, x * .93, y);
  rim.addColorStop(0, dark ? "#c3f6ff" : "#649bc9");
  rim.addColorStop(.23, dark ? "#7ddcfc" : "#5ebbdc");
  rim.addColorStop(.48, dark ? "#e0ccff" : "#a894df");
  rim.addColorStop(.70, dark ? "#ffafcf" : "#d089bc");
  rim.addColorStop(.89, dark ? "#ffd7a1" : "#c89164");
  rim.addColorStop(1, dark ? "#b1eafa" : "#669ab1");
  return rim;
}

function holeLens(context, x, y, clock, opacity, dark, spectrum, tension) {
  context.save();
  context.scale(x, y);
  const film = context.createRadialGradient(-.47, -.55, 0, .03, .07, 1.07);
  film.addColorStop(0, dark ? "#d8f7ff3d" : "#f5faff4d");
  film.addColorStop(.28, "#95c7ff17");
  film.addColorStop(.52, "#a1b7f003");
  film.addColorStop(.76, "#877ab615");
  film.addColorStop(.91, dark ? "#978bd84e" : "#b0a6de58");
  film.addColorStop(1, "#a2d8ed30");
  context.beginPath();
  context.ellipse(0, 0, 1, 1, 0, 0, holeTurn);
  context.globalAlpha = opacity * .78;
  context.fillStyle = film;
  context.fill();
  context.restore();

  // A pearlescent outer film and offset refractions leave the face clear.
  holeArc(context, x, y, 0, 0, holeTurn, spectrum, 1.02 + tension * .52, opacity * .83);
  holeArc(context, x * .991, y * .984, 0, .16, 2.62, spectrum, 2.8 + tension, opacity * .27);
  holeArc(context, x * .968, y * .923, 0, .32, 2.20, "#e2c6f1", .83, opacity * .34);
  const reflection = -.16 + .09 * Math.sin(clock * 1.45);
  const start = 3.65 + reflection;
  const end = 5.06 + reflection;
  holeArc(context, x * .962, y * .942, 0, start, end, spectrum, 4.6, opacity * .23);
  holeArc(context, x * .963, y * .944, 0, start + .23, end - .18, "#f1fbff", 1.83, opacity * .67);
  holeArc(context, x * .949, y * .923, 0, start + .45, start + .80, "#ffffff", .82, opacity * .80);
}

function holeLensPop(context, x, y, pop, dark, seeds) {
  const travel = 1 - (1 - pop) ** 2.8;
  const fade = holeEase(pop, 0, .045) * (1 - holeEase(pop, .21, .96));
  if (fade < .01) return;
  context.save();
  context.rotate(holeTilt);
  context.lineCap = "round";
  const wave = 1 + .74 * travel;
  const spectrum = lensSpectrum(context, x * wave, y * wave, dark);
  const impulse = fade * (1 - .41 * travel);
  const flash = holeEase(pop, .035, .14) * (1 - holeEase(pop, .18, .44));
  context.save();
  context.scale(x * (1.08 + travel * .48), y * (1.13 + travel * .57));
  const bloom = context.createRadialGradient(0, 0, .08, 0, 0, 1);
  bloom.addColorStop(0, dark ? "#edf8ff" : "#f4faff");
  bloom.addColorStop(.38, dark ? "#bed9fdcf" : "#afc6f0cc");
  bloom.addColorStop(.70, "#b08ef56b");
  bloom.addColorStop(1, "#b08ef500");
  context.fillStyle = bloom;
  context.globalAlpha = flash * (dark ? .71 : .61);
  context.fillRect(-1, -1, 2, 2);
  context.restore();

  holeArc(context, x * wave, y * wave, 0, 0, holeTurn, spectrum, 14.2, flash * .44);
  holeArc(context, x * wave, y * wave, 0, 3.87, 4.96, "#e5f5ff", 3.6, flash * .78);
  holeArc(context, x * wave, y * wave, 0, .31, 1.12, "#ffe5c5", 2.9, flash * .64);
  holeArc(context, x * wave, y * wave, 0, 3.38, 6.14, spectrum, 1.2 + 2.4 * fade, impulse * .96);
  holeArc(context, x * wave, y * wave, 0, .23, 2.81, spectrum, .9 + 1.7 * fade, impulse * .81);
  holeArc(context, x * (wave + .095), y * (wave + .095), 0, 3.52, 5.91, spectrum, 1.24, impulse * .62);

  context.beginPath();
  const shards = Math.min(32, seeds.length);
  for (let index = 0; index < shards; index++) {
    const { a, b, c, d } = seeds[index];
    const bearing = index * holeTurn / shards + a * .25 + (c - .5) * .31 * travel;
    const cosine = Math.cos(bearing);
    const sine = Math.sin(bearing);
    const distance = 1 + travel * (.24 + b * .54);
    const px = cosine * x * distance;
    const py = sine * y * distance - d * y * .12 * travel;
    const length = (6 + c * 15) * (1 - travel * .64);
    const tx = -sine * length;
    const ty = cosine * length * .75;
    context.moveTo(px - tx, py - ty);
    context.quadraticCurveTo(px + cosine * (4 + b * 7), py + sine * (4 + b * 7), px + tx, py + ty);
  }
  context.strokeStyle = spectrum;
  context.lineWidth = .94 + 1.26 * fade;
  context.globalAlpha = fade * .93;
  context.stroke();
  context.restore();
}

export function paintBlackHole(context, scene, progress, clock = progress, cue = {}) {
  const { radius, dark, linkWidth, linkHeight, growthRoom = 1 } = scene;
  const growth = cue.growth ?? 0;
  const pop = cue.pop ?? -1;
  const popping = pop >= 0;
  const rupture = holeEase(pop, .055, .40);
  const recoil = .12 * Math.sin(Math.PI * holeEase(pop, 0, .20));
  const sizeGrowth = (popping ? 1 + recoil : growth) * growthRoom;
  const spin = cue.spin ?? clock * .68;
  const visible = holeEase(progress, .012, .41) * (1 - rupture);
  const shadow = holeEase(progress, .045, .78) * (1 - rupture);
  const tension = cue.tension ?? 0;
  const labelScale = cue.labelScale ?? (1 + .46 * growth);
  const lensX = Math.max(radius * .70, linkWidth * .60 + 13) * (1 + .72 * sizeGrowth) * (1 - .035 * tension);
  const lensY = Math.max(radius * .33, linkHeight * 1.19) * (1 + .91 * sizeGrowth) * (1 - .11 * tension);
  if (visible <= 0) {
    if (popping) holeLensPop(context, lensX, lensY, pop, dark, scene.seeds);
    return 0;
  }

  const ignition = holeEase(progress, .20, .41) * (1 - holeEase(progress, .55, .86));
  const build = .68 + .32 * holeEase(progress, .02, .72);
  const textX = linkWidth * .5 + 2;
  const textY = linkHeight * .5 + 2;
  const shadowScale = (.83 + .17 * holeEase(progress, .045, .53)) * (1 - rupture * .31);
  const rimX = Math.max(radius * .62, textX + 15);
  const horizonX = rimX * shadowScale * (1 + .82 * sizeGrowth);
  const horizonY = Math.max(rimX * .53, textY * 1.84 + textX * Math.abs(holeSine))
    * shadowScale * (1 + .65 * sizeGrowth);
  const diskX = Math.max(radius * (1.04 + .78 * sizeGrowth), horizonX * 1.28) * (build + ignition * .04) * (1 - .04 * tension);
  const diskY = horizonY * (.62 + ignition * .053) * build * (1 - .16 * tension);
  const diskDrop = horizonY * .26;
  const fontSize = Math.max(8, Math.min(11, radius * .079));
  const phase = spin * 16;
  const flow = {
    innerX: horizonX * 1.045, innerY: horizonY * 1.065,
    reachX: Math.min(radius * (1.59 + 1.10 * sizeGrowth), diskX * 1.37) - horizonX,
    reachY: horizonY * .53 * build,
    drop: diskDrop, spin,
    aimX: cue.aimX ?? 0, aimY: cue.aimY ?? 0,
    labelX: linkWidth * .55 * labelScale, labelY: linkHeight * .60 * labelScale + 7,
    detail: 104 + Math.round(30 * growth - 62 * rupture - 42 * tension),
  };
  const point = { x: 0, y: 0, depth: 0 };
  const streams = visible >= .02 ? projectHoleStream(scene, flow, point) : undefined;

  context.save();
  context.lineCap = "round";
  context.rotate(holeTilt);
  context.globalAlpha = visible * (dark ? .71 : .48);
  holeGlow(context, diskX * (1.30 + .14 * sizeGrowth), horizonY * 1.94, dark);
  const spectrum = holeSpectrum(context, diskX * 1.13, dark);
  const rim = holeThermalRim(context, diskX * 1.11, dark);

  // The far disk and its lensed image are partially occluded by the same shadow.
  holeDiskSurface(context, diskX * 1.06, -diskY * .82, diskDrop, phase + 2, spectrum, null,
    visible * (dark ? .51 : .37));
  holeStream(context, scene, flow, visible, false, fontSize, point, streams);
  holeLensedCrescent(context, horizonX, horizonY, spin, spectrum, rim, shadow, dark);
  holeShadow(context, horizonX, horizonY, shadow);

  holeCaptureFilaments(context, flow, horizonX, horizonY, spectrum, shadow, growth);
  holePhotonRing(context, horizonX, horizonY, rim, shadow, flow);
  holeDiskSurface(context, diskX, diskY, diskDrop, phase, spectrum, rim,
    visible * (dark ? .87 : .67));
  holeDiskReflection(context, diskX * .94, diskY * 1.08, diskDrop, flow, visible, rim, dark);
  holeStream(context, scene, flow, visible, true, fontSize, point, streams);
  const film = visible * holeEase(growth, .018, .59) * (1 - holeEase(pop, 0, .24));
  if (film > .014) {
    const breath = Math.sin(clock * 2.4) * (.009 + .005 * growth);
    const glassTension = holeEase(growth, .77, 1);
    const glassX = lensX * (1 + breath);
    const glassY = lensY * (1 - breath * 1.4);
    holeLens(context, glassX, glassY, clock, film, dark, lensSpectrum(context, glassX, glassY, dark), glassTension);
  }
  context.restore();
  if (popping) holeLensPop(context, lensX, lensY, pop, dark, scene.seeds);
  return holeLabelContrast(horizonX, horizonY, textX * labelScale, textY * labelScale, shadow);
}
