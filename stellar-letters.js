const native = 0;
const carried = 1;
const lifted = 2;
const highlightNames = ["", "stellar-letter-carried", "stellar-letter-lifted"];
const flecks = ".:;~+x";
const goldenAngle = Math.PI * (3 - Math.sqrt(5));
const firstLaunch = .60;
const lastLaunch = 9.6;
const captureEnd = 11.68;
const clamp = value => Math.max(0, Math.min(1, value));

function ease(value) {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

function shadeSource(groups, route, shade) {
  if (route.shade === shade) return;
  const { range } = route.letter;
  groups[route.shade]?.delete(range);
  route.shade = shade;
  groups[shade]?.add(range);
}

function syncHighlights(scene) {
  for (let shade = 1; shade < scene.groups.length; shade++) {
    const name = highlightNames[shade];
    const group = scene.groups[shade];
    if (group.size && scene.registry.get(name) !== group) scene.registry.set(name, group);
  }
}

export function clearStellarLetters(scene) {
  if (!scene) return;
  for (let shade = 1; shade < scene.groups.length; shade++) {
    const name = highlightNames[shade];
    const group = scene.groups[shade];
    if (scene.registry.get(name) === group) scene.registry.delete(name);
    group.clear();
  }
  for (const route of scene.routes) route.shade = native;
}

function pullAt(seconds) {
  return .34 * ease((seconds - .04) / 1.45) + .66 * clamp(seconds / 10.4) ** .87;
}

function pullBlockAt(block, seconds, pull = pullAt(seconds)) {
  return pull * ease((seconds - block.arrival) / .78);
}

function prepareBlock(letters, sink, maxReach, index, arrivalAt) {
  let x = 0;
  let y = 0;
  for (const letter of letters) {
    x += letter.x;
    y += letter.y;
  }
  x /= letters.length;
  y /= letters.length;
  const distance = Math.hypot(sink.x - x, sink.y - y);
  const nx = (sink.x - x) / Math.max(1, distance);
  const ny = (sink.y - y) / Math.max(1, distance);
  const near = 1 - ease(distance / 190);
  const reach = Math.min(maxReach, distance * (.39 + .17 * near));
  const shear = index % 2 ? .047 : -.047;
  const along = -.15 - .14 * near;
  const across = .019 - .125 * near;
  // Express the squeeze and shear in the block's direction toward the core.
  const a = along * nx * nx + across * ny * ny - shear * nx * ny;
  const b = (along - across) * nx * ny - shear * ny * ny;
  const c = (along - across) * nx * ny + shear * nx * nx;
  const d = along * ny * ny + across * nx * nx + shear * nx * ny;
  return {
    a, b, c, d, reach, tx: nx * reach - a * x - c * y, ty: ny * reach - b * x - d * y,
    arrival: arrivalAt(x, y), routes: [],
  };
}

export function prepareStellarLetters({ letters, width, sink, tints, dark, gravity }) {
  const routes = [];
  const blocks = [];
  const fragments = [];
  const registry = globalThis.CSS?.highlights;
  const scene = { routes, blocks, fragments, flights: [], sink, dark, registry, point: { x: 0, y: 0 }, groups: [] };
  if (!letters.length || !registry || typeof globalThis.Highlight !== "function") return scene;
  scene.groups = [null, new Highlight(), new Highlight()];

  const sourceBlocks = new Map();
  for (const letter of letters) {
    const block = sourceBlocks.get(letter.block);
    if (block) block.push(letter);
    else sourceBlocks.set(letter.block, [letter]);
  }
  const { onset, duration, origin, span } = gravity;
  const arrivalAt = (x, y) => onset + duration * clamp((Math.hypot(x - sink.x, (y - sink.y) / .64) - origin) / span);
  const candidates = [];
  const compact = width < 600;
  for (const blockLetters of sourceBlocks.values()) {
    const block = prepareBlock(blockLetters, sink, compact ? 86 : 156, blocks.length, arrivalAt);
    blocks.push(block);
    for (let index = blockLetters.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1));
      [blockLetters[index], blockLetters[other]] = [blockLetters[other], blockLetters[index]];
    }
    const bearing = Math.random() * Math.PI * 2;
    for (let index = 0; index < blockLetters.length; index++) {
      const letter = blockLetters[index];
      const arrival = arrivalAt(letter.x, letter.y);
      const beat = (index + Math.random() * .72) / blockLetters.length;
      candidates.push({
        block, letter, arrival,
        beat: .76 * beat + .24 * (arrival - onset) / duration,
        bearing: bearing + index * goldenAngle + (Math.random() - .5) * .56,
      });
    }
  }
  // Stagger across blocks, with the advancing field reaching nearby letters first.
  candidates.sort((a, b) => a.beat - b.beat);
  const spread = compact ? 53 : 96;
  const lastIndex = Math.max(1, candidates.length - 1);
  const fragmentStride = Math.max(1, Math.ceil(candidates.length / (compact ? 24 : 40)));
  for (let index = 0; index < candidates.length; index++) {
    const { block, letter, arrival, bearing } = candidates[index];
    const jitter = index > 0 && index < lastIndex ? Math.random() * .72 : 0;
    const beat = ((index + jitter) / lastIndex) ** .80;
    const launch = Math.max(firstLaunch, arrival + .10);
    const delay = launch + (lastLaunch - launch) * beat;
    const reach = 12 + spread * (.28 + .72 * Math.random()) + letter.size * .30;
    const tint = tints[Math.floor(Math.random() * tints.length)];
    const route = {
      block, letter, delay, shade: native,
      launchPull: pullBlockAt(block, delay),
      driftX: block.a * letter.x + block.c * letter.y + block.tx,
      driftY: block.b * letter.x + block.d * letter.y + block.ty,
      duration: Math.min(captureEnd - delay, 1.66 + Math.random() * .76),
      returnDelay: (index * 7 % 19) * (.30 / 18),
      kickX: Math.cos(bearing) * reach,
      kickY: Math.sin(bearing) * reach,
      dx: letter.x - sink.x,
      dy: letter.y - sink.y,
      capture: .19 + Math.random() * .12,
      turn: 3.25 + Math.random() * 1.84,
      lean: (Math.random() - .5) * 3.6,
      tint,
      fleck: index % 6 === 0 ? flecks[Math.floor(Math.random() * flecks.length)] : "",
    };
    routes.push(route);
    block.routes.push(route);
    if (index % fragmentStride === 0) {
      const angle = bearing + index * goldenAngle;
      const radius = (compact ? 164 : 306) * (.35 + .65 * Math.random());
      fragments.push({
        tint, glyph: letter.glyph,
        dx: Math.cos(angle) * radius,
        dy: Math.sin(angle) * radius * .78,
        delay: Math.random() * .24,
      });
    }
  }
  return scene;
}

