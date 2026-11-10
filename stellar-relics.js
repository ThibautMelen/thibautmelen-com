const letterWidth = 6;
const lineHeight = 8;
const mono = "600 10px ui-monospace, Menlo, monospace";
const dust = ".:;~+x";
const cadence = 5.08;
const relics = [
  {
    // Ringed planet with a shaded limb and an inclined equator.
    ink: 2, accent: 13, width: 87, origin: [.17, .48],
    rows: [
      "       .-==-.",
      "     .+x####x+.",
      "   _/xx#===##xx\\_.",
      " .-~==+x#%##x+==~-.",
      "   \\_ -==++== _/",
      "     \\_::::_/",
      "       `--'",
    ],
  },
  {
    // Survey satellite with gridded panels, a radio mast, and a dish.
    ink: 13, accent: 3, width: 82, origin: [.86, .34],
    rows: [
      "          +",
      "          |    .",
      "  .====. /#\\ .====.",
      "  |#:#:|=[O]=|:#:#|",
      "  \\====/ \\#/ \\====/",
      "         / \\",
      "        /___\\",
    ],
  },
  {
    // A dense comet head with two offset trails.
    ink: 3, accent: 11, width: 79, origin: [.77, .83],
    rows: [
      "                .",
      "            .:/x#\\",
      "  .  ..:-~~=x%@@#|",
      "      .:-=+x#%#x/",
      "   . .::~~=+xx-'",
      "          .:.",
    ],
  },
  {
    // Uneven facets and pockets of shadow on an asteroid.
    ink: 14, accent: 12, width: 61, origin: [.13, .81],
    rows: [
      "     _.--._",
      "   _/x==###\\.",
      "  /xx+..:+##\\",
      " |#x: .:=x%#|",
      " \\%x=++#%xx/",
      "  `+##=++-'",
      "    `---'",
    ],
  },
  {
    // Star chart with two linked branches and an outlying beacon.
    ink: 13, accent: 3, width: 73, origin: [.63, .19],
    rows: [
      "             +",
      "           . :",
      "    *..-..+  :  .",
      "   .       \\ +",
      "  +         \\:",
      "   \\        *",
      "    +",
    ],
  },
];

function smooth(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

export function prepareStellarRelics({ width, height, sink, palette, dark, seeds }) {
  const narrow = width < 600;
  const routes = relics.map((relic, index) => {
    const { a, b, c, d } = seeds[index * 23];
    const columns = Math.max(...relic.rows.map(row => row.length));
    const left = -columns * letterWidth / 2;
    const top = -(relic.rows.length - 1) * lineHeight / 2;
    const splinters = [];
    let glyphIndex = 0;
    const rows = relic.rows.map((row, line) => {
      const y = top + line * lineHeight;
      for (let column = 0; column < row.length; column++) {
        const glyph = row[column];
        if (glyph === " " || glyphIndex++ % 3 !== 0) continue;
        const seed = seeds[(index * 31 + glyphIndex) % seeds.length];
        splinters.push({
          glyph, x: left + column * letterWidth, y,
          scatterX: 12 + seed.a * 29, scatterY: (seed.b - .5) * 41,
          phase: seed.c * Math.PI * 2, mark: dust[Math.floor(seed.d * dust.length)],
        });
      }
      return { text: row, x: left, y };
    });
    const x = (relic.origin[0] + (a - .5) * .065) * width;
    const y = (relic.origin[1] + (b - .5) * .08) * height;
    return {
      rows, splinters, x: x - sink.x, y: y - sink.y,
      ink: palette[relic.ink], accent: palette[relic.accent],
      scale: relic.width * (narrow ? .62 : 1) / (columns * letterWidth),
      lifespan: (narrow ? 2.57 : 3.06) + a * .33,
      launch: .15 + index * .91, twist: 4.3 + c * 1.14,
      angle: (d - .5) * .50, phase: c * Math.PI * 2,
    };
  });
  return { sink, routes, dark, point: { x: 0, y: 0 } };
}

function followSpiral(sink, route, age, point) {
  const pull = age ** 1.29;
  const angle = route.twist * pull ** 1.63;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const distance = (1 - pull) ** 1.13;
  point.x = sink.x + (route.x * cosine - route.y * sine) * distance;
  point.y = sink.y + (route.x * sine + route.y * cosine) * distance * (1 - pull * .49);
}

export function paintStellarRelics(context, scene, progress, clock, draw = 0) {
  if (progress <= 0) return;
  const { sink, routes, dark, point } = scene;
  const gravity = smooth(progress);
  context.save();
  context.font = mono;
  context.textAlign = "left";
  context.textBaseline = "middle";

  for (const route of routes) {
    if (clock < route.launch) continue;
    const orbit = ((clock - route.launch) % cadence) / route.lifespan;
    if (orbit >= 1) continue;
    const age = orbit + (1 - orbit) * draw;
    const opacity = gravity * smooth(age / .16) * (1 - smooth((age - .82) / .18)) * (dark ? .88 : .78);
    if (opacity < .014) continue;
    const split = smooth((age - .52) / .32);
    const angle = route.angle + Math.sin(age * 4.1 + route.phase) * .19 + split * .72;
    const size = route.scale * (.9 + Math.sin(age * Math.PI) * .17 - split * .44);

    context.fillStyle = route.accent;
    if (age > .14) {
      for (let echo = 2; echo > 0; echo--) {
        followSpiral(sink, route, age - echo * .035, point);
        context.globalAlpha = opacity * (.22 - echo * .05);
        context.fillText(echo === 1 ? "~" : ":", point.x, point.y);
      }
    }
    followSpiral(sink, route, age, point);
    context.save();
    context.translate(point.x, point.y);
    context.rotate(angle);
    context.scale(size * (1 + split * .38), size * (1 - split * .22));

    context.globalAlpha = opacity * (1 - split);
    for (let row = 0; row < route.rows.length; row++) {
      const line = route.rows[row];
      context.fillStyle = row < 2 || row === 3 ? route.accent : route.ink;
      context.fillText(line.text, line.x, line.y);
    }
    if (split > .02) {
      const dx = sink.x - point.x;
      const dy = sink.y - point.y;
      const distance = Math.max(1, Math.hypot(dx, dy));
      const cosine = Math.cos(angle);
      const sine = Math.sin(angle);
      const inwardX = (dx * cosine + dy * sine) / distance;
      const inwardY = (dy * cosine - dx * sine) / distance;
      context.fillStyle = route.accent;
      context.globalAlpha = opacity * Math.min(1, split * 1.65);
      for (const { glyph, x, y, scatterX, scatterY, phase, mark } of route.splinters) {
        const shear = scatterY + Math.sin(age * 16 + phase) * 10;
        context.fillText(split < .56 ? glyph : mark,
          x + split * (inwardX * scatterX - inwardY * shear),
          y + split * (inwardY * scatterX + inwardX * shear));
      }
    }
    context.restore();
  }

  context.restore();
}
