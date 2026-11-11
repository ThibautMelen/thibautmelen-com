const dock = document.querySelector(".dock");
const root = document.documentElement;
const links = [...dock.querySelectorAll(".dock-link")];
const surfaces = document.querySelectorAll(".dock, .social-link");
const motion = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)");
const foreground = "[data-arrival], [data-theme-transition], [data-theme-shift], [data-stellar-wave]";
const properties = ["--dock-scale", "--dock-shift", "--dock-rise", "--dock-label-rise", "--dock-light", "--dock-aim-x", "--dock-aim-y"];
const maxMagnification = .24;
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const weights = new Float64Array(links.length);
const growth = new Float64Array(links.length);
const shifts = new Float64Array(links.length);
let dockGeometry;
let surface;
let pointerX;
let pointerY;
let frame = 0;

function readDock(bounds) {
  // Relative centers remain valid when the dock moves with the page or the stellar effect.
  const tiles = links.map((link) => {
    const { left, top, width, height } = link.getBoundingClientRect();
    return { center: left + width / 2 - bounds.left, centerY: top + height / 2 - bounds.top, width, height };
  });
  const pitch = (tiles.at(-1).center - tiles[0].center) / (tiles.length - 1);
  return { tiles, reach: pitch * 1.62, width: bounds.width, height: bounds.height };
}

function magnifyDock(bounds) {
  if (!dockGeometry || bounds.width !== dockGeometry.width || bounds.height !== dockGeometry.height) {
    dockGeometry = readDock(bounds);
  }
  const { tiles, reach } = dockGeometry;
  const x = pointerX - bounds.left;
  const y = pointerY - bounds.top;
  for (const [index, { center, width }] of tiles.entries()) {
    const weight = (1 + Math.cos(Math.PI * clamp(Math.abs(x - center) / reach))) / 2;
    weights[index] = weight;
    growth[index] = width * maxMagnification * weight;
  }
  let anchor = 0;

  for (let index = 1; index < tiles.length; index++) {
    const left = tiles[index - 1];
    const right = tiles[index];
    const distance = right.center - left.center;
    const gap = distance - (left.width + right.width) / 2;
    const push = Math.max(0, (growth[index - 1] + growth[index]) / 2 - (gap - 6));
    shifts[index] = shifts[index - 1] + push;
    anchor += push * clamp((x - left.center) / distance);
  }

  for (const [index, link] of links.entries()) {
    const { center, centerY, width, height } = tiles[index];
    const weight = weights[index];
    const shift = shifts[index] - anchor;
    const rise = 4.8 * weight;
    const scale = 1 + maxMagnification * weight;
    link.style.setProperty("--dock-scale", scale.toFixed(3));
    link.style.setProperty("--dock-shift", shift.toFixed(2) + "px");
    link.style.setProperty("--dock-rise", rise.toFixed(2) + "px");
    link.style.setProperty("--dock-label-rise", (rise + height * (scale - 1)).toFixed(2) + "px");
    link.style.setProperty("--dock-light", weight.toFixed(3));
    // Anchor tilt to the untransformed link so crossing a raised edge stays stable.
    link.style.setProperty("--dock-aim-x", clamp(2 * (x - center) / width, -1, 1).toFixed(2));
    link.style.setProperty("--dock-aim-y", clamp(2 * (y - centerY) / height, -1, 1).toFixed(2));
  }
}

function paint() {
  frame = 0;
  if (!surface || root.matches(foreground)) {
    reset();
    return;
  }
  const bounds = surface.getBoundingClientRect();
  if (surface === dock) magnifyDock(bounds);
  surface.style.setProperty("--glass-x", (clamp((pointerX - bounds.left) / bounds.width) * 100).toFixed(1) + "%");
  surface.style.setProperty("--glass-y", (clamp((pointerY - bounds.top) / bounds.height) * 100).toFixed(1) + "%");
  surface.toggleAttribute("data-glass-hover", true);
}

function track(event) {
  if (!motion.matches || event.pointerType === "touch" || root.matches(foreground)) return;
  if (surface !== event.currentTarget) {
    reset();
    surface = event.currentTarget;
  }
  pointerX = event.clientX;
  pointerY = event.clientY;
  if (!frame) frame = requestAnimationFrame(paint);
}

function reset() {
  cancelAnimationFrame(frame);
  frame = 0;
  if (!surface) return;
  surface.removeAttribute("data-glass-hover");
  surface.style.removeProperty("--glass-x");
  surface.style.removeProperty("--glass-y");
  if (surface === dock) {
    for (const link of links) {
      for (const property of properties) link.style.removeProperty(property);
    }
  }
  surface = undefined;
}

function updateMotion() {
  dock.toggleAttribute("data-dock-motion", motion.matches);
  if (!motion.matches) reset();
}

if ("ResizeObserver" in window) {
  const resize = new ResizeObserver(() => { dockGeometry = undefined; });
  for (const link of links) resize.observe(link);
}

for (const element of surfaces) {
  element.addEventListener("pointerenter", track);
  element.addEventListener("pointermove", track);
  for (const type of ["pointerleave", "pointercancel"]) {
    element.addEventListener(type, () => {
      if (surface === element) reset();
    });
  }
}
for (const type of ["blur", "pagehide"]) window.addEventListener(type, reset);
for (const type of ["portfolio-stellar-will-start", "portfolio-theme-will-change"]) document.addEventListener(type, reset);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) reset();
});
motion.addEventListener("change", updateMotion);
updateMotion();
