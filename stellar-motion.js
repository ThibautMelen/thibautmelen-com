import { currentPalette } from "./ascii-refraction.js";

const root = document.documentElement;
const nova = document.querySelector(".margin-supernova");
const studio = document.querySelector(".studio-link");
const motion = matchMedia("(prefers-reduced-motion: no-preference) and (forced-colors: none)");
const novaDuration = 1640;
const holeDuration = 2380;
const gravityTargets = [
  ".margin-sky-art", ".theme-glyph", ".scene", ".portrait-bubble", ".identity-name", ".pitch",
  ".background > p:first-child", ".margin-supernova", ".sailboat-art", ".dock-title",
  ".dock", ".social-link", ".social-secondary", ".section-title", ".expertise-group h3", ".skill", ".storm-image",
].join(", ");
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
  if (target === root) {
    canvas.className = "stellar-field";
    layer.prepend(canvas);
  } else {
    layer.append(canvas);
  }
  const surface = { canvas, context };
  surfaces.set(target, surface);
  return surface;
}

function visibleBounds(target) {
  const bounds = target?.getBoundingClientRect();
  if (bounds?.width && bounds.height && bounds.bottom > 0 && bounds.top < innerHeight
    && bounds.right > 0 && bounds.left < innerWidth) return bounds;
  return null;
}

