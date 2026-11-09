import { currentPalette, sampleRefraction } from "./ascii-refraction.js";

const shades = " .:-=+*#%@";
const glyphs = shades.slice(1);
const pixelRatio = 2;
const cellSize = 10;
const spriteSize = cellSize * pixelRatio;
const fullTurn = Math.PI * 2;
const craters = [
  [-.85, .34, .964], [.40, -.42, .977], [1.68, .45, .980],
  [2.91, -.10, .970], [-2.30, -.51, .962]
].map(([longitude, y, edge]) => {
  const radius = Math.sqrt(1 - y * y);
  return { x: radius * Math.sin(longitude), y, z: radius * Math.cos(longitude), edge };
});

function glyphAt(light) {
  return shades[Math.round(Math.max(0, Math.min(1, light)) * (shades.length - 1))];
}

function draw(dark, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const lines = [];
  for (let row = 0; row < 15; row++) {
    let line = "";
    for (let column = 0; column < 23; column++) {
      const x = (column - 11) * .14;
      const y = (row - 7) * .192;
      const radius = Math.hypot(x, y);
      if (radius > 1) {
        if (dark) {
          line += row === 3 && column === 19 ? "+" : row === 6 && column === 21 ? "." : " ";
        } else {
          const ray = Math.cos(8 * Math.atan2(y, x) - angle);
          line += radius < 1.37 && ray > .66 ? glyphAt((1.41 - radius) * ray * 1.65) : " ";
        }
        continue;
      }

      // Sample the front hemisphere while its surface turns around the vertical axis.
      const z = Math.sqrt(1 - radius * radius);
      const surfaceX = x * cos - z * sin;
      const surfaceZ = x * sin + z * cos;
      if (dark) {
        const light = -.92 * x - .09 * y - .28 * z;
        if (light < -.06) {
          line += radius > .93 && (row + column) % 3 === 0 ? "." : " ";
          continue;
        }
        let relief = .09 * Math.sin(12 * surfaceX + 9 * y) * Math.cos(11 * surfaceZ - 4 * y);
        for (const crater of craters) {
          const depth = surfaceX * crater.x + y * crater.y + surfaceZ * crater.z;
          if (depth > crater.edge) relief += depth > crater.edge + .014 ? -.27 : .15;
        }
        line += glyphAt(.12 + .87 * Math.sqrt(Math.max(0, light)) + relief);
      } else {
        const longitude = Math.atan2(surfaceX, surfaceZ);
        const light = -.44 * x - .42 * y + .78 * z;
        const grain = .18 * Math.sin(5 * longitude + 8 * y) * Math.cos(8 * y - 2 * longitude);
        line += glyphAt(.24 + .66 * Math.max(0, light) + grain);
      }
    }
    lines.push(line);
  }
  return lines;
}

export function mountThemeGlyph(button, reduced) {
  const glyph = button.querySelector(".theme-glyph");
  const context = glyph.getContext("2d");
  const atlas = document.createElement("canvas");
  const sprites = atlas.getContext("2d");
  if (!context || !sprites) return;

  const width = glyph.width / pixelRatio;
  const height = glyph.height / pixelRatio;
  const refraction = {};
  let cachedPalette;
  let cachedRows = 0;
  let angle = 0;
  let frame = 0;
  let previous = 0;
  let visible = false;
  let arriving = false;
  let lens;

  function cacheGlyphs(palette) {
    if (cachedPalette !== palette) {
      atlas.width = spriteSize * glyphs.length;
      atlas.height = spriteSize * palette.length;
      sprites.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      sprites.font = '500 6.2px ui-monospace, "SF Mono", Menlo, monospace';
      sprites.textAlign = "center";
      sprites.textBaseline = "middle";
      cachedPalette = palette;
      cachedRows = 0;
    }
    // The initial still needs only the two neutral rows.
    const rows = lens ? palette.length : 2;
    for (; cachedRows < rows; cachedRows++) {
      sprites.fillStyle = palette[cachedRows];
      for (let column = 0; column < glyphs.length; column++) {
        sprites.fillText(glyphs[column], (column + .5) * cellSize, (cachedRows + .5) * cellSize);
      }
    }
  }

  function paint() {
    if (glyph.hidden) return;
    const palette = currentPalette();
    cacheGlyphs(palette);
    const lines = draw(document.documentElement.dataset.theme === "dark", reduced.matches ? 0 : angle);
    const radiusX = lens?.touch ? 34 : 26;
    const radiusY = lens?.touch ? 31 : 24;
    context.clearRect(0, 0, width, height);
    for (let row = 0; row < lines.length; row++) {
      const line = lines[row];
      for (let column = 0; column < line.length; column++) {
        const character = line[column];
        if (character === " ") continue;
        let x = (column + .5) * width / line.length;
        let y = (row + .5) * height / lines.length;
        let chroma = 0;
        if (lens) {
          const dx = (x - lens.x) / radiusX;
          const dy = (y - lens.y) / radiusY;
          const distance = dx * dx + dy * dy;
          if (distance < 1) {
            sampleRefraction(lens, dx, dy, distance, refraction);
            chroma = refraction.chroma;
            x += refraction.dx * .36;
            y += refraction.dy * .36;
          }
        }

        const sourceX = glyphs.indexOf(character) * spriteSize;
        const sourceY = character === "." || character === ":" ? spriteSize : 0;
        const left = x - cellSize / 2;
        const top = y - cellSize / 2;
        context.globalAlpha = 1 - chroma;
        context.drawImage(atlas, sourceX, sourceY, spriteSize, spriteSize, left, top, cellSize, cellSize);
        if (chroma > .015) {
          context.globalAlpha = chroma;
          context.drawImage(atlas, sourceX, refraction.row * spriteSize, spriteSize, spriteSize,
            left, top, cellSize, cellSize);
        }
      }
    }
    context.globalAlpha = 1;
  }

  function animate(now) {
    const elapsed = now - previous;
    if (elapsed >= (lens ? 15 : 81)) {
      previous = now;
      angle = (angle + elapsed * fullTurn / 10000) % fullTurn;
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
    frame = requestAnimationFrame(animate);
  }

  function sync() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (glyph.hidden || !visible || arriving || reduced.matches || document.hidden) {
      if (lens) {
        lens = null;
        paint();
      }
      return;
    }
    previous = performance.now();
    frame = requestAnimationFrame(animate);
  }

  function aim(event) {
    if (!frame || !event.isPrimary) return;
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
  }

  function release(event) {
    if (lens?.pointer !== event.pointerId || lens.release) return;
    lens.release = { time: performance.now(), duration: lens.touch ? 320 : 220, level: lens.level };
  }

  function showGlyph() {
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.imageSmoothingEnabled = false;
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
  document.addEventListener("portfolio-theme-change", paint);
  if (!("IntersectionObserver" in window)) return;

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
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", () => {
    paint();
    sync();
  });
}