function flightPoint(route, age, currentPull, point) {
  // The handoff follows the moving block in either direction until the glyph has lifted clear.
  const originPull = currentPull + (route.launchPull - currentPull) * ease(age / .16);
  // Start the orbit from the scattered position, with the same direction of travel.
  const burst = Math.sin(Math.PI / 2 * clamp(age / route.capture));
  const pull = clamp((age - route.capture) / (1 - route.capture)) ** 1.18;
  const angle = route.turn * pull ** .92;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const distance = (1 - pull) ** 1.28;
  const dx = route.dx + originPull * route.driftX + burst * route.kickX;
  const dy = route.dy + originPull * route.driftY + burst * route.kickY;
  const x = (dx * cosine - dy * sine) * distance;
  const y = (dx * sine + dy * cosine) * distance * (1 - pull * .53);
  point.x = route.letter.x + x - route.dx;
  point.y = route.letter.y + y - route.dy;
}

function deformType(context, block, pull, tx, ty) {
  context.transform(1 + block.a * pull, block.b * pull, block.c * pull, 1 + block.d * pull, tx, ty);
}

function paintAttached(context, scene, { age: seconds, restore }) {
  const { blocks, groups, flights } = scene;
  const commonPull = pullAt(seconds);
  const returning = restore * 1.30;
  flights.length = 0;
  for (const block of blocks) {
    const pull = pullBlockAt(block, seconds, commonPull) * (1 - restore);
    block.pull = pull;
    const displaced = pull * block.reach > .55;
    let drawing = false;
    let font;
    let fill;
    let stroke;
    let strokeInk;
    for (const route of block.routes) {
      const returnAge = clamp(returning - route.returnDelay);
      const age = clamp((seconds - route.delay) / route.duration) * (1 - returnAge);
      if (age > 0) {
        shadeSource(groups, route, lifted);
        if (age < 1) {
          route.flightAge = age;
          flights.push(route);
        }
        continue;
      }
      shadeSource(groups, route, displaced ? carried : native);
      if (!displaced) continue;
      if (!drawing) {
        context.save();
        deformType(context, block, pull, block.tx * pull, block.ty * pull);
        drawing = true;
      }
      const { letter } = route;
      const ink = letter.fill || letter.ink;
      if (font !== letter.font) context.font = font = letter.font;
      if (fill !== ink) context.fillStyle = fill = ink;
      context.fillText(letter.glyph, letter.x, letter.y);
      if (letter.stroke > 0) {
        const ink = letter.strokeInk || letter.ink;
        if (stroke !== letter.stroke) context.lineWidth = stroke = letter.stroke;
        if (strokeInk !== ink) context.strokeStyle = strokeInk = ink;
        context.strokeText(letter.glyph, letter.x, letter.y);
      }
    }
    if (drawing) context.restore();
  }
}

