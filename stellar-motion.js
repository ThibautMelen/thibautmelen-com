import { currentPalette } from "./ascii-refraction.js";

const root = document.documentElement;
const nova = document.querySelector(".margin-supernova");
const studio = document.querySelector(".studio-link");
const studioCopy = studio?.closest(".background");
const motion = matchMedia("(prefers-reduced-motion: no-preference) and (forced-colors: none)");
const novaDuration = 1640;
const holeDuration = 1080;
const returnDuration = 680;
const fieldFrame = 1000 / 30;
const radians = Math.PI / 180;
const gravityArt = ".margin-sky-art, .theme-glyph, .theme-fallback, .scene, .margin-supernova, .sailboat-art, .storm-image";
const gravityText = ".identity-name, .pitch, .background > p, .dock-title, .section-title, .expertise-group h3, .skill dt, .skill dd";
const gravityTargets = `${gravityArt}, .portrait-bubble, .dock, .social-primary`;
const inkColumns = 30;
const inkRows = 18;
const passive = { passive: true };

let renderers;
let novaGlyphs;
let seeds;
let layer;
let inkSampler;
const surfaces = new Map();
let active;
let studioPointer;
let studioX;
let studioY;
let queuedNova;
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

function visiblePoint(x, y) {
  return x >= 0 && x <= innerWidth && y >= 0 && y <= innerHeight;
}

function sampleVector(element) {
  const points = [];
  for (const part of element.querySelectorAll("use, text")) {
    if (part.closest("defs")) continue;
    const bounds = visibleBounds(part);
    if (!bounds) continue;
    let visible = true;
    for (let parent = part; parent !== element; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      if (style.visibility !== "visible" || Number(style.opacity) < .08) {
        visible = false;
        break;
      }
    }
    if (!visible) continue;
    const reference = part.getAttribute("href") ?? "";
    const sail = reference.endsWith("#sails");
    const columns = Math.min(8, Math.max(1, Math.ceil(bounds.width / 11)));
    const rows = Math.min(5, Math.max(1, Math.ceil(bounds.height / 11)));
    for (let row = 0; row < rows; row++) {
      const v = (row + .5) / rows;
      const spread = sail ? .18 + .82 * v : Math.sqrt(1 - (v * 2 - 1) ** 2);
      for (let column = 0; column < columns; column++) {
        const u = (column + .5) / columns - .5;
        const x = bounds.left + (.5 + u * spread) * bounds.width;
        const y = bounds.top + v * bounds.height;
        if (visiblePoint(x, y)) points.push({ x, y });
      }
    }
  }
  return points;
}

function sampleArtwork(element) {
  if (element instanceof SVGSVGElement) return sampleVector(element);
  const source = element.matches("canvas, img") ? element : element.querySelector("canvas:not([hidden]), img:not([hidden])");
  const bounds = visibleBounds(source);
  if (!bounds || (source instanceof HTMLImageElement && !source.naturalWidth)) return [];

  if (!inkSampler) {
    const canvas = document.createElement("canvas");
    canvas.width = inkColumns;
    canvas.height = inkRows;
    inkSampler = canvas.getContext("2d", { willReadFrequently: true });
  }
  if (!inkSampler) return [];

  const points = [];
  try {
    inkSampler.clearRect(0, 0, inkColumns, inkRows);
    inkSampler.drawImage(source, 0, 0, inkColumns, inkRows);
    const { data } = inkSampler.getImageData(0, 0, inkColumns, inkRows);
    for (let index = 0; index < inkColumns * inkRows; index++) {
      if (data[index * 4 + 3] < 14) continue;
      const x = bounds.left + ((index % inkColumns + .5) / inkColumns) * bounds.width;
      const y = bounds.top + ((Math.floor(index / inkColumns) + .5) / inkRows) * bounds.height;
      if (visiblePoint(x, y)) points.push({ x, y, density: data[index * 4 + 3] / 255 });
    }
  } catch {
    inkSampler = undefined;
  }
  return points;
}

function collectStellarLetters() {
  const letters = [];
  const styles = new Map();
  const limit = innerWidth < 600 ? 40 : 64;
  for (const block of document.querySelectorAll(gravityText)) {
    if (!visibleBounds(block)) continue;
    const candidates = [];
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.parentElement.closest("a, button")) continue;
      for (const match of node.data.matchAll(/\p{L}\p{M}*/gu)) candidates.push({ node, index: match.index, glyph: match[0] });
    }
    const count = Math.min(12, Math.ceil(candidates.length / 3), limit - letters.length);
    // Sample different parts of each block without splitting text nodes or changing their metrics.
    for (let slot = 0; slot < count; slot++) {
      const { node, index, glyph } = candidates[Math.floor((slot + Math.random()) * candidates.length / count)];
      const range = document.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + glyph.length);
      const { left, top, width, height } = range.getBoundingClientRect();
      const x = left + width / 2;
      const y = top + height / 2;
      if (!width || !height || !visiblePoint(x, y)) continue;
      const parent = node.parentElement;
      if (!styles.has(parent)) {
        const { color, fontStyle, fontWeight, fontSize, fontFamily } = getComputedStyle(parent);
        styles.set(parent, { font: `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`, ink: color, size: parseFloat(fontSize) });
      }
      letters.push({ block, x, y, glyph, range, ...styles.get(parent) });
    }
    if (letters.length === limit) break;
  }
  return letters;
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
    const artwork = element.matches(gravityArt);
    const points = artwork ? sampleArtwork(element) : [];
    anchors.push({
      element, width, height, x: left + width / 2, y: top + height / 2, artwork, points,
      originX: bounds.left + bounds.width / 2, originY: bounds.top + bounds.height / 2,
    });
  }
  return anchors;
}

