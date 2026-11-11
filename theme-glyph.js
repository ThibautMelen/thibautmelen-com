import { currentPalette, sampleRefraction } from "./ascii-refraction.js";

const shades = " .:-=+*#%@";
const glyphs = shades.slice(1);
const pixelRatio = 2;
const cellSize = 10;
const spriteSize = cellSize * pixelRatio;
const fullTurn = Math.PI * 2;
const idleDelay = 75;
const shiftDuration = 900;
const sparks = "+*.:";
const glyphFont = '500 6.2px ui-monospace, "SF Mono", Menlo, monospace';
const craters = [
  [-.85, .34, .964], [.40, -.42, .977], [1.68, .45, .980],
  [2.91, -.10, .970], [-2.30, -.51, .962]
].map(([longitude, y, edge]) => {
  const radius = Math.sqrt(1 - y * y);
  return { x: radius * Math.sin(longitude), y, z: radius * Math.cos(longitude), edge };
});

// Screen-space geometry and lighting stay fixed while the relief rotates.
const globe = Array.from({ length: 15 }, (_, row) => Array.from({ length: 23 }, (_, column) => {
  const x = (column - 11) * .14;
  const y = (row - 7) * .192;
  const radius = Math.hypot(x, y);
  if (radius > 1) {
    const nightInk = row === 3 && column === 19 ? "+" : row === 6 && column === 21 ? "." : " ";
    return { radius, rayAngle: 8 * Math.atan2(y, x), nightInk };
  }

  const z = Math.sqrt(1 - radius * radius);
  const dayLight = -.44 * x - .42 * y + .78 * z;
  const nightLight = -.92 * x - .09 * y - .28 * z;
  const crescentInk = radius > .93 && (row + column) % 3 === 0 ? "." : " ";
  return {
    x, y, z, radius,
    nightInk: nightLight < -.06 ? crescentInk : null,
    dayBase: .24 + .66 * Math.max(0, dayLight),
    nightBase: .12 + .87 * Math.sqrt(Math.max(0, nightLight)),
  };
}));

function glyphAt(light) {
  return shades[Math.round(Math.max(0, Math.min(1, light)) * (shades.length - 1))];
}