function paintFragments(context, scene, pop, progress) {
  if (pop <= 0 || pop >= 1) return;
  const { fragments, sink, dark } = scene;
  context.font = "10px ui-monospace, Menlo, monospace";
  for (const fragment of fragments) {
    const age = clamp((pop - fragment.delay) / (1 - fragment.delay));
    if (!age) continue;
    const spread = 1 - (1 - age) ** 2.4;
    context.fillStyle = fragment.tint;
    context.globalAlpha = progress * (dark ? .73 : .59) * ease(age / .14) * (1 - ease((age - .3) / .7));
    context.fillText(fragment.glyph, sink.x + fragment.dx * spread, sink.y + fragment.dy * spread);
  }
}

export function paintStellarLetters(context, scene, progress, cue) {
  const { routes, flights, sink, dark, point } = scene;
  if (!routes.length || !cue) return;
  context.save();
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.globalAlpha = 1;
  paintAttached(context, scene, cue);
  for (const route of flights) {
    const { flightAge: age, block: { pull } } = route;
    const opacity = 1 - ease((age - .80) / .20);
    if (opacity < .025) continue;

    const { letter, tint, fleck } = route;
    flightPoint(route, age, pull, point);
    const { x, y } = point;

    if (fleck && age > .25 && age < .88) {
      flightPoint(route, age - .065, pull, point);
      context.font = "10px ui-monospace, Menlo, monospace";
      context.fillStyle = tint;
      context.globalAlpha = opacity * (dark ? .44 : .36);
      context.fillText(fleck, point.x, point.y);
    }

    const chroma = ease((age - .12) / .26);
    const tilt = route.lean * ease(age / .44);
    const stretch = ease((age - .47) / .53);
    const scale = 1 - .62 * stretch;
    const inward = Math.atan2(sink.y - y, sink.x - x);
    context.save();
    context.translate(x, y);
    context.rotate(inward);
    context.scale(scale * (1 + .86 * stretch), scale * (1 - .46 * stretch));
    context.rotate(tilt - inward);
    const carriedShape = pull * (1 - ease(age / .16));
    if (carriedShape) deformType(context, route.block, carriedShape, 0, 0);
    context.font = letter.font;
    if (chroma < 1) {
      context.fillStyle = letter.fill || letter.ink;
      context.globalAlpha = opacity * (1 - chroma);
      context.fillText(letter.glyph, 0, 0);
      if (letter.stroke > 0) {
        context.lineWidth = letter.stroke;
        context.strokeStyle = letter.strokeInk || letter.ink;
        context.strokeText(letter.glyph, 0, 0);
      }
    }
    if (chroma > 0) {
      context.fillStyle = tint;
      context.globalAlpha = opacity * chroma;
      context.fillText(letter.glyph, 0, 0);
    }
    context.restore();
  }
  paintFragments(context, scene, cue.pop, progress);
  context.restore();
  syncHighlights(scene);
}
