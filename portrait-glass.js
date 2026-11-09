const bubble = document.querySelector(".portrait-bubble");
const optics = document.querySelector("#portrait-glass");
const motion = matchMedia("(prefers-reduced-motion: no-preference)");
const contrast = matchMedia("(forced-colors: active)");
const clamp = (value) => Math.max(-1, Math.min(1, value));

if (bubble && optics) {
  const field = optics.querySelector("feImage");
  const offset = optics.querySelector("feOffset");
  const displacement = optics.querySelector("feDisplacementMap");
  const map = new Image();
  map.src = field.getAttribute("href");
  map.decode().then(() => { bubble.dataset.avatarOptics = ""; }, () => {});

  const rest = { x: 0, y: 0, level: 0, pressure: 0 };
  const channels = Object.keys(rest);
  const properties = [
    "--avatar-x", "--avatar-y", "--avatar-scale", "--avatar-zoom",
    "--avatar-light-x", "--avatar-light-y", "--avatar-rim-angle",
  ];
  const current = { ...rest };
  const aim = { ...rest };
  let pointer, releaseAt, frame = 0, previous = 0;

  function reset() {
    if (!frame && !bubble.hasAttribute("data-avatar-active")) return;
    cancelAnimationFrame(frame);
    frame = previous = 0;
    pointer = releaseAt = undefined;
    Object.assign(current, rest);
    Object.assign(aim, rest);
    bubble.removeAttribute("data-avatar-active");
    for (const property of properties) bubble.style.removeProperty(property);
    offset.setAttribute("dx", "0");
    offset.setAttribute("dy", "0");
    displacement.setAttribute("scale", "0");
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(animate);
  }

  function animate(now) {
    frame = 0;
    if (releaseAt && now >= releaseAt) {
      pointer = releaseAt = undefined;
      Object.assign(aim, rest);
    }

    const delta = previous ? Math.min(34, now - previous) : 16;
    const ease = 1 - Math.exp(-delta / (aim.pressure ? 38 : 58));
    let error = 0;
    for (const key of channels) {
      current[key] += (aim[key] - current[key]) * ease;
      error = Math.max(error, Math.abs(aim[key] - current[key]));
    }
    if (!aim.level && error < .008) {
      reset();
      return;
    }

    const { x, y, level, pressure } = current;
    const values = [
      `${x * 2.55}px`, `${y * 2.25}px`, 1 + level * .064 - pressure * .09, 1 + level * .09 + pressure * .04,
      `${28 + x * 27}%`, `${15 + y * 22}%`, `${-48 + x * 28 + y * 13}deg`,
    ];
    properties.forEach((property, index) => bubble.style.setProperty(property, values[index]));
    offset.setAttribute("dx", x * .11);
    offset.setAttribute("dy", y * .11);
    displacement.setAttribute("scale", level * .22 + pressure * .09);
    bubble.dataset.avatarActive = "";

    previous = now;
    if (error > .008 || releaseAt) schedule();
    else previous = 0;
  }

  function track(event) {
    if (!event.isPrimary || !motion.matches || contrast.matches || document.hidden) return;
    const touch = event.pointerType === "touch";
    if (touch && event.type !== "pointerdown" && pointer !== event.pointerId) return;
    const { left, top, width, height } = bubble.getBoundingClientRect();
    if (!width || !height) return;
    pointer = event.pointerId;
    releaseAt = undefined;
    aim.x = clamp((event.clientX - left) / width * 2 - 1);
    aim.y = clamp((event.clientY - top) / height * 2 - 1);
    aim.level = 1;
    aim.pressure = event.type === "pointerdown" || touch || event.buttons ? 1 : 0;
    schedule();
  }

  const passive = { passive: true };
  for (const type of ["pointerenter", "pointermove", "pointerdown"]) {
    bubble.addEventListener(type, track, passive);
  }
  bubble.addEventListener("pointerup", (event) => {
    if (pointer !== event.pointerId) return;
    aim.pressure = 0;
    if (event.pointerType === "touch") releaseAt = performance.now() + 115;
    schedule();
  }, passive);
  bubble.addEventListener("pointerleave", (event) => {
    if (pointer !== event.pointerId || event.pointerType === "touch") return;
    pointer = undefined;
    Object.assign(aim, rest);
    schedule();
  }, passive);
  bubble.addEventListener("pointercancel", reset, passive);
  bubble.addEventListener("lostpointercapture", (event) => {
    if (pointer === event.pointerId && !releaseAt) reset();
  }, passive);
  for (const type of ["scroll", "resize", "blur", "pagehide"]) {
    window.addEventListener(type, reset, passive);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) reset();
  });
  motion.addEventListener("change", reset);
  contrast.addEventListener("change", reset);
}
