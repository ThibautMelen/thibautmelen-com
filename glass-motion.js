const dock = document.querySelector(".dock");
const links = [...dock.querySelectorAll(".dock-link")];
const surfaces = document.querySelectorAll(".dock, .social-link");
const motion = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
const properties = ["--dock-scale", "--dock-shift", "--dock-rise", "--dock-label-rise"];
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
let surface;
let pointerX;
let pointerY;
let frame = 0;

function magnifyDock() {
  // Measure the stationary link boxes, never the moving artwork inside them.
  const tiles = links.map((link) => {
    const { left, width, height } = link.getBoundingClientRect();
    return { center: left + width / 2, width, height };
  });
  const pitch = (tiles.at(-1).center - tiles[0].center) / (tiles.length - 1);
  const reach = pitch * 1.62;
  const weights = tiles.map(({ center }) => (1 + Math.cos(Math.PI * clamp(Math.abs(pointerX - center) / reach))) / 2);
  const growth = tiles.map(({ width }, index) => width * .24 * weights[index]);
  const shifts = [0];
  let anchor = 0;

  for (let index = 1; index < tiles.length; index++) {
    const left = tiles[index - 1];
    const right = tiles[index];
    const distance = right.center - left.center;
    const gap = distance - (left.width + right.width) / 2;
    const push = Math.max(0, (growth[index - 1] + growth[index]) / 2 - (gap - 6));
    shifts.push(shifts[index - 1] + push);
    anchor += push * clamp((pointerX - left.center) / distance);
  }

  for (const [index, link] of links.entries()) {
    const weight = weights[index];
    const rise = 4 * weight;
    const scale = 1 + .24 * weight;
    link.style.setProperty("--dock-scale", scale.toFixed(3));
    link.style.setProperty("--dock-shift", (shifts[index] - anchor).toFixed(2) + "px");
    link.style.setProperty("--dock-rise", rise.toFixed(2) + "px");
    link.style.setProperty("--dock-label-rise", (rise + tiles[index].height * (scale - 1)).toFixed(2) + "px");
  }
}

function paint() {
  frame = 0;
  const bounds = surface.getBoundingClientRect();
  if (surface === dock) magnifyDock();
  surface.style.setProperty("--glass-x", (clamp((pointerX - bounds.left) / bounds.width) * 100).toFixed(1) + "%");
  surface.style.setProperty("--glass-y", (clamp((pointerY - bounds.top) / bounds.height) * 100).toFixed(1) + "%");
  surface.setAttribute("data-glass-hover", "");
}

function track(event) {
  if (!motion.matches || event.pointerType === "touch") return;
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
document.addEventListener("visibilitychange", () => {
  if (document.hidden) reset();
});
motion.addEventListener("change", updateMotion);
updateMotion();