function pullTowardLink(anchor, sink) {
  const { element, x, y, artwork } = anchor;
  const dx = sink.x - x;
  const dy = sink.y - y;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const amount = artwork ? Math.min(.24, 82 / distance) : Math.min(.095, 30 / distance);
  const position = (pull, twist = 0) =>
    `${((dx * pull - dy * twist) * amount).toFixed(2)}px ${((dy * pull + dx * twist) * amount).toFixed(2)}px`;
  const opacity = artwork ? Number(getComputedStyle(element).opacity) : 1;
  if (artwork) {
    anchor.tide = { dx: dx * amount, dy: dy * amount, phase: Math.atan2(dy, dx) };
    anchor.pose = { a: 1, b: 0, c: 0, d: 1, x: 0, y: 0 };
    element.classList.add("stellar-distorted");
  }
  const keyframes = artwork ? [
    { opacity },
    { opacity: opacity * .93, offset: .18 },
    { opacity: opacity * .72, offset: .64 },
    { opacity: opacity * .82 },
  ] : [
    { translate: "0 0" },
    { translate: position(-.09, -.14), offset: .14 },
    { translate: position(1, .17) },
  ];
  const animation = element.animate?.(keyframes, { duration: holeDuration, fill: "both" });
  if (!animation) return null;
  animation.pause();
  animation.currentTime = 0;
  return { animation, span: holeDuration };
}

function distortArtwork(artwork, progress, orbit) {
  const strength = progress * progress * (3 - 2 * progress);
  for (const anchor of artwork) {
    const { element, pose, tide: { dx, dy, phase } } = anchor;
    const swell = Math.sin(orbit * 2.6 + phase);
    const curl = Math.cos(orbit * 3.1 + phase * 2);
    const pull = strength * (.81 + .19 * swell);
    const turn = strength * (.15 + .14 * curl);
    const stretch = 1 + strength * (.067 + .085 * swell);
    const squeeze = 1 - strength * (.091 + .05 * curl);
    const shear = Math.tan(strength * (9 * curl + 4 * Math.sin(phase)) * radians);
    const angle = strength * (4 * swell + 3 * Math.cos(phase)) * radians;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    // The particles use the same matrix as the drawing they split from.
    pose.a = cosine * stretch;
    pose.b = sine * stretch;
    pose.c = (cosine * shear - sine) * squeeze;
    pose.d = (sine * shear + cosine) * squeeze;
    pose.x = dx * pull - dy * turn;
    pose.y = dy * pull + dx * turn;
    element.style.setProperty("--stellar-deform",
      `matrix(${pose.a.toFixed(4)}, ${pose.b.toFixed(4)}, ${pose.c.toFixed(4)}, ${pose.d.toFixed(4)}, ${pose.x.toFixed(2)}, ${pose.y.toFixed(2)})`);
  }
}

function prepareField({ paintStellarField, prepareStellarField }, appearance, sink, anchors, letters) {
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
  const scene = prepareStellarField({ ...appearance, width, height, sink, spectrum, anchors, letters });
  return { ...surface, draw: paintStellarField, scene, nextFrame: 0 };
}

