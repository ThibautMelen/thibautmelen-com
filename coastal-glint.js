const delay = .95;
const interval = 5.6;
const duration = 2.65;
const radius = 78;
const slope = .32;
const projection = Math.hypot(1, slope);
const angle = 180 - Math.atan(slope) * 180 / Math.PI;
// The leading edge is cool, followed by gold, rose and violet.
const spectrum = [13, 11, 9, 6, 4, 3];

export function createCoastalGlint(figure, intro, width, height) {
  const text = [...intro.querySelectorAll(".identity-name, .pitch, .background > p")];
  const wave = { center: 0, scaleX: 0, scaleY: 0 };
  let layout;
  let ink;
  let previousPalette;
  const activeText = new Set();

  function clearText(node) {
    node.classList.remove("coastal-glint");
    node.style.removeProperty("--glint-ink");
    node.style.removeProperty("--glint-center");
  }

  function clear() {
    for (const node of activeText) clearText(node);
    activeText.clear();
    layout = undefined;
  }

  function measure() {
    const scene = figure.getBoundingClientRect();
    const sceneEnd = scene.height + scene.width * slope;
    // Project canvas glyphs and text onto the same diagonal in CSS pixels.
    wave.scaleX = scene.width / width * slope;
    wave.scaleY = scene.height / height;
    const targets = text.map((node) => {
      const bounds = node.getBoundingClientRect();
      const start = bounds.top - scene.top + (bounds.left - scene.left) * slope;
      return { node, start, end: start + bounds.height + bounds.width * slope };
    });
    return {
      targets,
      sceneEnd,
      start: Math.min(0, ...targets.map(({ start }) => start)) - radius,
      end: Math.max(sceneEnd, ...targets.map(({ end }) => end)) + radius,
    };
  }

  function draw(time, palette) {
    const age = (time - delay) % interval;
    if (age < 0 || age >= duration) {
      clear();
      return null;
    }

    layout ??= measure();
    wave.center = layout.start + (layout.end - layout.start) * age / duration;
    const paletteChanged = palette !== previousPalette;
    if (paletteChanged) {
      previousPalette = palette;
      const stops = spectrum.map((hue, index) => {
        const offset = (.68 * (2 * index / (spectrum.length - 1) - 1) * radius / projection).toFixed(2);
        return `color-mix(in srgb, ${palette[hue]} var(--glint-chroma, 79%), currentColor) calc(var(--glint-center) + ${offset}px)`;
      });
      const edge = (radius / projection).toFixed(2);
      ink = `linear-gradient(${angle}deg, currentColor calc(var(--glint-center) - ${edge}px), ${stops.join(", ")}, currentColor calc(var(--glint-center) + ${edge}px))`;
    }

    for (const { node, start, end } of layout.targets) {
      if (wave.center + radius > start && wave.center - radius < end) {
        const entering = !activeText.has(node);
        if (paletteChanged || entering) node.style.setProperty("--glint-ink", ink);
        node.style.setProperty("--glint-center", `${((wave.center - start) / projection).toFixed(2)}px`);
        if (entering) {
          node.classList.add("coastal-glint");
          activeText.add(node);
        }
      } else if (activeText.delete(node)) {
        clearText(node);
      }
    }
    return wave.center + radius > 0 && wave.center - radius < layout.sceneEnd ? wave : null;
  }

  return { draw, clear, remeasure: () => { layout = layout && measure(); }, get active() { return Boolean(layout); } };
}

export function sampleCoastalGlint(wave, x, y, solid, sample) {
  const offset = (y * wave.scaleY + x * wave.scaleX - wave.center) / radius;
  const distance = Math.abs(offset);
  if (distance >= 1) {
    sample.chroma = 0;
    return;
  }
  const edge = Math.max(0, (distance - .44) / .56);
  const hue = Math.round(Math.min(1, Math.max(0, (offset + .68) / 1.36)) * (spectrum.length - 1));
  sample.row = spectrum[hue];
  sample.chroma = (1 - edge * edge * (3 - 2 * edge)) * (solid ? .99 : .79);
}
