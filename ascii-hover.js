import { currentPalette } from "./ascii-refraction.js";

const art = document.querySelectorAll(
  ".margin-sky-art, .margin-sea, .margin-supernova, .scene-poster, .scene-canvas, .theme-fallback, .theme-glyph, .storm-poster",
);
const prism = document.querySelector("#ascii-prism");
const floods = [...prism.querySelectorAll("feFlood")];
const blur = prism.querySelector("feGaussianBlur");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const contrast = matchMedia("(forced-colors: active)");
const bands = [
  [-.66, -.18, 3], [-.31, -.15, 5], [.04, 0, 8], [.38, .15, 11], [.70, .18, 13],
];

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

  const age = Math.max(0, now - lens.started);
  const fade = lens.released ? 1 - (now - lens.released) / 230 : 1;
  if (fade <= 0) {
    clear();
    return;
  }

  const level = reduced.matches ? 1 : Math.min(1, age / 95) * fade;
  const spread = lens.touch && !reduced.matches ? 1 + .32 * Math.min(1, age / 280) : 1;
  const rx = lens.rx * spread;
  const ry = lens.ry * spread;
  const palette = currentPalette();
  blur.setAttribute("stdDeviation", `${rx * .25} ${ry * .28}`);
  bands.forEach(([dx, dy, hue], index) => {
    const band = floods[index];
    band.setAttribute("x", lens.x + rx * (dx - .27));
    band.setAttribute("y", lens.y + ry * (dy - .54));
    band.setAttribute("width", rx * .54);
    band.setAttribute("height", ry * 1.08);
    band.setAttribute("flood-color", palette[hue]);
    band.setAttribute("flood-opacity", level);
  });
  lens.target.classList.add("ascii-lensed");

  if (!reduced.matches && (age < 95 || lens.released || (lens.touch && age < 280))) schedule();
}

function aim(event) {
  if (!event.isPrimary || contrast.matches || document.hidden) return;
  const target = event.currentTarget;
  if (target instanceof HTMLCanvasElement && !reduced.matches) return;
  const touch = event.pointerType === "touch";
  if (touch && event.type !== "pointerdown" && lens?.pointer !== event.pointerId) return;
  if (!touch && event.type === "pointerdown") return;

  const bounds = target.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  if (lens?.target !== target || lens.released || lens.pointer !== event.pointerId) {
    clear();
    lens = { target, touch, pointer: event.pointerId, started: performance.now() };
  }

  const radius = Math.min(90, Math.max(27, Math.min(bounds.width, bounds.height) * .47));
  lens.x = (event.clientX - bounds.left) / bounds.width;
  lens.y = (event.clientY - bounds.top) / bounds.height;
  lens.rx = radius / bounds.width;
  lens.ry = radius / bounds.height;
  schedule();
}

function release(event) {
  if (lens?.target !== event.currentTarget || lens.pointer !== event.pointerId || lens.released) return;
  if (reduced.matches) clear();
  else {
    lens.released = performance.now();
    schedule();
  }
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
window.addEventListener("scroll", clear, passive);
window.addEventListener("resize", clear, passive);
window.addEventListener("pagehide", clear, passive);
reduced.addEventListener("change", clear);
contrast.addEventListener("change", clear);