function stop() {
  request += 1;
  queuedNova = undefined;
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  if (!active) return;
  const { target, canvas } = active.local;
  target.removeAttribute("data-stellar-active");
  if (target === studio) studioCopy?.style.removeProperty("--stellar-contrast");
  canvas.hidden = true;
  for (const { animation } of active.animations) animation.cancel();
  for (const { element } of active.artwork) {
    element.classList.remove("stellar-distorted");
    element.style.removeProperty("--stellar-deform");
  }
  if (active.field) {
    const { canvas, scene } = active.field;
    scene.dispose();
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

function studioEngaged() {
  return studioPointer !== undefined || studio?.matches(":focus-visible");
}

function steerStudio(direction) {
  if (direction > 0) queuedNova = undefined;
  if (active?.local.target !== studio || active.direction === direction) return;
  active.direction = direction;
  active.last = performance.now();
}

function advanceStudio(now) {
  const elapsed = Math.min(55, Math.max(0, now - active.last));
  active.last = now;
  const { direction, progress } = active;
  active.orbit = Math.max(0, active.orbit + direction * elapsed / 1000);
  const next = Math.max(0, Math.min(1, progress + direction * elapsed / (direction > 0 ? holeDuration : returnDuration)));
  if (next !== progress) {
    active.progress = next;
    for (const { animation, span } of active.animations) animation.currentTime = next * span;
  }
  return next;
}

function paint(now) {
  frame = 0;
  if (!active || !allowed()) {
    stop();
    return;
  }
  const { local, field, started } = active;
  const studioScene = local.target === studio;
  const progress = studioScene ? advanceStudio(now) : Math.min(1, (now - started) / novaDuration);
  if (studioScene ? progress <= 0 && active.direction < 0 : progress >= 1) {
    const next = queuedNova;
    stop();
    if (next) play(nova, next.requirePresence);
    return;
  }
  try {
    if (field && now >= field.nextFrame) {
      distortArtwork(active.artwork, progress, active.orbit);
      field.context.clearRect(0, 0, field.scene.width, field.scene.height);
      field.draw(field.context, field.scene, progress, active.orbit);
      field.nextFrame = now + fieldFrame - 2;
    }
    const { draw, scene, extent, context } = local;
    context.clearRect(-extent, -extent, extent * 2, extent * 2);
    const contrast = draw(context, scene, progress, studioScene ? active.orbit : (now - started) / 1000);
    if (studioScene && studioCopy) {
      const level = Math.round(contrast * 1000) / 1000;
      if (level !== active.contrast) {
        studioCopy.style.setProperty("--stellar-contrast", level);
        active.contrast = level;
      }
    }
  } catch {
    stop();
    return;
  }
  frame = requestAnimationFrame(paint);
}

async function play(target, requirePresence = true) {
  if (!allowed()) return;
  if (active?.local.target === target) {
    if (target === studio) steerStudio(1);
    return;
  }
  if (target === nova && active?.local.target === studio) {
    queuedNova = { requirePresence };
    return;
  }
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
    const [art, glyphs] = await Promise.all([
      renderers, exploding ? novaGlyphs : [],
    ]);
    if (token !== request || !allowed()) return;
    if (requirePresence && !(exploding ? target.matches(":hover") : studioEngaged())) return;
    const appearance = { palette: currentPalette(), dark: root.dataset.theme === "dark", seeds: seeds ??= sampleSeeds() };
    const local = prepareScene(target, exploding ? art.paintNova : art.paintBlackHole, appearance, glyphs);
    if (!local) return;
    const anchors = exploding ? [] : collectGravityTargets();
    const field = exploding ? null : prepareField(art, appearance, local.center, anchors, collectStellarLetters());
    const duration = exploding ? novaDuration : holeDuration;
    const started = performance.now();
    active = { local, field, artwork: [], animations: [], started, last: started, progress: 0, direction: 1, orbit: 0 };
    for (const anchor of field ? anchors : []) {
      const animation = pullTowardLink(anchor, local.center);
      if (anchor.tide) active.artwork.push(anchor);
      if (animation) active.animations.push(animation);
    }
    target.setAttribute("data-stellar-active", "");
    local.canvas.hidden = false;
    if (field) field.canvas.hidden = false;
    root.style.setProperty("--stellar-duration", `${duration}ms`);
    root.toggleAttribute("data-stellar-wave", !exploding);
    if (!exploding) {
      // Seek the glass echo with the same reversible progress.
      for (const animation of document.getAnimations()) {
        if (animation.animationName === "stellar-glass-echo") {
          active.animations.push({ animation, span: duration * .48 });
        }
      }
    }
    layer.hidden = false;
    frame = requestAnimationFrame(paint);
  } catch {
    if (token === request) stop();
  }
}

nova?.addEventListener("pointerenter", event => {
  if (event.isPrimary && event.pointerType !== "touch") play(nova);
}, passive);
nova?.addEventListener("pointerdown", event => {
  if (event.isPrimary && event.pointerType === "touch") play(nova, false);
}, passive);
function trackStudio(event) {
  if (!event.isPrimary || event.pointerType === "touch") return;
  const moved = event.clientX !== studioX || event.clientY !== studioY;
  studioX = event.clientX;
  studioY = event.clientY;
  // Scroll clears the screen-space scene. A fresh movement on the link can rearm it.
  if (event.type === "pointermove" && (studioPointer === event.pointerId || !moved)) return;
  if (!allowed()) return;
  studioPointer = event.pointerId;
  play(studio);
}
for (const type of ["pointerenter", "pointermove"]) studio?.addEventListener(type, trackStudio, passive);
for (const type of ["pointerleave", "pointercancel"]) studio?.addEventListener(type, event => {
  if (studioPointer !== event.pointerId) return;
  studioPointer = undefined;
  if (!studioEngaged()) steerStudio(-1);
}, passive);
studio?.addEventListener("focus", () => {
  if (!studio.matches(":focus-visible")) return;
  // Let the native scroll-to-focus event settle before starting the scene.
  requestAnimationFrame(() => {
    if (document.hasFocus() && studio.matches(":focus-visible")) play(studio);
  });
});
studio?.addEventListener("blur", () => {
  if (studioPointer === undefined) steerStudio(-1);
});
for (const type of ["scroll", "resize", "pagehide", "blur"]) window.addEventListener(type, () => {
  studioPointer = undefined;
  stop();
}, passive);
document.addEventListener("portfolio-theme-change", stop);
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
motion.addEventListener("change", stop);
