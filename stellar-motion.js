import { currentPalette } from "./ascii-refraction.js";

const root = document.documentElement;
const nova = document.querySelector(".margin-supernova");
const studio = document.querySelector(".studio-link");
const studioCopy = studio?.closest(".background");
const introduction = studio?.closest(".introduction");
const portrait = document.querySelector(".portrait-bubble");
const motion = matchMedia("(prefers-reduced-motion: no-preference) and (forced-colors: none)");
const novaDuration = 1640;
const holeDuration = 11_800;
const popDuration = 1020;
const returnDuration = 1340;
const portraitReturnDuration = 260;
const dockFracture = .94;
const profileFracture = 2.94;
const profileInterval = 1.08;
const portraitFracture = 5.24;
const capturePadding = 160;
const fieldFrame = 1000 / 60;
const fieldPaintBudget = 8;
const radians = Math.PI / 180;
const gravityArt = ".margin-sky-art, .theme-glyph, .theme-fallback, .scene, .margin-supernova, .margin-sea, .expertise-ascii, .storm-ocean";
const gravityText = ".identity-name, .pitch, .background > p, .dock-title, .social-label, .social-secondary a, .section-title, .expertise-group h3, .skill dt, .skill dd";
const gravityTargets = `${gravityArt}, .portrait-bubble`;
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
let queuedScene;
let request = 0;
let frame = 0;

