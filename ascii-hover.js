import { currentPalette } from "./ascii-refraction.js";

const art = document.querySelectorAll(
  ".margin-sky-art, .margin-sea, .margin-supernova, .expertise-ascii, .scene-poster, .scene-canvas, .theme-fallback, .theme-glyph, .storm-poster",
);
const prism = document.querySelector("#ascii-prism");
const floods = [...prism.querySelectorAll("feFlood")];
const blur = prism.querySelector("feGaussianBlur");
const feather = prism.querySelector("feImage");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const contrast = matchMedia("(forced-colors: active)");
const bands = [
  [-.66, -.18, 3], [-.31, -.15, 5], [.04, 0, 8], [.38, .15, 11], [.70, .18, 13],
];
const fadeIn = 95;
const fadeOut = 230;
const rendered = {};

let lens;
let frame = 0;

function clear() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  lens?.target.classList.remove("ascii-lensed");
  lens = undefined;
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(draw);
}

function draw(now) {
  frame = 0;
  if (!lens || document.hidden) return;

  if (lens.dirty) {
    const bounds = lens.target.getBoundingClientRect();
    if (!bounds.width || !bounds.height) {
      clear();
      return;
    }
    const radius = Math.min(105, Math.max(32, Math.min(bounds.width, bounds.height) * .66));
    lens.x = (lens.clientX - bounds.left) / bounds.width;
    lens.y = (lens.clientY - bounds.top) / bounds.height;
    lens.rx = radius / bounds.width;
    lens.ry = radius / bounds.height;
    lens.dirty = false;
  }

  const age = Math.max(0, now - lens.started);
  const fade = lens.released ? 1 - (now - lens.released) / fadeOut : 1;
  if (fade <= 0) {
    clear();
    return;
  }

  const level = reduced.matches ? 1
    : lens.released ? lens.releaseLevel * fade * fade * (3 - 2 * fade)
    : Math.min(1, age / fadeIn);
  const spread = lens.touch && !reduced.matches ? 1 + .32 * Math.min(1, age / 280) : 1;
  const { x, y } = lens;
  const rx = lens.rx * spread;
  const ry = lens.ry * spread;
  const palette = currentPalette();
  const resized = rx !== rendered.rx || ry !== rendered.ry;
  const moved = resized || x !== rendered.x || y !== rendered.y;
  if (resized) {
    blur.setAttribute("stdDeviation", `${rx * .32} ${ry * .36}`);
    feather.setAttribute("width", 2 * rx);
    feather.setAttribute("height", 2 * ry);
  }
  if (moved) {
    feather.setAttribute("x", x - rx);
    feather.setAttribute("y", y - ry);
  }
  bands.forEach(([dx, dy, hue], index) => {
    const band = floods[index];
    if (moved) {
      band.setAttribute("x", x + rx * (dx - .38));
      band.setAttribute("y", y + ry * (dy - .75));
    }
    if (resized) {
      band.setAttribute("width", rx * .76);
      band.setAttribute("height", ry * 1.50);
    }
    if (palette !== rendered.palette) band.setAttribute("flood-color", palette[hue]);
    if (level !== rendered.level) band.setAttribute("flood-opacity", level);
  });
  Object.assign(rendered, { x, y, rx, ry, palette, level });
  if (lens.level === undefined) lens.target.classList.add("ascii-lensed");
  lens.level = level;

  if (!reduced.matches && (age < fadeIn || lens.released || (lens.touch && age < 280))) schedule();
}

function aim(event) {
  if (!event.isPrimary || contrast.matches || document.hidden) return;
  const target = event.currentTarget;
  if (target instanceof HTMLCanvasElement && !reduced.matches) return;
  const touch = event.pointerType === "touch";
  if (touch && event.type !== "pointerdown" && lens?.pointer !== event.pointerId) return;
  if (!touch && event.type === "pointerdown") return;

  if (lens?.target !== target || lens.pointer !== event.pointerId || (touch && lens.released)) {
    clear();
    if (!feather.hasAttribute("href")) feather.setAttribute("href", feather.dataset.href);
    lens = { target, touch, pointer: event.pointerId, started: performance.now() };
  } else if (lens.released) {
    lens.started = performance.now() - lens.level * fadeIn;
    lens.released = undefined;
  }

  lens.clientX = event.clientX;
  lens.clientY = event.clientY;
  lens.dirty = true;
  schedule();
}

function fadeLens() {
  if (!lens || lens.released) return;
  if (reduced.matches || !lens.level) clear();
  else {
    lens.releaseLevel = lens.level;
    lens.released = performance.now();
    schedule();
  }
}

function release(event) {
  if (lens?.target === event.currentTarget && lens.pointer === event.pointerId) fadeLens();
}

const passive = { passive: true };
for (const target of art) {
  target.addEventListener("pointerenter", aim, passive);
  target.addEventListener("pointermove", aim, passive);
  target.addEventListener("pointerdown", aim, passive);
  target.addEventListener("pointerleave", release, passive);
  target.addEventListener("pointerup", (event) => {
    if (event.pointerType === "touch") release(event);
  }, passive);
  target.addEventListener("pointercancel", (event) => {
    if (lens?.pointer === event.pointerId) clear();
  }, passive);
  target.addEventListener("lostpointercapture", (event) => {
    if (lens?.pointer === event.pointerId && !lens.released) clear();
  }, passive);
}

document.addEventListener("portfolio-theme-change", clear);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) clear();
});
window.addEventListener("scroll", fadeLens, passive);
window.addEventListener("resize", clear, passive);
window.addEventListener("blur", clear, passive);
window.addEventListener("pagehide", clear, passive);
reduced.addEventListener("change", clear);
contrast.addEventListener("change", clear);
