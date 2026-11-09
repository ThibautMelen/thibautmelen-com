const novaTau = 2 * Math.PI;
const novaClamp = (value) => Math.max(0, Math.min(1, value));
const novaEase = (value) => value * value * (3 - 2 * value);
const novaOut = (value) => 1 - (1 - value) ** 2;
const novaSigns = ".:+*x";
const novaRim = ".-~+:";
const novaFragments = ".;:/\\+*x#";

function novaFocus(context, scene, progress, size) {
  const {radius, palette, seeds, glyphs} = scene;
  const pull = novaEase(novaClamp(progress / .228));
  const spin = .64 * pull ** 2;
  const cosine = Math.cos(spin);
  const sine = Math.sin(spin);
  const spread = 1 - .84 * pull;
  const release = 1 - novaEase(novaClamp((progress - .212) / .09));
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
  for (let index = 0; index < Math.min(27, seeds.length); index++) {
    const seed = seeds[index];
    const theta = seed.a * novaTau + spin;
    const distance = radius * (.38 + seed.b * .68) * (1 - .82 * pull);
    context.globalAlpha = feed * (.27 + seed.d * .52);
    context.fillStyle = palette[3 + Math.floor(seed.c * 10)];
    context.fillText(index % 3 ? "." : "+", Math.cos(theta) * distance, Math.sin(theta) * distance * .84);
  }
}

function novaCore(context, scene, progress, size) {
  const {radius, palette, dark, seeds} = scene;
  const impulse = novaClamp((progress - .17) / .063) * (1 - novaEase(novaClamp((progress - .234) / .27)));
  if (impulse <= 0) return;

  const spread = radius * (.105 + .27 * novaOut(novaClamp((progress - .22) / .22)));
  const glow = context.createRadialGradient(0, 0, 0, 0, 0, spread);
  glow.addColorStop(0, dark ? "#fff1cf" : "#ffcd71");
  glow.addColorStop(.38, dark ? "#ff9c9860" : "#d74b7770");
  glow.addColorStop(1, "#c07eff00");
  context.globalAlpha = impulse * (dark ? .67 : .64);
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

  context.font = `700 ${size * 1.78}px ui-monospace, monospace`;
  context.globalAlpha = impulse;
  context.fillStyle = dark ? "#fff4d9" : "#a94515";
  context.fillText("*", 0, 0);
}