function smoothstep(value, start, end) {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

function draw(dark, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const lines = [];
  for (const row of globe) {
    let line = "";
    for (const cell of row) {
      const { radius, nightInk } = cell;
      if (dark && nightInk !== null) {
        line += nightInk;
        continue;
      }
      if (radius > 1) {
        const ray = radius < 1.37 ? Math.cos(cell.rayAngle - angle) : 0;
        line += ray > .66 ? glyphAt((1.41 - radius) * ray * 1.65) : " ";
        continue;
      }

      // Sample the front hemisphere while its surface turns around the vertical axis.
      const { x, y, z } = cell;
      const surfaceX = x * cos - z * sin;
      const surfaceZ = x * sin + z * cos;
      if (dark) {
        let relief = .09 * Math.sin(12 * surfaceX + 9 * y) * Math.cos(11 * surfaceZ - 4 * y);
        for (const crater of craters) {
          const depth = surfaceX * crater.x + y * crater.y + surfaceZ * crater.z;
          if (depth > crater.edge) relief += depth > crater.edge + .014 ? -.27 : .15;
        }
        line += glyphAt(cell.nightBase + relief);
      } else {
        const longitude = Math.atan2(surfaceX, surfaceZ);
        const grain = .18 * Math.sin(5 * longitude + 8 * y) * Math.cos(8 * y - 2 * longitude);
        line += glyphAt(cell.dayBase + grain);
      }
    }
    lines.push(line);
  }
  return lines;
}

export function mountThemeGlyph(button, still) {
  const glyph = button.querySelector(".theme-glyph");
  // The tiny glyph and its sprite sheet are cheaper to rasterize without waiting on the GPU.
  const context = glyph.getContext("2d", { willReadFrequently: true });
  const atlas = document.createElement("canvas");
  const sprites = atlas.getContext("2d", { willReadFrequently: true });
  if (!context || !sprites) return;

  const width = glyph.width / pixelRatio;
  const height = glyph.height / pixelRatio;
  const columnWidth = width / globe[0].length;
  const canObserve = "IntersectionObserver" in window;
  const refraction = {};
  let cachedPalette;
  let cachedRows = 0;
  let angle = 0;
  let frame = 0;
  let timer = 0;
  let previous = 0;
  let visible = !canObserve;
  let arriving = false;
  let lens;
  let rowInset = 0;
  let phase = document.documentElement.dataset.theme === "dark" ? 1 : 0;
  let shift;

  function cacheGlyphs(palette) {
    if (cachedPalette !== palette) {
      atlas.width = spriteSize * glyphs.length;
      atlas.height = spriteSize * palette.length;
      sprites.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      sprites.font = glyphFont;
      sprites.textAlign = "center";
      sprites.textBaseline = "middle";
      cachedPalette = palette;
      cachedRows = 0;
    }
    // The initial still needs only the two neutral rows.
    const rows = lens || shift ? palette.length : 2;
    for (; cachedRows < rows; cachedRows++) {
      sprites.fillStyle = palette[cachedRows];
      for (let column = 0; column < glyphs.length; column++) {
        sprites.fillText(glyphs[column], (column + .5) * cellSize, (cachedRows + .5) * cellSize);
      }
    }
  }

  function stamp(character, x, y, opacity, color, chroma) {
    if (character === " " || opacity < .012) return;
    const sourceX = glyphs.indexOf(character) * spriteSize;
    const sourceY = character === "." || character === ":" ? spriteSize : 0;
    const left = x - cellSize / 2;
    const top = y - cellSize / 2;
    if (chroma < .99) {
      context.globalAlpha = opacity * (1 - chroma);
      context.drawImage(atlas, sourceX, sourceY, spriteSize, spriteSize, left, top, cellSize, cellSize);
    }
    if (chroma > .015) {
      context.globalAlpha = opacity * chroma;
      context.drawImage(atlas, sourceX, color * spriteSize, spriteSize, spriteSize, left, top, cellSize, cellSize);
    }
  }

  function paintRows(lines, palette) {
    // In the neutral state, a whole monospace row can share one drawing command.
    for (let row = 0; row < lines.length; row++) {
      const line = lines[row];
      const y = (row + .5) * height / lines.length;
      context.fillStyle = palette[0];
      context.fillText(line.replace(/[.:]/g, " "), rowInset, y);
      if (/[.:]/.test(line)) {
        context.fillStyle = palette[1];
        context.fillText(line.replace(/[^.:]/g, " "), rowInset, y);
      }
    }
  }

  function paint() {
    if (glyph.hidden) return;
    const palette = currentPalette();
    const spin = still.matches ? 0 : angle;
    const lines = draw(!shift && phase === 1, spin);
    context.clearRect(0, 0, width, height);
    if (!shift && !lens && "letterSpacing" in context) {
      paintRows(lines, palette);
      return;
    }

    cacheGlyphs(palette);
    const moon = shift && draw(true, spin);
    const radiusX = lens?.touch ? 34 : 26;
    const radiusY = lens?.touch ? 31 : 24;
    for (let row = 0; row < lines.length; row++) {
      const line = lines[row];
      for (let column = 0; column < line.length; column++) {
        const sunInk = line[column];
        const moonInk = moon ? moon[row][column] : " ";
        const seed = shift ? (row * 41 + column * 23) % 97 / 96 : 0;
        const dust = shift && seed > .91 && row > 1 && row < 13 && column > 2 && column < 20;
        if (sunInk === " " && moonInk === " " && !dust) continue;
        let x = (column + .5) * width / line.length;
        let y = (row + .5) * height / lines.length;
        let chroma = 0;
        let color = 0;
        if (lens) {
          const dx = (x - lens.x) / radiusX;
          const dy = (y - lens.y) / radiusY;
          const distance = dx * dx + dy * dy;
          if (distance < 1) {
            sampleRefraction(lens, dx, dy, distance, refraction);
            chroma = refraction.chroma;
            color = refraction.row;
            x += refraction.dx * .36;
            y += refraction.dy * .36;
          }
        }

        if (!shift) {
          stamp(sunInk, x, y, 1, color, chroma);
          continue;
        }

        // One reversible shadow crosses the sphere. Individual cells trail the front
        // by different amounts, loosening into sparks before the next relief settles.
        const across = 1 - column / (line.length - 1);
        const latitude = (row + .5) * 2 / lines.length - 1;
        const delay = .29 * across + .05 * Math.abs(latitude) + .085 * seed;
        const local = Math.max(0, Math.min(1, (phase - delay) / .575));
        const flare = Math.sin(local * Math.PI) ** 2;
        const rim = 1 - smoothstep(Math.abs(local - .48), .05, .22);
        const driftX = flare * (3.1 + seed * 4.8) * (.72 - latitude * .4);
        const driftY = flare * (3.5 * latitude + (seed - .5) * 5.2);
        if (flare > chroma) {
          const hue = (1 + .40 * local + .28 * seed + .24 * latitude + .35 * phase) % 1;
          color = 2 + Math.floor(hue * (palette.length - 2));
          chroma = flare;
        }
        if (sunInk === moonInk) {
          stamp(sunInk, x + driftX * .25, y + driftY * .3, 1 - flare * .23, color, chroma);
        } else {
          stamp(sunInk, x + driftX, y + driftY, 1 - smoothstep(local, .10, .64), color, chroma);
          stamp(moonInk, x - driftX * .72, y - driftY, smoothstep(local, .36, .92), color, chroma);
        }
        if (dust || (sunInk !== moonInk && seed > .48)) {
          const spark = sparks[Math.floor(seed * 41) % sparks.length];
          const brightness = Math.min(1, flare * .69 + rim * .39);
          stamp(spark, x + driftX * 1.26, y + driftY * 1.65, brightness, color, chroma);
        }
      }
    }
    context.globalAlpha = 1;
  }

  function advanceShift(now) {
    if (!shift) return;
    const progress = (now - shift.start) / shift.duration;
    if (progress >= 1) {
      phase = shift.to;
      shift = undefined;
    } else {
      phase = shift.from + (shift.to - shift.from) * smoothstep(progress, 0, 1);
    }
  }

  function switchGlyph() {
    const to = document.documentElement.dataset.theme === "dark" ? 1 : 0;
    if ((!frame && !timer) || !visible || arriving || still.matches || document.hidden) {
      phase = to;
      shift = undefined;
      if (visible && !document.hidden) paint();
      return;
    }
    const start = performance.now();
    advanceShift(start);
    const distance = Math.abs(to - phase);
    shift = distance > .001 ? { from: phase, to, start, duration: shiftDuration * Math.sqrt(distance) } : undefined;
    if (!shift) phase = to;
    paint();
    queueFrame();
  }

  function queueFrame() {
    clearTimeout(timer);
    timer = 0;
    if (!frame) frame = requestAnimationFrame(animate);
  }

  function animate(now) {
    frame = 0;
    const elapsed = now - previous;
    if ((!lens && !shift) || elapsed >= 15) {
      previous = now;
      angle = (angle + elapsed * fullTurn / 10000) % fullTurn;
      advanceShift(now);
      if (lens) {
        if (lens.release) {
          const progress = Math.min(1, (now - lens.release.time) / lens.release.duration);
          lens.level = lens.release.level * (1 - progress) ** 2;
          if (progress === 1) lens = null;
        } else {
          const ease = 1 - Math.exp(-elapsed / 52);
          lens.level += (lens.target - lens.level) * ease;
          lens.x += (lens.aimX - lens.x) * ease;
          lens.y += (lens.aimY - lens.y) * ease;
        }
        if (lens) lens.phase = now * (lens.touch ? .00105 : .00036) % 1;
      }
      paint();
    }
    // Idle rotation draws at a lower cadence without waking on every refresh.
    if (lens || shift) queueFrame();
    else timer = setTimeout(queueFrame, idleDelay);
  }

  function sync() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    frame = 0;
    timer = 0;
    if (glyph.hidden || !visible || arriving || still.matches || document.hidden) {
      if (shift) phase = shift.to;
      shift = undefined;
      lens = null;
      // The opening uses the detailed still already painted by showGlyph.
      if (!arriving && visible && !document.hidden) paint();
      return;
    }
    paint();
    previous = performance.now();
    timer = setTimeout(queueFrame, idleDelay);
  }

  function aim(event) {
    if ((!frame && !timer) || !event.isPrimary) return;
    const touch = event.pointerType === "touch";
    const bounds = glyph.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * width / bounds.width;
    const y = (event.clientY - bounds.top) * height / bounds.height;
    if (!lens || lens.touch !== touch || lens.release) {
      lens = { x, y, touch, level: 0, phase: 0, pointer: event.pointerId };
    }
    lens.aimX = x;
    lens.aimY = y;
    lens.target = touch ? .96 : .88;
    if (touch) {
      lens.x = x;
      lens.y = y;
      lens.level = lens.target;
    }
    queueFrame();
  }

  function release(event) {
    if (lens?.pointer !== event.pointerId || lens.release) return;
    lens.release = { time: performance.now(), duration: lens.touch ? 320 : 220, level: lens.level };
  }

  function showGlyph() {
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.imageSmoothingEnabled = false;
    context.font = glyphFont;
    context.textAlign = "left";
    context.textBaseline = "middle";
    if ("letterSpacing" in context) {
      const gap = columnWidth - context.measureText("M").width;
      rowInset = gap / 2;
      context.letterSpacing = `${gap}px`;
    }
    cachedPalette = undefined;
    glyph.hidden = false;
    paint();
  }

  glyph.addEventListener("contextlost", () => {
    glyph.hidden = true;
    sync();
  });
  glyph.addEventListener("contextrestored", () => {
    showGlyph();
    sync();
  });
  showGlyph();
  document.addEventListener("portfolio-theme-change", switchGlyph);
  if (!canObserve) return;

  const sweep = document.querySelector(".arrival-curtain")?.getAnimations?.()
    .find(({ animationName }) => animationName === "arrival-sweep");
  if (sweep && sweep.playState !== "finished") {
    arriving = true;
    const finish = () => {
      arriving = false;
      sync();
    };
    sweep.finished.then(finish, finish);
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  observer.observe(button);
  button.addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "touch") aim(event);
  });
  button.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "touch" || (lens?.pointer === event.pointerId && !lens.release)) aim(event);
  });
  button.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch") aim(event);
  });
  button.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "touch") release(event);
  });
  button.addEventListener("pointerup", (event) => {
    if (event.pointerType === "touch") release(event);
  });
  button.addEventListener("pointercancel", release);
  button.addEventListener("lostpointercapture", release);
  window.addEventListener("blur", () => {
    if (!lens) return;
    lens = null;
    queueFrame();
  });
  document.addEventListener("visibilitychange", sync);
  still.addEventListener("change", sync);
}
