const shades = " .:-=+*#%@";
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
  return lines.join("\n");
}

export function mountThemeGlyph(button, reduced) {
  const glyph = button.querySelector(".theme-glyph");
  let angle = 0;
  let timer;
  let previous = 0;
  let visible = false;
  let arriving = false;

  function paint() {
    const next = draw(document.documentElement.dataset.theme === "dark", reduced.matches ? 0 : angle);
    if (glyph.textContent !== next) glyph.textContent = next;
  }

  function sync() {
    clearInterval(timer);
    if (!visible || arriving || reduced.matches || document.hidden) return;
    previous = performance.now();
    timer = setInterval(() => {
      const now = performance.now();
      angle = (angle + (now - previous) * fullTurn / 10000) % fullTurn;
      previous = now;
      paint();
    }, 83);
  }

  paint();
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
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", () => {
    paint();
    sync();
  });
}
