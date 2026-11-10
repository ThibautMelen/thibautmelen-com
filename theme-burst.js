const duration = 850;
const turn = Math.PI * 2;
const symbols = ".:~-=+*x<>%";
const ink = {
  light: ["#486ee5", "#258fae", "#7764d7", "#a15cbb", "#b96a74", "#c4824e"],
  dark: ["#82a7ff", "#73def4", "#9c9af7", "#bf9aee", "#eca4b8", "#f3bf9c"],
};

export function createThemeBurst(x, y, onStop) {
  const radius = Math.min(238, Math.max(136, Math.min(innerWidth, innerHeight) * .3));
  const left = Math.max(0, x - radius);
  const top = Math.max(0, y - radius);
  const width = Math.min(innerWidth, x + radius) - left;
  const height = Math.min(innerHeight, y + radius) - top;
  if (width <= 0 || height <= 0) return;

  const layer = document.createElement("div");
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  layer.className = "theme-burst";
  layer.setAttribute("aria-hidden", "true");
  document.body.append(layer);
  let frame = 0;
  let started;
  let timeout;

  function stop() {
    cancelAnimationFrame(frame);
    clearTimeout(timeout);
    if (!layer.isConnected) return;
    layer.remove();
    onStop();
  }

  const play = () => {
    if (!layer.isConnected || layer.hasAttribute("data-playing")) return;
    layer.setAttribute("data-playing", "");
    if (context) frame = requestAnimationFrame(draw);
    else timeout = setTimeout(stop, duration);
  };

  if (!context) return { play, stop };
  const scale = Math.min(devicePixelRatio || 1, 1.5);
  canvas.className = "theme-burst-particles";
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  Object.assign(canvas.style, {
    left: left + "px", top: top + "px", width: width + "px", height: height + "px",
  });
  layer.append(canvas);
  context.scale(scale, scale);
  context.textAlign = "center";
  context.textBaseline = "middle";

  const centerX = x - left;
  const centerY = y - top;
  const dark = document.documentElement.dataset.theme === "dark";
  const palette = dark ? ink.dark : ink.light;
  const halo = context.createRadialGradient(centerX, centerY, 4, centerX, centerY, 72);
  halo.addColorStop(0, palette[1] + "99");
  halo.addColorStop(.42, palette[3] + "33");
  halo.addColorStop(1, palette[3] + "00");
  const hue = angle => {
    const sector = angle / turn + (dark ? .2 : .05);
    return palette[Math.floor((sector - Math.floor(sector)) * palette.length)];
  };

  const count = radius < 150 ? 40 : 62;
  const particles = Array.from({ length: count }, (_, index) => {
    const angle = index * 2.39996 + (Math.random() - .5) * .32;
    return {
      angle, color: hue(angle),
      start: 13 + Math.random() * 17,
      reach: radius * (.37 + Math.random() * .51),
      drift: (dark ? -.43 : .33) + (Math.random() - .5) * .46,
      delay: (index % 7) * .017,
      size: 8 + Math.random() * 7,
      life: .62 + Math.random() * .27,
      glyph: symbols[Math.floor(Math.random() * symbols.length)],
    };
  });

  function draw(now) {
    started ??= now;
    const progress = (now - started) / duration;
    if (progress >= 1) {
      stop();
      return;
    }
    context.clearRect(0, 0, width, height);
    const light = Math.min(1, progress / .08) * Math.max(0, 1 - progress / .42) ** 2;
    context.globalAlpha = light * .79;
    context.fillStyle = halo;
    context.fillRect(centerX - 72, centerY - 72, 144, 144);

    // Spaced ASCII marks trace the initial ripple around the celestial toggle.
    const ring = 24 + 95 * (1 - (1 - progress) ** 2);
    context.font = '600 9px ui-monospace, "SF Mono", Menlo, monospace';
    context.globalAlpha = Math.min(1, progress / .12) * (1 - progress) ** 2.8 * .81;
    for (let index = 0; index < 27; index++) {
      const angle = index * turn / 27 + progress * (dark ? -.64 : .49);
      const distance = ring + (index % 3) * 4;
      context.fillStyle = hue(angle);
      context.fillText(index % 3 === 0 ? "+" : ".", centerX + Math.cos(angle) * distance, centerY + Math.sin(angle) * distance);
    }

    for (const particle of particles) {
      const age = (progress - particle.delay) / particle.life;
      if (age <= 0 || age >= 1) continue;
      const ease = 1 - (1 - age) ** 2.6;
      const angle = particle.angle + particle.drift * (1 - (1 - age) ** 1.5);
      const distance = particle.start + particle.reach * ease;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const px = centerX + dx * distance;
      const py = centerY + dy * distance + age * age * (dark ? -13 : 18);
      const alpha = Math.min(1, age / .13) * (1 - age) ** 1.35;
      context.fillStyle = particle.color;
      context.font = `600 ${(particle.size * (1 - age * .38)).toFixed(1)}px ui-monospace, "SF Mono", Menlo, monospace`;
      const trail = 5 + 11 * (1 - age);
      context.globalAlpha = alpha * .27;
      context.fillText("·", px - dx * trail - dy * 3, py - dy * trail + dx * 3);
      context.globalAlpha = alpha;
      context.fillText(particle.glyph, px, py);
    }
    context.globalAlpha = 1;
    frame = requestAnimationFrame(draw);
  }

  return { play, stop };
}
