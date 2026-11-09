const figure = document.querySelector(".current-frame");
const art = document.querySelector(".current-art");
const motion = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");

let x = 0;
let y = 0;
let targetX = 0;
let targetY = 0;
let frame = null;

function paint() {
  x += (targetX - x) * .14;
  y += (targetY - y) * .14;
  const moving = Math.abs(targetX - x) + Math.abs(targetY - y) > .003;
  if (!moving) {
    x = targetX;
    y = targetY;
  }
  art.style.setProperty("--art-x", `${x * 24}px`);
  art.style.setProperty("--art-y", `${y * 17}px`);
  art.style.setProperty("--art-rotation", `${x * 5}deg`);
  frame = moving ? requestAnimationFrame(paint) : null;
}

function point(event) {
  if (!motion.matches || event.pointerType === "touch") return;
  const bounds = figure.getBoundingClientRect();
  targetX = (event.clientX - bounds.left) / bounds.width - .5;
  targetY = (event.clientY - bounds.top) / bounds.height - .5;
  if (frame === null) frame = requestAnimationFrame(paint);
}

function reset() {
  targetX = 0;
  targetY = 0;
  if (frame === null) frame = requestAnimationFrame(paint);
}

figure.addEventListener("pointermove", point, { passive: true });
figure.addEventListener("pointerleave", reset);
motion.addEventListener("change", reset);