function novaShock(context, scene, progress, size, second) {
  const start = second ? .342 : .214;
  const age = (progress - start) / (second ? .61 : .64);
  if (age <= 0 || age >= 1) return;

  const {radius, palette, dark, seeds} = scene;
  const fade = novaEase(novaClamp(age / .11)) * (1 - age) ** .92;
  const distance = radius * (.12 + novaOut(age) * (second ? 1.11 : 1.24));
  const count = second ? 85 : 105;
  const slope = second ? -.19 : .26;
  const tiltX = Math.cos(slope);
  const tiltY = Math.sin(slope);
  context.font = `${second ? 500 : 700} ${size * (second ? .92 : 1.08)}px ui-monospace, monospace`;

  for (let index = 0; index < count; index++) {
    const seed = seeds[(index + (second ? 61 : 0)) % seeds.length];
    const theta = (index + .58 * seed.a) / count * novaTau;
    const filament = .61 + .39 * Math.cos(theta * 3 + (second ? 3.1 : 0)) ** 2;
    if (seed.d > filament) continue;
    const uneven = 1 + .048 * Math.sin(theta * 5 + age * 7) + .064 * (seed.b - .5);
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
      const age = (progress - .211 - seed.c * .101) / (.54 + seed.d * .24);
      if (age <= 0 || age >= 1) continue;
      const theta = seed.a * novaTau;
      const trail = .18 * Math.sin(theta * 3 + .5) * age;
      const distance = radius * (.07 + (.42 + seed.b * .91) * novaOut(age));
      const x = Math.cos(theta + trail) * distance;
      const y = Math.sin(theta + trail) * distance * (.74 + seed.c * .17);
      const hue = 2 + Math.floor(seed.a * 12 + seed.d);
      const fade = novaEase(novaClamp(age / .095)) * (1 - age) ** (layer ? .88 : 1.45);
      const opacity = novaClamp(fade * (.48 + .51 * seed.d) * (dark ? 1.09 : 1.34));
      context.globalAlpha = opacity;
      context.fillStyle = palette[hue];
      context.fillText(novaFragments[Math.floor(seed.c * novaFragments.length)], x, y);
      if (layer && seed.b > .61 && age < .72) {
        context.globalAlpha = opacity * .37;
        context.fillText(".", x * .86, y * .86);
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
  if (progress < .302) novaFocus(context, scene, progress, size);
  if (progress > .211) {
    novaEjecta(context, scene, progress, size);
    novaShock(context, scene, progress, size, false);
    novaShock(context, scene, progress, size, true);
  }
  novaCore(context, scene, progress, size);
  context.restore();
}

const holeTurn = Math.PI * 2;
const holeTilt = -.25;
const holeMarks = "...::;~~-=+*x%";
const holeCool = [2, 3, 4, 13, 14];
const holeWarm = [8, 9, 10, 11, 12];

function holeEase(progress, start, end) {
  const t = Math.max(0, Math.min(1, (progress - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

function holeGlow(context, xRadius, yRadius, dark) {
  context.save();
  context.scale(xRadius, yRadius);
  const gradient = context.createRadialGradient(-.14, -.08, .04, 0, 0, 1);
  gradient.addColorStop(0, dark ? "#9d66e960" : "#6357d144");
  gradient.addColorStop(.55, dark ? "#685de54d" : "#6b54c92f");
  gradient.addColorStop(.81, dark ? "#3d8eff26" : "#347bb817");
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

function holeSpectrum(context, width, dark) {
  // Stronger blue-white emission on the approaching side, softer amber and rose on the far side.
  const spectrum = context.createLinearGradient(-width, 0, width, 0);
  spectrum.addColorStop(0, dark ? "#657bff" : "#4052a8");
  spectrum.addColorStop(.17, dark ? "#63dfff" : "#007dae");
  spectrum.addColorStop(.29, dark ? "#ecfaff" : "#7b9aef");
  spectrum.addColorStop(.47, dark ? "#a491fc" : "#7853c1");
  spectrum.addColorStop(.64, dark ? "#ffe9bc" : "#b86523");
  spectrum.addColorStop(.82, dark ? "#ff9f91" : "#b74753");
  spectrum.addColorStop(1, dark ? "#b276ec" : "#7a488e");
  return spectrum;
}

function holeStream(context, scene, progress, opacity, front, diskX, diskY, diskDrop, fontSize) {
  const { palette, seeds, linkWidth, linkHeight, radius } = scene;
  const cosine = Math.cos(holeTilt);
  const sine = Math.sin(holeTilt);
  context.font = `${front ? 700 : 500} ${fontSize * (front ? 1 : .84)}px ui-monospace, Menlo, monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";

  for (const { a, b, c, d } of seeds) {
    const age = (progress - b * .31) / (.59 + c * .18);
    if (age <= 0 || age >= 1) continue;
    const pull = age ** 1.67;
    const angle = a * holeTurn + 3.8 * age + pull * (1.8 + c * .65);
    const direction = Math.sin(angle);
    if ((direction >= 0) !== front) continue;
    const orbit = (1.02 + .31 * c) * (1 - pull) + (.45 + .20 * d) * pull;
    const scatter = (d - .5) * radius * .29 * (1 - pull);
    const x = Math.cos(angle) * diskX * orbit;
    const y = direction * diskY * orbit + scatter + diskDrop;
    // Foreground fragments can cross the shadow, with the label's text band kept clear.
    if (front && Math.abs(x * cosine - y * sine) < linkWidth * .54
      && Math.abs(x * sine + y * cosine) < linkHeight * .59 + 6) continue;

    const flare = holeEase(age, 0, .14) * (1 - holeEase(age, .65, 1));
    const blueshift = Math.cos(angle) < 0;
    const colors = blueshift ? holeCool : holeWarm;
    context.globalAlpha = opacity * flare * (front ? .96 : .55) * (blueshift ? 1 : .72);
    context.fillStyle = palette[colors[Math.floor(d * colors.length)]];
    context.fillText(holeMarks[Math.floor(c * holeMarks.length)], x, y);
    if (front && d > .72) {
      const tail = angle - .10 - .13 * c;
      context.globalAlpha *= .41;
      context.fillText("-", Math.cos(tail) * diskX * orbit, Math.sin(tail) * diskY * orbit + scatter + diskDrop);
    }
  }
}

export function paintBlackHole(context, scene, progress) {
  const { radius, dark, linkWidth, linkHeight } = scene;
  const visible = holeEase(progress, .018, .22) * (1 - holeEase(progress, .77, 1));
  const shadow = holeEase(progress, .092, .163) * (1 - holeEase(progress, .79, .878));
  if (visible <= 0) return false;

  const build = .89 + .11 * holeEase(progress, 0, .36);
  const horizon = Math.max(radius * .57, Math.hypot(linkWidth * .5 + 5, linkHeight * .5 + 4));
  const diskX = Math.max(radius * 1.13, horizon * 1.53) * build;
  const diskY = radius * .36 * build;
  const diskDrop = horizon * .17;
  const fontSize = Math.max(8, Math.min(11, radius * .08));
  const pulse = Math.sin(progress * 26) * .055;
  const far = Math.PI;
  const glowWhite = dark ? "#e7f5ff" : "#426bc1";

  context.save();
  context.lineCap = "round";
  context.rotate(holeTilt);
  context.globalAlpha = visible * (dark ? .93 : .72);
  holeGlow(context, diskX * 1.25, horizon * 1.53, dark);
  const spectrum = holeSpectrum(context, diskX, dark);

  // The thin far disk bends above the shadow as a tall lensed arc.
  holeArc(context, diskX * 1.07, diskY * 1.04, diskDrop, far + .10, holeTurn - .09, spectrum, 8, visible * .11);
  holeArc(context, diskX, diskY, diskDrop, far, holeTurn, spectrum, 2.8, visible * .57);
  holeArc(context, diskX * .90, diskY * .93, diskDrop, far + .14, holeTurn - .08, spectrum, 1, visible * .33);
  holeStream(context, scene, progress, visible, false, diskX, diskY, diskDrop, fontSize);

  const lensY = -horizon * .04;
  holeArc(context, horizon * 1.04, horizon * 1.13, lensY, far + .05, holeTurn - .04, spectrum, 13, shadow * .16);
  holeArc(context, horizon * 1.055, horizon * 1.105, lensY, far + .05, holeTurn - .03, spectrum, 5.5, shadow * .56);
  holeArc(context, horizon * 1.034, horizon * 1.072, lensY, far + .22, holeTurn - .14, spectrum, 2.2, shadow * .94);
  holeArc(context, horizon * 1.086, horizon * 1.16, lensY, far + .18, far + 1.28 + pulse, glowWhite, 1, shadow * .52);

  // An opaque central disk gives the live link a legible ground throughout the lit phase.
  context.globalAlpha = shadow;
  const interior = context.createRadialGradient(0, 0, horizon * .22, 0, 0, horizon);
  interior.addColorStop(0, "#02030a");
  interior.addColorStop(.84, "#050713");
  interior.addColorStop(.975, "#0e1229");
  interior.addColorStop(1, "#141a36");
  context.fillStyle = interior;
  context.beginPath();
  context.arc(0, 0, horizon, 0, holeTurn);
  context.fill();

  // The photon ring survives below the projected disk as a thinner, colder crescent.
  holeArc(context, horizon * 1.014, horizon * 1.014, 0, .26, far - .17, spectrum, 3.3, shadow * .30);
  holeArc(context, horizon * 1.025, horizon * 1.025, 0, .43, far - .23, spectrum, 1.12, shadow * .75);

  // Near-side plasma crosses the lower quarter of the round silhouette.
  holeArc(context, diskX * 1.025, diskY * 1.08, diskDrop, .035, far - .035, spectrum, 16, visible * .16);
  holeArc(context, diskX, diskY, diskDrop, .025, far - .022, spectrum, 6.8, visible * (.68 + pulse));
  holeArc(context, diskX * .99, diskY * 1.027, diskDrop, .11, far - .11, spectrum, 2.5, visible * .96);
  holeArc(context, diskX * 1.088, diskY * 1.23, diskDrop, .31, far - .18, spectrum, 1.25, visible * .51);
  holeArc(context, diskX * .93, diskY * .82, diskDrop, 1.93 - pulse, far - .21, glowWhite, 1.1, visible * .83);
  holeStream(context, scene, progress, visible, true, diskX, diskY, diskDrop, fontSize);
  context.restore();
  return shadow >= .62;
}
