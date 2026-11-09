import { currentPalette } from "./ascii-refraction.js";

const root = document.documentElement;
const nova = document.querySelector(".margin-supernova");
const studio = document.querySelector(".studio-link");
const motion = matchMedia("(prefers-reduced-motion: no-preference) and (forced-colors: none)");
const duration = 1450;
const passive = { passive: true };

let renderers;
let novaGlyphs;
let seeds;
let layer;
const surfaces = new Map();
let active;
let request = 0;
let frame = 0;

function sampleSeeds() {
  let state = 0x4c6172;
  const next = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  return Array.from({ length: 180 }, () => ({ a: next(), b: next(), c: next(), d: next() }));
}

async function readNovaGlyphs() {
  try {
    const response = await fetch(nova.currentSrc || nova.src);
    if (!response.ok) return [];
    const image = new DOMParser().parseFromString(await response.text(), "image/svg+xml");
    const glyphs = [];
    for (const text of image.querySelectorAll("text[x][y]")) {
      const opacity = Number(text.parentElement.getAttribute("opacity") || "1");
      if (opacity < .25) continue;
      const xs = text.getAttribute("x").split(/\s+/).map(Number);
      const y = (Number(text.getAttribute("y")) - 96) / 120;
      [...text.textContent].forEach((glyph, index) => {
        if (index < xs.length && glyph.trim()) {
          glyphs.push({ x: (xs[index] - 120) / 120, y, glyph, opacity });
        }
      });
    }
    const stride = Math.max(1, Math.ceil(glyphs.length / 160));
    return glyphs.filter((_, index) => index % stride === 0);
  } catch {
    return [];
  }
}

function surfaceFor(target) {
  if (surfaces.has(target)) return surfaces.get(target);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return null;
  canvas.hidden = true;
  canvas.addEventListener("contextlost", () => {
    stop();
    surfaces.delete(target);
    canvas.remove();
  });
  if (!layer) {
    layer = document.createElement("div");
    layer.className = "stellar-layer";
    layer.setAttribute("aria-hidden", "true");
    layer.hidden = true;
    document.body.prepend(layer);
  }
  layer.append(canvas);
  const surface = { canvas, context };
  surfaces.set(target, surface);
  return surface;
}

function prepareScene(target, draw, glyphs = []) {
  const bounds = target.getBoundingClientRect();
  if (!bounds.width || !bounds.height || bounds.bottom <= 0 || bounds.top >= innerHeight) return null;
  const surface = surfaceFor(target);
  if (!surface) return null;
  const { canvas, context } = surface;
  const radius = target === nova ? Math.max(69, bounds.width / 2) : Math.min(144, Math.max(103, bounds.width * .83));
  const extent = Math.ceil(radius * 1.60 + 4);
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  canvas.width = Math.ceil(extent * 2 * dpr);
  canvas.height = canvas.width;
  canvas.style.width = `${extent * 2}px`;
  canvas.style.height = canvas.style.width;
  canvas.style.left = `${bounds.left + bounds.width / 2 - extent}px`;
  canvas.style.top = `${bounds.top + bounds.height / 2 - extent}px`;
  context.setTransform(canvas.width / (extent * 2), 0, 0, canvas.height / (extent * 2), canvas.width / 2, canvas.height / 2);
  return {
    ...surface, target, draw, extent,
    scene: {
      radius, glyphs, seeds: seeds ??= sampleSeeds(), palette: currentPalette(),
      dark: root.dataset.theme === "dark", linkWidth: bounds.width, linkHeight: bounds.height,
    },
  };
}

function stop() {
  request += 1;
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  if (!active) return;
  for (const { target, canvas } of active.scenes) {
    target.removeAttribute("data-stellar-active");
    target.removeAttribute("data-stellar-lit");
    canvas.hidden = true;
  }
  active = undefined;
  layer.hidden = true;
}

function allowed() {
  return motion.matches && !document.hidden
    && !root.matches("[data-arrival], [data-theme-transition], [data-theme-shift]");
}

function paint(now) {
  frame = 0;
  if (!active || !allowed()) {
    stop();
    return;
  }
  const { scenes, started } = active;
  const progress = Math.min(1, (now - started) / duration);
  if (progress >= 1) {
    stop();
    return;
  }
  try {
    for (const { target, draw, scene, extent, context } of scenes) {
      context.clearRect(-extent, -extent, extent * 2, extent * 2);
      const lit = draw(context, scene, progress);
      if (target === studio) target.toggleAttribute("data-stellar-lit", lit);
    }
  } catch {
    stop();
    return;
  }
  frame = requestAnimationFrame(paint);
}

async function play(target, requirePresence = true) {
  if (!allowed() || active?.scenes.some(scene => scene.target === target)) return;
  stop();
  const token = request;
  try {
    renderers ??= import("./stellar-art.js").catch(error => {
      renderers = undefined;
      throw error;
    });
    if (target === nova && !novaGlyphs) {
      novaGlyphs = readNovaGlyphs().then(glyphs => {
        if (!glyphs.length) novaGlyphs = undefined;
        return glyphs;
      });
    }
    const artwork = target === nova ? novaGlyphs : [];
    const [{ paintNova, paintBlackHole }, glyphs] = await Promise.all([renderers, artwork]);
    if (token !== request || !allowed()) return;
    if (requirePresence && !target.matches(":hover, :focus-visible")) return;
    const primary = prepareScene(target, target === nova ? paintNova : paintBlackHole, glyphs);
    if (!primary) return;
    const scenes = [primary];
    if (target === nova && studio) {
      const companion = prepareScene(studio, paintBlackHole);
      if (companion) scenes.push(companion);
    }
    active = { scenes, started: performance.now() };
    for (const scene of scenes) {
      scene.target.setAttribute("data-stellar-active", "");
      scene.canvas.hidden = false;
    }
    layer.hidden = false;
    frame = requestAnimationFrame(paint);
  } catch {
    if (token === request) stop();
  }
}

for (const target of [nova, studio]) {
  target?.addEventListener("pointerenter", event => {
    if (event.isPrimary && event.pointerType !== "touch") play(target);
  }, passive);
}
nova?.addEventListener("pointerdown", event => {
  if (event.isPrimary && event.pointerType === "touch") play(nova, false);
}, passive);
studio?.addEventListener("focus", () => {
  if (studio.matches(":focus-visible")) play(studio);
});
for (const type of ["scroll", "resize", "pagehide", "blur"]) window.addEventListener(type, stop, passive);
document.addEventListener("portfolio-theme-change", stop);
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
motion.addEventListener("change", stop);