function prepareScene(target, draw, appearance, glyphs = []) {
  const bounds = visibleBounds(target);
  if (!bounds) return null;
  const surface = surfaceFor(target);
  if (!surface) return null;
  const { canvas, context } = surface;
  const radius = target === nova ? Math.max(74, bounds.width * .54) : Math.min(158, Math.max(96, bounds.width * .87));
  const extent = Math.ceil(radius * 2.12 + 4);
  const center = { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  canvas.width = Math.ceil(extent * 2 * dpr);
  canvas.height = canvas.width;
  canvas.style.width = `${extent * 2}px`;
  canvas.style.height = canvas.style.width;
  canvas.style.left = `${center.x - extent}px`;
  canvas.style.top = `${center.y - extent}px`;
  context.setTransform(canvas.width / (extent * 2), 0, 0, canvas.height / (extent * 2), canvas.width / 2, canvas.height / 2);
  return {
    ...surface, target, draw, extent, center,
    scene: {
      ...appearance, radius, glyphs, linkWidth: bounds.width, linkHeight: bounds.height,
    },
  };
}

function collectGravityTargets() {
  const anchors = [];
  for (const element of document.querySelectorAll(gravityTargets)) {
    const bounds = visibleBounds(element);
    if (!bounds) continue;
    const left = Math.max(0, bounds.left);
    const top = Math.max(0, bounds.top);
    const width = Math.min(innerWidth, bounds.right) - left;
    const height = Math.min(innerHeight, bounds.bottom) - top;
    anchors.push({
      element, width, height, x: left + width / 2, y: top + height / 2,
      marks: element.textContent.trim().replace(/\s+/g, " ").slice(0, 24),
    });
  }
  return anchors;
}

function pullTowardLink({ element, x, y }, sink) {
  const dx = sink.x - x;
  const dy = sink.y - y;
  const amount = Math.min(.11, 43 / Math.max(1, Math.hypot(dx, dy)));
  const position = (pull, twist = 0) =>
    `${((dx * pull - dy * twist) * amount).toFixed(2)}px ${((dy * pull + dx * twist) * amount).toFixed(2)}px`;
  return element.animate?.([
    { translate: "0 0" },
    { translate: position(.12, -.15), offset: .20, easing: "cubic-bezier(.54, .08, .69, .86)" },
    { translate: position(1, .17), offset: .61, easing: "cubic-bezier(.21, .63, .32, 1)" },
    { translate: position(-.085), offset: .88 },
    { translate: "0 0" },
  ], { duration: holeDuration, easing: "linear" });
}

function prepareField(draw, appearance, sink, anchors) {
  const surface = surfaceFor(root);
  if (!surface) return null;
  const { canvas, context } = surface;
  const width = innerWidth;
  const height = innerHeight;
  const scale = Math.min(1, 1120 / width, 880 / height);
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  const spectrum = context.createLinearGradient(0, height * .24, width, height * .76);
  for (const [stop, index] of [[0, 2], [.24, 3], [.5, 13], [.73, 11], [.91, 8], [1, 4]]) {
    spectrum.addColorStop(stop, appearance.palette[index]);
  }
  const reach = Math.hypot(Math.max(sink.x, width - sink.x), Math.max(sink.y, height - sink.y) / .74);
  return { ...surface, draw, scene: { ...appearance, width, height, sink, reach, spectrum, anchors } };
}

function stop() {
  request += 1;
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  if (!active) return;
  const { target, canvas } = active.local;
  target.removeAttribute("data-stellar-active");
  target.removeAttribute("data-stellar-lit");
  canvas.hidden = true;
  for (const animation of active.animations) animation.cancel();
  if (active.field) {
    const { canvas } = active.field;
    canvas.hidden = true;
    canvas.width = canvas.height = 0;
  }
  root.removeAttribute("data-stellar-wave");
  root.style.removeProperty("--stellar-duration");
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
  const { local, field, duration, started } = active;
  const progress = Math.min(1, (now - started) / duration);
  if (progress >= 1) {
    stop();
    return;
  }
  try {
    if (field) {
      field.context.clearRect(0, 0, field.scene.width, field.scene.height);
      field.draw(field.context, field.scene, progress);
    }
    const { target, draw, scene, extent, context } = local;
    context.clearRect(-extent, -extent, extent * 2, extent * 2);
    const lit = draw(context, scene, progress);
    if (target === studio) target.toggleAttribute("data-stellar-lit", lit);
  } catch {
    stop();
    return;
  }
  frame = requestAnimationFrame(paint);
}

async function play(target, requirePresence = true) {
  if (!allowed() || active?.local.target === target) return;
  stop();
  const token = request;
  const exploding = target === nova;
  try {
    renderers ??= import("./stellar-art.js").catch(error => {
      renderers = undefined;
      throw error;
    });
    if (exploding && !novaGlyphs) {
      novaGlyphs = readNovaGlyphs().then(glyphs => {
        if (!glyphs.length) novaGlyphs = undefined;
        return glyphs;
      });
    }
    const [{ paintNova, paintBlackHole, paintStellarField }, glyphs] = await Promise.all([
      renderers, exploding ? novaGlyphs : [],
    ]);
    if (token !== request || !allowed()) return;
    if (requirePresence && !target.matches(":hover, :focus-visible")) return;
    const appearance = { palette: currentPalette(), dark: root.dataset.theme === "dark", seeds: seeds ??= sampleSeeds() };
    const local = prepareScene(target, exploding ? paintNova : paintBlackHole, appearance, glyphs);
    if (!local) return;
    const anchors = exploding ? [] : collectGravityTargets();
    const field = exploding ? null : prepareField(paintStellarField, appearance, local.center, anchors);
    const duration = exploding ? novaDuration : holeDuration;
    active = { local, field, duration, animations: [], started: performance.now() };
    for (const anchor of anchors) {
      const animation = pullTowardLink(anchor, local.center);
      if (animation) active.animations.push(animation);
    }
    target.setAttribute("data-stellar-active", "");
    local.canvas.hidden = false;
    if (field) field.canvas.hidden = false;
    root.style.setProperty("--stellar-duration", `${duration}ms`);
    root.toggleAttribute("data-stellar-wave", !exploding);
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
  if (!studio.matches(":focus-visible")) return;
  // Let the native scroll-to-focus event settle before starting the scene.
  requestAnimationFrame(() => {
    if (document.hasFocus() && studio.matches(":focus-visible")) play(studio);
  });
});
for (const type of ["scroll", "resize", "pagehide", "blur"]) window.addEventListener(type, stop, passive);
document.addEventListener("portfolio-theme-change", stop);
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
motion.addEventListener("change", stop);