const clamp = value => Math.max(0, Math.min(1, value));
function smooth(value) {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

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

function visibleBounds(target, bottomPadding = 0) {
  const bounds = target?.getBoundingClientRect();
  if (bounds?.width && bounds.height && bounds.bottom > 0 && bounds.top < innerHeight + bottomPadding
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
  const extent = Math.ceil(target === nova ? radius * 2.12 + 4 : radius * 3.18 + 8);
  const center = { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
  const isVortex = target === studio;
  const left = isVortex ? Math.max(0, center.x - extent) : center.x - extent;
  // Keep the edge of the core outside the visible viewport as a wheel gesture moves it.
  const top = isVortex ? Math.max(-capturePadding, center.y - extent) : center.y - extent;
  const width = isVortex ? Math.min(innerWidth, center.x + extent) - left : extent * 2;
  const height = isVortex ? Math.min(innerHeight + capturePadding, center.y + extent) - top : extent * 2;
  const dpr = Math.min(devicePixelRatio || 1, 1.5, isVortex ? 1040 / Math.max(width, height) : Infinity);
  canvas.width = Math.ceil(width * dpr);
  canvas.height = Math.ceil(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  canvas.style.left = `${left}px`;
  canvas.style.top = `${top}px`;
  const scaleX = canvas.width / width;
  const scaleY = canvas.height / height;
  context.setTransform(scaleX, 0, 0, scaleY, (center.x - left) * scaleX, (center.y - top) * scaleY);
  return {
    ...surface, target, draw, extent, center, left, top, width, height,
    scrollX: window.scrollX, scrollY: window.scrollY, offsetX: 0, offsetY: 0,
    scene: {
      ...appearance, radius, glyphs, linkWidth: bounds.width, linkHeight: bounds.height,
      growthRoom: Math.min(1, innerWidth / (radius * 3.9)),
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
  const vector = element.querySelector(".sailboat-art");
  if (vector) return sampleVector(vector);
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
  if (!globalThis.CSS?.highlights || typeof globalThis.Highlight !== "function") return [];
  const letters = [];
  const styles = new Map();
  const measure = document.createRange();
  for (const block of document.querySelectorAll(gravityText)) {
    if (!visibleBounds(block)) continue;
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      // Leave the trigger readable and measure the visible copy without altering its text nodes.
      if (parent.closest(".studio-link")
        || (parent.closest("[aria-hidden='true']") && !parent.matches(".social-secondary a > span"))) continue;
      for (const match of node.data.matchAll(/[^\s\p{M}]\p{M}*/gu)) {
        const glyph = match[0];
        measure.setStart(node, match.index);
        measure.setEnd(node, match.index + glyph.length);
        const { left, top, width, height } = measure.getBoundingClientRect();
        if (!width || !height || left + width <= 0 || top + height <= 0 || left >= innerWidth || top >= innerHeight) continue;
        const x = left + width / 2;
        const y = top + height / 2;
        if (!styles.has(parent)) {
          const {
            color, fontStyle, fontWeight, fontSize, fontFamily,
            webkitTextStrokeWidth, webkitTextStrokeColor, webkitTextFillColor,
          } = getComputedStyle(parent);
          styles.set(parent, {
            font: `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`,
            ink: color,
            fill: webkitTextFillColor || color,
            size: parseFloat(fontSize),
            stroke: parseFloat(webkitTextStrokeWidth) || 0,
            strokeInk: webkitTextStrokeColor || color,
          });
        }
        letters.push({ block, x, y, glyph, range: measure.cloneRange(), ...styles.get(parent) });
      }
    }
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

function prepareArtwork(anchor, sink) {
  const { element, artwork, originX, originY, width, height } = anchor;
  const dx = sink.x - originX;
  const dy = sink.y - originY;
  const insetX = Math.min(width * .30, innerWidth * .18);
  const insetY = Math.min(height * .30, innerHeight * .18);
  const opacity = artwork ? Number(getComputedStyle(element).opacity) : 1;
  anchor.tide = {
    dx, dy, phase: Math.atan2(dy, dx), radius: Math.hypot(dx, dy / .64), opacity,
    left: Math.min(0, Math.min(insetX, sink.x) - originX),
    right: Math.max(0, Math.max(innerWidth - insetX, sink.x) - originX),
    top: Math.min(0, Math.min(insetY, sink.y) - originY),
    bottom: Math.max(0, Math.max(innerHeight - insetY, sink.y) - originY),
  };
  anchor.pose = { a: 1, b: 0, c: 0, d: 1, x: 0, y: 0 };
  if (artwork) element.style.setProperty("--stellar-artwork-opacity", opacity);
  element.classList.add("stellar-distorted");
}

function distortArtwork(anchors, cue, clock) {
  const draw = clamp((cue.age - .25) / (holeDuration / 1000 - .25));
  const collapse = cue.collapse;
  const dissolved = smooth((collapse - .18) / .78);
  for (const { element, artwork, pose, tide } of anchors) {
    const { dx, dy, phase, radius, opacity, left, right, top, bottom } = tide;
    const direction = Math.cos(phase);
    const swell = Math.sin(clock * 1.9 + phase);
    const curl = Math.cos(clock * 2.35 + phase * 2);
    const grip = smooth((cue.reach - radius + 30) / 136);
    const pull = (artwork ? draw ** .82 * grip : smooth((draw - .12) / .88)) * (1 - cue.restore);
    const tension = pull * (artwork ? 1 - .72 * collapse : 1 - smooth((pull - .72) / .28));
    const turn = artwork ? Math.sin(Math.PI * pull) * (.125 + .035 * curl) * (1 - collapse)
      : tension * (.045 + .045 * curl);
    const approach = artwork ? pull * (.73 + .09 * direction) : pull;
    const distance = artwork ? approach + (1 - approach) * collapse : approach;
    let impulse = 0;
    if (artwork && collapse < 1 && cue.impulse > .005) {
      const remaining = radius * (1 - distance);
      impulse = cue.impulse * (1 - collapse) * (1 - smooth(Math.abs(cue.front - remaining) / 126));
    }
    const step = distance - impulse * .057;
    const scale = artwork ? (1 - .32 * pull) * (1 - .965 * collapse) : 1 - .84 * smooth((pull - .20) / .80);
    const stretch = scale * (1 + tension * (artwork ? .21 + .14 * swell : .12 + .10 * swell));
    const squeeze = scale * (1 - tension * (artwork ? .16 + .09 * curl : .11 + .06 * curl));
    const shear = Math.tan(tension * ((artwork ? 17 : 11) * curl + 5 * Math.sin(phase)) * radians);
    const angle = tension * ((artwork ? 13 : 8) * swell + 3 * direction) * radians;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    // The particles use the same matrix as the drawing they split from.
    pose.a = cosine * stretch;
    pose.b = sine * stretch;
    pose.c = (cosine * shear - sine) * squeeze;
    pose.d = (sine * shear + cosine) * squeeze;
    pose.x = Math.max(left, Math.min(right, dx * step - dy * turn));
    pose.y = Math.max(top, Math.min(bottom, dy * step + dx * turn));
    element.style.setProperty("--stellar-deform",
      `matrix(${pose.a.toFixed(4)}, ${pose.b.toFixed(4)}, ${pose.c.toFixed(4)}, ${pose.d.toFixed(4)}, ${pose.x.toFixed(2)}, ${pose.y.toFixed(2)})`);
    if (artwork) element.style.setProperty("--stellar-artwork-opacity", (opacity * (1 - dissolved)).toFixed(3));
    else element.style.setProperty("--stellar-portrait-opacity", (1 - smooth((pull - .86) / .14)).toFixed(3));
  }
}

function cornerRadius(style, width, height) {
  const corner = style.borderTopLeftRadius;
  const size = parseFloat(corner) || 0;
  return Math.min(Math.min(width, height) / 2, size * (corner.endsWith("%") ? Math.min(width, height) / 100 : 1));
}

function collectAppIcons() {
  const icons = [];
  const badges = [...(introduction?.querySelectorAll(".social-mark") ?? [])];
  for (const element of introduction?.querySelectorAll(".dock-tile, .social-mark") ?? []) {
    const badge = element.matches(".social-mark");
    const image = badge ? element : element.querySelector("img");
    if (!image?.complete || !image.naturalWidth) continue;
    const bounds = visibleBounds(element, capturePadding);
    if (!bounds) continue;
    const { left, top, width, height } = bounds;
    const style = getComputedStyle(element);
    const radius = cornerRadius(style, width, height);
    const launch = badge ? profileFracture + badges.indexOf(element) * profileInterval + .84 : undefined;
    const background = (badge ? style : getComputedStyle(image)).backgroundColor;
    icons.push({ left, top, width, height, radius, element, image, launch, background });
  }
  return icons;
}

function collectGlassSurfaces(anchors) {
  const shells = [];
  const avatar = anchors.find(({ element }) => element.matches(".portrait-bubble"));
  const supportsShellInk = CSS.supports("color", "color-mix(in srgb, black, transparent)");
  const profiles = [...(introduction?.querySelectorAll(".social-link") ?? [])];
  for (const element of introduction?.querySelectorAll(".portrait-lens, .dock, .social-link") ?? []) {
    const portrait = element.matches(".portrait-lens");
    const index = profiles.indexOf(element);
    const bounds = visibleBounds(element, portrait ? 0 : capturePadding);
    if (!bounds || (portrait ? !avatar : !supportsShellInk)) continue;
    const { left, top, width, height } = bounds;
    const style = getComputedStyle(element);
    const color = name => style.getPropertyValue(name).trim();
    const kind = portrait ? "portrait" : index < 0 ? "dock" : "profile";
    const start = portrait ? portraitFracture : index < 0 ? dockFracture : profileFracture + index * profileInterval;
    const image = portrait ? element.querySelector(".portrait") : undefined;
    shells.push({
      element, kind, index: shells.length, left, top, width, height, start,
      radius: cornerRadius(style, width, height),
      anchor: portrait ? avatar : undefined,
      image,
      photo: image?.getBoundingClientRect(),
      colors: {
        body: color(portrait ? "--avatar-glass" : "--glass-body"),
        edge: color(portrait ? "--avatar-edge" : "--glass-edge"),
        sky: portrait ? "rgb(255 255 255 / 94%)" : color("--glass-sky"),
        blue: color(portrait ? "--avatar-blue" : "--glass-blue"),
        violet: color(portrait ? "--avatar-violet" : "--glass-violet"),
      },
    });
  }
  return shells;
}

function prepareField({ paintStellarField, prepareStellarField }, appearance, state) {
  const surface = surfaceFor(root);
  if (!surface) return null;
  const { canvas, context } = surface;
  const { scrollX, scrollY } = window;
  const { local } = state;
  const sink = {
    x: local.center.x + local.scrollX - scrollX,
    y: local.center.y + local.scrollY - scrollY,
  };
  const anchors = collectGravityTargets();
  const letters = collectStellarLetters();
  const width = innerWidth;
  const height = innerHeight;
  const scale = Math.min(1, 1120 / width, 880 / height);
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  const rail = introduction?.getBoundingClientRect();
  const scene = prepareStellarField({
    ...appearance, width, height, sink, rail, anchors, letters, gravity: state.gravity,
    appIcons: collectAppIcons(), glassSurfaces: collectGlassSurfaces(anchors),
  });
  state.artwork = anchors;
  for (const anchor of anchors) prepareArtwork(anchor, sink);
  canvas.hidden = false;
  return {
    ...surface, draw: paintStellarField, scene, scrollX, scrollY, left: 0, top: 0, width, height,
    offsetX: 0, offsetY: 0, nextFrame: 0, paintCost: 0, relaxUntil: 0,
  };
}

function stop() {
  request += 1;
  queuedScene = undefined;
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  if (!active) return;
  const { target, canvas } = active.local;
  target.removeAttribute("data-stellar-active");
  if (target === studio) {
    studioCopy?.style.removeProperty("--stellar-contrast");
    target.removeAttribute("data-stellar-pop");
    target.style.removeProperty("--stellar-label-scale");
    target.style.removeProperty("--stellar-label-opacity");
  }
  canvas.hidden = true;
  canvas.width = canvas.height = 0;
  canvas.style.removeProperty("translate");
  for (const { element } of active.artwork) {
    element.classList.remove("stellar-distorted");
    element.style.removeProperty("--stellar-deform");
    element.style.removeProperty("--stellar-artwork-opacity");
    element.style.removeProperty("--stellar-portrait-opacity");
  }
  if (active.field) {
    const { canvas, scene } = active.field;
    scene.dispose();
    canvas.hidden = true;
    canvas.width = canvas.height = 0;
    canvas.style.removeProperty("translate");
  }
  root.removeAttribute("data-stellar-wave");
  root.style.removeProperty("--stellar-duration");
  active = undefined;
  layer.hidden = true;
}

function finishScene() {
  const next = queuedScene;
  const portraitPointer = pointingAtPortrait(active) ? active.portraitPointer : undefined;
  stop();
  if (portraitPointer) {
    document.dispatchEvent(new CustomEvent("portfolio-stellar-portrait-return", { detail: portraitPointer }));
  }
  if (next) play(next.target, next.requirePresence);
}

function allowed() {
  return motion.matches && !document.hidden
    && !root.matches("[data-arrival], [data-theme-transition], [data-theme-shift]");
}

function studioEngaged() {
  return studioPointer !== undefined || studio?.matches(":focus-visible");
}

function insideStudio({ center, scene, offsetX, offsetY }, x, y) {
  return Math.abs(x - center.x - offsetX) <= scene.linkWidth / 2
    && Math.abs(y - center.y - offsetY) <= scene.linkHeight / 2;
}

function pointingAtPortrait(state) {
  const bounds = state?.portraitBounds;
  const pointer = state?.portraitPointer;
  if (!bounds || !pointer) return false;
  // The portrait can be displaced and ignore hit-testing until it returns.
  const x = pointer.clientX - state.local.offsetX;
  const y = pointer.clientY - state.local.offsetY;
  return x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
}

function steerStudio(direction) {
  if (direction > 0) queuedScene = undefined;
  if (active?.local.target !== studio || active.popElapsed >= 0 || active.direction === direction) return;
  active.direction = direction;
  active.last = performance.now();
}

function shiftCanvas(surface, x, y) {
  surface.offsetX = surface.scrollX - x;
  surface.offsetY = surface.scrollY - y;
  surface.canvas.style.translate = `${surface.offsetX}px ${surface.offsetY}px`;
}

function canvasIsOffscreen({ left, top, width, height, offsetX, offsetY }) {
  const x = left + offsetX;
  const y = top + offsetY;
  return x + width <= 0 || x >= innerWidth || y + height <= 0 || y >= innerHeight;
}

function followScroll() {
  if (!active) return;
  const { local, field } = active;
  const { scrollX, scrollY } = window;
  // Each canvas tracks the document from the moment its geometry was sampled.
  shiftCanvas(local, scrollX, scrollY);
  if (field) shiftCanvas(field, scrollX, scrollY);
  if (canvasIsOffscreen(local) && (!field || canvasIsOffscreen(field))) {
    if (local.target === studio) studioPointer = undefined;
    finishScene();
    return;
  }
  if (local.target !== studio) return;
  const x = local.center.x + local.offsetX;
  const y = local.center.y + local.offsetY;
  const halfWidth = local.scene.linkWidth / 2;
  const halfHeight = local.scene.linkHeight / 2;
  if (!insideStudio(local, studioX, studioY)) studioPointer = undefined;
  const visible = x + halfWidth > 0 && x - halfWidth < innerWidth && y + halfHeight > 0 && y - halfHeight < innerHeight;
  if (!visible || !studioEngaged()) steerStudio(-1);
}

function advanceStudio(now) {
  const state = active;
  const elapsed = Math.max(0, now - state.last);
  state.last = now;
  state.clock += elapsed / 1000;
  if (state.popElapsed >= 0) {
    const untilReturn = Math.max(0, popDuration * .71 - state.popElapsed);
    state.popElapsed = Math.min(popDuration, state.popElapsed + elapsed);
    state.recovery = clamp(state.recovery + Math.max(0, elapsed - untilReturn) / returnDuration);
  } else if (state.direction < 0 || state.recovery > 0) {
    // Freeze the flight ages while the letters retrace their paths. Re-entry resumes that same scene.
    const span = state.direction < 0 && pointingAtPortrait(state)
      ? portraitReturnDuration : Math.min(returnDuration, 520 + state.held * .36);
    state.recovery = clamp(state.recovery - state.direction * elapsed / span);
  } else {
    state.held = Math.min(holeDuration, state.held + elapsed);
    if (state.held === holeDuration) {
      state.popElapsed = 0;
      document.dispatchEvent(new Event("portfolio-stellar-pop"));
    }
  }

  const cue = state.cue;
  const { center, scene, offsetX, offsetY } = state.local;
  // Use the original hitbox so the expanding label cannot move the optical origin.
  const pointing = studioPointer !== undefined;
  const x = pointing ? 2 * clamp(.5 + (studioX - center.x - offsetX) / scene.linkWidth) - 1 : 0;
  const y = pointing ? 2 * clamp(.5 + (studioY - center.y - offsetY) / scene.linkHeight) - 1 : 0;
  const follow = -Math.expm1(-elapsed / 105);
  cue.aimX ??= 0;
  cue.aimY ??= 0;
  cue.aimX += (x - cue.aimX) * follow;
  cue.aimY += (y - cue.aimY) * follow;
  cue.age = state.held / 1000;
  cue.restore = smooth(state.recovery);
  const held = state.held / holeDuration;
  const engagement = 1 - cue.restore;
  const { onset, duration, origin, span } = state.gravity;
  cue.grip = clamp((cue.age - onset) / duration);
  cue.reach = origin + span * cue.grip;
  cue.collapse = smooth((cue.age - 7.9) / 3.9) * engagement;
  cue.growth = (.48 * held ** 1.16 + .52 * smooth((held - .49) / .51)) * engagement;
  cue.pop = state.popElapsed < 0 ? -1 : state.popElapsed / popDuration;
  cue.tension = smooth((cue.age - 10.75) / 1.05) * engagement * (1 - smooth(cue.pop / .22));
  const rotation = (.68 + 1.44 * cue.growth + 1.36 * cue.collapse) * (1 - .44 * cue.tension);
  cue.spin = (cue.spin ?? 0) + elapsed / 1000 * rotation;
  const shock = clamp((cue.pop - .075) / .925);
  cue.front = 70 + (state.releaseReach * 1.06 - 70) * (1 - (1 - shock) ** 1.62);
  cue.impulse = smooth(shock / .12) * (1 - smooth((shock - .24) / .76));
  studio.toggleAttribute("data-stellar-pop", cue.pop >= 0 && cue.pop < 1);
  const recoil = Math.sin(Math.PI * clamp(cue.pop / .22)) * .18;
  const rupture = smooth((cue.pop - .08) / .28) * engagement;
  cue.labelScale = 1 + (state.labelExpansion * cue.growth + recoil) * (1 - rupture) - .30 * rupture;
  studio.style.setProperty("--stellar-label-scale", cue.labelScale.toFixed(3));
  studio.style.setProperty("--stellar-label-opacity", (1 - .98 * rupture).toFixed(3));
  return Math.min(1, state.held / 1440) * (1 - cue.restore);
}

function paint(now) {
  frame = 0;
  if (!active || !allowed()) {
    stop();
    return;
  }
  const { local, started, cue } = active;
  const studioScene = local.target === studio;
  const progress = studioScene ? advanceStudio(now) : Math.min(1, (now - started) / novaDuration);
  if (studioScene ? active.recovery === 1 : progress >= 1) {
    finishScene();
    return;
  }
  try {
    // Let the first visible frames belong to the core before measuring the page.
    if (active.openField && cue.grip > 0 && active.direction > 0 && cue.restore === 0) {
      active.field = active.openField();
      active.openField = undefined;
    }
    const field = active.field;
    const updateField = field && now + 1.5 >= field.nextFrame;
    const fieldStarted = updateField ? performance.now() : 0;
    if (updateField) {
      distortArtwork(active.artwork, cue, active.clock);
      field.context.clearRect(0, 0, field.scene.width, field.scene.height);
      field.draw(field.context, field.scene, progress, cue);
    }
    const { draw, scene, extent, context } = local;
    context.clearRect(-extent, -extent, extent * 2, extent * 2);
    const contrast = draw(context, scene, progress, studioScene ? active.clock : (now - started) / 1000, cue);
    if (studioScene && studioCopy) {
      const level = Math.round(contrast * 1000) / 1000;
      if (level !== active.contrast) {
        studioCopy.style.setProperty("--stellar-contrast", level);
        active.contrast = level;
      }
    }
    if (updateField) {
      field.paintCost += (performance.now() - fieldStarted - field.paintCost) * .18;
      if (field.paintCost > fieldPaintBudget) field.relaxUntil = now + 720;
      const interval = fieldFrame * (now < field.relaxUntil ? 2 : 1);
      field.nextFrame = Math.max(field.nextFrame + interval, now + interval / 2);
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
  if (active) {
    queuedScene = { target, requirePresence };
    return;
  }
  stop();
  const token = request;
  const exploding = target === nova;
  try {
    renderers ??= import("./stellar-art.js?v=2").catch(error => {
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
    const duration = exploding ? novaDuration : holeDuration;
    const started = performance.now();
    const labelRoom = 2 * Math.min(local.center.x, innerWidth - local.center.x) - 24;
    const labelExpansion = Math.max(0, Math.min(.84, labelRoom / local.scene.linkWidth - 1));
    const releaseReach = Math.hypot(
      Math.max(local.center.x, innerWidth - local.center.x),
      Math.max(local.center.y, innerHeight - local.center.y) / .64,
    );
    const gravity = { onset: .42, duration: 2.13, origin: 72, span: Math.max(1, releaseReach - 72) };
    const state = active = {
      local, field: null, artwork: [], started, last: started, direction: 1,
      held: 0, clock: 0, popElapsed: -1, recovery: 0, labelExpansion, cue: {}, releaseReach, gravity,
    };
    if (!exploding) {
      document.dispatchEvent(new Event("portfolio-stellar-will-start"));
      state.portraitBounds = portrait?.getBoundingClientRect();
      root.setAttribute("data-stellar-wave", "");
      state.openField = () => prepareField(art, appearance, state);
    }
    target.setAttribute("data-stellar-active", "");
    local.canvas.hidden = false;
    root.style.setProperty("--stellar-duration", `${duration}ms`);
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
  // A fresh movement can rearm a link that scrolled back under the pointer.
  if (event.type === "pointermove" && (studioPointer === event.pointerId || !moved)) return;
  if (!allowed()) return;
  studioPointer = event.pointerId;
  play(studio);
}
for (const type of ["pointerenter", "pointermove"]) studio?.addEventListener(type, trackStudio, passive);
for (const type of ["pointerleave", "pointercancel"]) studio?.addEventListener(type, event => {
  if (studioPointer !== event.pointerId) return;
  // WebKit can fire pointerleave as the animated label changes beneath a stationary pointer.
  if (event.type === "pointerleave" && active?.local.target === studio
    && insideStudio(active.local, event.clientX, event.clientY)) return;
  studioPointer = undefined;
  if (!studioEngaged()) steerStudio(-1);
}, passive);
function focusStudio() {
  if (!studio.matches(":focus-visible")) return;
  // Let the native scroll-to-focus event settle before starting the scene.
  requestAnimationFrame(() => {
    if (document.hasFocus() && studio.matches(":focus-visible")) play(studio);
  });
}

export function resumeStellarIntent(target, event) {
  if (target === nova) {
    if (event.pointerType === "touch" && target.getClientRects().length) play(nova, false);
    else if (target.matches(":hover")) play(nova);
  } else if (event.type === "focus") {
    focusStudio();
  } else if (target.matches(":hover")) {
    trackStudio(event);
  }
}

studio?.addEventListener("focus", focusStudio);
studio?.addEventListener("blur", () => {
  if (studioPointer === undefined) steerStudio(-1);
});
window.addEventListener("pointermove", event => {
  if (active?.portraitBounds && event.isPrimary && event.pointerType !== "touch") active.portraitPointer = event;
}, passive);
window.addEventListener("pointerout", event => {
  if (!event.relatedTarget && active?.portraitPointer?.pointerId === event.pointerId) {
    active.portraitPointer = undefined;
  }
}, passive);
window.addEventListener("pointercancel", event => {
  if (active?.portraitPointer?.pointerId === event.pointerId) active.portraitPointer = undefined;
}, passive);
window.addEventListener("scroll", followScroll, passive);
for (const type of ["resize", "pagehide", "blur"]) window.addEventListener(type, () => {
  studioPointer = undefined;
  stop();
}, passive);
for (const type of ["portfolio-theme-will-change", "portfolio-theme-change"]) document.addEventListener(type, stop);
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
motion.addEventListener("change", stop);
