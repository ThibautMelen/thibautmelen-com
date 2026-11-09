import { currentPalette } from "./ascii-refraction.js";

const duration = 640;
const turn = Math.PI * 2;
const symbols = ".:~-=+*x%#";

export function createThemeBurst(x, y, onStop) {
  const radius = Math.min(224, Math.max(132, Math.min(innerWidth, innerHeight) * .28));
  const left = Math.max(0, x - radius);
  const top = Math.max(0, y - radius);
  const width = Math.min(innerWidth, x + radius) - left;
  const height = Math.min(innerHeight, y + radius) - top;
  if (width <= 0 || height <= 0) return;

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return;
  const scale = Math.min(devicePixelRatio || 1, 1.5);
  canvas.className = "theme-burst";
  canvas.setAttribute("aria-hidden", "true");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  Object.assign(canvas.style, {
    left: left + "px", top: top + "px", width: width + "px", height: height + "px",
  });
  document.body.append(canvas);
  context.scale(scale, scale);
  context.textAlign = "center";
  context.textBaseline = "middle";

  const centerX = x - left;
  const centerY = y - top;
  const palette = currentPalette().slice(2);
  const halo = context.createRadialGradient(centerX, centerY, 3, centerX, centerY, 62);
  halo.addColorStop(0, palette[1] + "99");
  halo.addColorStop(.46, palette[3] + "33");
  halo.addColorStop(1, palette[3] + "00");

  const count = radius < 150 ? 36 : 56;
  const particles = Array.from({ length: count }, (_, index) => ({
    angle: index * 2.39996 + (Math.random() - .5) * .32,
    start: 8 + Math.random() * 24,
    reach: radius * (.33 + Math.random() * .53),
    drift: (Math.random() - .5) * .55,
    size: 8 + Math.random() * 8,
    life: .59 + Math.random() * .41,
    color: palette[(index * 5) % palette.length],
    glyph: symbols[Math.floor(Math.random() * symbols.length)],
  }));
  let frame = 0;
  let started;

  function stop() {
    cancelAnimationFrame(frame);
    if (!canvas.isConnected) return;
    canvas.remove();
    onStop();
  }

  function draw(now) {
    started ??= now;
    const progress = (now - started) / duration;
    if (progress >= 1) {
      stop();
      return;
    }
    context.clearRect(0, 0, width, height);
    const light = Math.min(1, progress / .08) * Math.max(0, 1 - progress / .38) ** 2;
    context.globalAlpha = light * .75;
    context.fillStyle = halo;
    context.fillRect(centerX - 62, centerY - 62, 124, 124);

    // A broken ring of characters follows the initial flash.
    const ring = 24 + 88 * (1 - (1 - progress) ** 2);
    context.font = '600 9px ui-monospace, "SF Mono", Menlo, monospace';
    context.globalAlpha = Math.min(1, progress / .1) * (1 - progress) ** 3 * .65;
    for (let index = 0; index < 27; index++) {
      const angle = index * turn / 27 + progress * .34;
      const distance = ring + (index % 3) * 4;
      context.fillStyle = palette[index % palette.length];
      context.fillText(index % 3 === 0 ? "+" : ".", centerX + Math.cos(angle) * distance, centerY + Math.sin(angle) * distance);
    }

    for (const particle of particles) {
      const age = progress / particle.life;
      if (age >= 1) continue;
      const ease = 1 - (1 - age) ** 2.6;
      const angle = particle.angle + particle.drift * age;
      const distance = particle.start + particle.reach * ease;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const px = centerX + dx * distance;
      const py = centerY + dy * distance + age * age * 15;
      const alpha = Math.min(1, age / .13) * (1 - age) ** 1.35;
      context.fillStyle = particle.color;
      context.font = `600 ${(particle.size * (1 - age * .38)).toFixed(1)}px ui-monospace, "SF Mono", Menlo, monospace`;
      context.globalAlpha = alpha * .26;
      context.fillText(".", px - dx * 10, py - dy * 10);
      context.globalAlpha = alpha;
      context.fillText(particle.glyph, px, py);
    }
    context.globalAlpha = 1;
    frame = requestAnimationFrame(draw);
  }

  return {
    play() { if (!frame && canvas.isConnected) frame = requestAnimationFrame(draw); },
    stop,
  };
}
