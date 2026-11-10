const highlightNames = ["", "stellar-letter-faded", "stellar-letter-lifted"];
const flecks = ".:;~+x";
const clamp = value => Math.max(0, Math.min(1, value));

function ease(value) {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

function makeHighlights() {
  const registry = globalThis.CSS?.highlights;
  if (!registry || typeof globalThis.Highlight !== "function") return null;
  return { registry, groups: [null, new Highlight(), new Highlight()] };
}

function shadeSource(scene, lane, letter, shade) {
  const highlights = scene.highlights;
  if (!highlights) return;
  const next = shade && letter?.range ? letter : null;
  const previous = lane.shaded;
  if (previous === next && lane.shade === shade) return;
  if (previous) {
    highlights.groups[lane.shade].delete(previous.range);
    if (previous !== next && previous.block) {
      const group = scene.shadedBlocks.get(previous.block);
      group.delete(previous);
      if (!group.size) scene.shadedBlocks.delete(previous.block);
    }
  }
  lane.shaded = null;
  lane.shade = 0;
  if (!next) return;

  if (next.block && previous !== next) {
    const block = scene.shadedBlocks.get(next.block);
    const neighbor = block?.values().next().value;
    // Keep holes sparse, including text runs split across inline spans.
    if (block?.size >= 2 || (neighbor
      && Math.abs(neighbor.x - next.x) < next.size * 1.1
      && Math.abs(neighbor.y - next.y) < next.size * .7)) return;
    if (block) block.add(next);
    else scene.shadedBlocks.set(next.block, new Set([next]));
  }
  lane.shaded = next;
  lane.shade = shade;
  const group = highlights.groups[shade];
  group.add(next.range);
  if (highlights.registry.get(highlightNames[shade]) !== group) {
    highlights.registry.set(highlightNames[shade], group);
  }
}

export function clearStellarLetters(scene) {
  const highlights = scene?.highlights;
  if (!highlights) return;
  for (let shade = 1; shade < highlightNames.length; shade++) {
    const name = highlightNames[shade];
    const group = highlights.groups[shade];
    if (highlights.registry.get(name) === group) highlights.registry.delete(name);
    group.clear();
  }
  scene.shadedBlocks.clear();
  for (const lane of scene.lanes) {
    lane.shaded = null;
    lane.shade = 0;
  }
}

export function prepareStellarLetters({ letters, width, sink, palette, dark }) {
  const pool = [...letters];
  for (let index = pool.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [pool[index], pool[other]] = [pool[other], pool[index]];
  }
  const count = Math.min(width < 600 ? 7 : 11, Math.ceil(pool.length / 2));
  const lanes = Array.from({ length: count }, (_, index) => ({
    delay: .05 + index * .09 + Math.random() * .23,
    routes: [],
    period: 0,
    shaded: null,
    shade: 0,
  }));
  for (let index = 0; index < pool.length; index++) {
    const letter = pool[index];
    const lane = lanes[index % count];
    const duration = 1.12 + Math.random() * .93;
    const dx = letter.x - sink.x;
    const dy = letter.y - sink.y;
    const radius = Math.max(1, Math.hypot(dx, dy));
    const slip = (Math.random() - .5) * 27;
    lane.routes.push({
      letter, dx, dy, duration,
      start: lane.period,
      end: lane.period + duration,
      turn: 3.55 + Math.random() * 2.38,
      lean: (Math.random() - .5) * 1.5,
      slipX: (-dx * .045 - dy * slip / radius),
      slipY: (-dy * .045 + dx * slip / radius),
      tint: palette[2 + Math.floor(Math.random() * 13)],
      fleck: flecks[Math.floor(Math.random() * flecks.length)],
    });
    lane.period += duration + .27 + Math.random() * .57;
  }
  return { lanes, dark, highlights: makeHighlights(), shadedBlocks: new Map(), point: { x: 0, y: 0 } };
}

function flightPoint(route, age, strength, point) {
  const pull = clamp((age - .038) / .962) ** 1.32;
  const angle = route.turn * pull ** 1.58;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const distance = (1 - pull) ** 1.19;
  const kick = Math.sin(Math.PI * clamp(age / .27));
  const x = (route.dx * cosine - route.dy * sine) * distance + kick * route.slipX;
  const y = (route.dx * sine + route.dy * cosine) * distance * (1 - pull * .48) + kick * route.slipY;
  // As the field releases, collapse each flight back onto its original glyph.
  point.x = route.letter.x + (x - route.dx) * strength;
  point.y = route.letter.y + (y - route.dy) * strength;
}

export function paintStellarLetters(context, scene, progress, clock) {
  const { lanes, dark, point } = scene;
  const strength = ease(progress / .57);
  context.save();
  context.textAlign = "center";
  context.textBaseline = "middle";
  for (const lane of lanes) {
    const elapsed = clock >= lane.delay ? (clock - lane.delay) % lane.period : -1;
    const route = elapsed >= 0 && lane.routes.find(item => elapsed >= item.start && elapsed < item.end);
    if (!route || strength <= 0) {
      shadeSource(scene, lane, null, 0);
      continue;
    }
    const { letter, tint } = route;
    const age = (elapsed - route.start) / route.duration;
    const lift = strength * ease((age - .04) / .15) * (1 - ease((age - .66) / .22));
    shadeSource(scene, lane, letter, lift >= .72 ? 2 : lift >= .21 ? 1 : 0);

    const opacity = strength * ease((age + .035) / .17) * (1 - ease((age - .76) / .24));
    const chroma = ease((age - .12) / .30);
    const tilt = route.lean * ease(age / .65) * strength;
    const scale = 1 - .60 * ease((age - .32) / .65) * strength;
    if (age > .16 && age < .77) {
      flightPoint(route, age - .07, strength, point);
      context.font = `${Math.max(8, letter.size * .57)}px ui-monospace, Menlo, monospace`;
      context.fillStyle = tint;
      context.globalAlpha = opacity * .43 * (dark ? 1 : .84);
      context.fillText(route.fleck, point.x, point.y);
    }

    flightPoint(route, age, strength, point);
    context.save();
    context.translate(point.x, point.y);
    context.rotate(tilt);
    context.scale(scale * (1 + .18 * chroma), scale * (1 - .10 * chroma));
    context.font = letter.font;
    if (chroma < 1) {
      context.fillStyle = letter.ink;
      context.globalAlpha = opacity * (1 - chroma);
      context.fillText(letter.glyph, 0, 0);
    }
    if (chroma > 0) {
      context.fillStyle = tint;
      context.globalAlpha = opacity * chroma * (dark ? 1 : .91);
      context.fillText(letter.glyph, 0, 0);
    }
    context.restore();
  }
  context.restore();
}
