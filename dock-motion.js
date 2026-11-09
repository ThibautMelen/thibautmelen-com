const dock = document.querySelector(".dock");
const links = [...dock.querySelectorAll(".dock-link")];
const motion = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
const properties = ["--dock-scale", "--dock-shift", "--dock-rise", "--dock-label-rise"];
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
let pointerX;
let frame = 0;

function paint() {
  frame = 0;
  // Measure the stationary link boxes, never the moving artwork inside them.
  const bounds = dock.getBoundingClientRect();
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
  dock.style.setProperty("--dock-pointer", (clamp((pointerX - bounds.left) / bounds.width) * 100).toFixed(1) + "%");
  dock.setAttribute("data-dock-hover", "");
}

function track(event) {
  if (!motion.matches || event.pointerType === "touch") return;
  pointerX = event.clientX;
  if (!frame) frame = requestAnimationFrame(paint);
}

function reset() {
  cancelAnimationFrame(frame);
  frame = 0;
  dock.removeAttribute("data-dock-hover");
  dock.style.removeProperty("--dock-pointer");
  for (const link of links) {
    for (const property of properties) link.style.removeProperty(property);
  }
}

function updateMotion() {
  dock.toggleAttribute("data-dock-motion", motion.matches);
  if (!motion.matches) reset();
}

dock.addEventListener("pointerenter", track);
dock.addEventListener("pointermove", track);
dock.addEventListener("pointerleave", reset);
dock.addEventListener("pointercancel", reset);
window.addEventListener("blur", reset);
motion.addEventListener("change", updateMotion);
updateMotion();
