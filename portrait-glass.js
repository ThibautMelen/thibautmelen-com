const bubble = document.querySelector(".portrait-bubble");
const optics = document.querySelector("#portrait-glass");
const root = document.documentElement;
const motion = matchMedia("(prefers-reduced-motion: no-preference)");
const contrast = matchMedia("(forced-colors: active)");
const clamp = (value) => Math.max(-1, Math.min(1, value));

if (bubble && optics) {
  const field = optics.querySelector("feImage");
  const offset = optics.querySelector("feOffset");
  const displacement = optics.querySelector("feDisplacementMap");
  const surroundSource = bubble.querySelector(".portrait-surround-source");
  let opticsRequested = false;

  function prepareOptics() {
    if (opticsRequested) return;
    opticsRequested = true;
    const map = new Image();
    map.src = field.dataset.href;
    map.decode().then(() => {
      field.setAttribute("href", field.dataset.href);
      bubble.dataset.avatarOptics = "";
    }, () => {});
    const surround = surroundSource.content.firstElementChild.cloneNode(true);
    surroundSource.replaceWith(surround);
    surround.decode().then(() => { bubble.dataset.avatarSurround = ""; }, () => {});
  }

  const rest = { x: 0, y: 0, level: 0, pressure: 0 };
  const channels = Object.keys(rest);
  const properties = [
    "--avatar-x", "--avatar-y", "--avatar-scale", "--avatar-zoom",
    "--avatar-light-x", "--avatar-light-y", "--avatar-rim-angle",
    "--avatar-level", "--avatar-focus-x", "--avatar-focus-y",
  ];
  const current = { ...rest };
  const aim = { ...rest };
  let activePointer, releaseAt, frame = 0, previous = 0;

  function reset() {
    if (!frame && !bubble.hasAttribute("data-avatar-active")) return;
    cancelAnimationFrame(frame);
    frame = previous = 0;
    activePointer = releaseAt = undefined;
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
      activePointer = releaseAt = undefined;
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
      `${x * 2.9}px`, `${y * 2.7}px`, 1 + level * .083 - pressure * .105, 1 + level * .21 + pressure * .065,
      `${34 + x * 31}%`, `${17 + y * 19}%`, `${-48 + x * 31 + y * 15}deg`,
      level, `${50 + x * 29}%`, `${50 + y * 29}%`,
    ];
    properties.forEach((property, index) => bubble.style.setProperty(property, values[index]));
    offset.setAttribute("dx", x * .145);
    offset.setAttribute("dy", y * .145);
    displacement.setAttribute("scale", level * .24 + pressure * .10);
    bubble.dataset.avatarActive = "";

    previous = now;
    if (error > .008 || releaseAt) schedule();
    else previous = 0;
  }

  function aimAt({ clientX, clientY }) {
    const { left, top, width, height } = bubble.getBoundingClientRect();
    if (!width || !height) return false;
    aim.x = clamp((clientX - left) / width * 2 - 1);
    aim.y = clamp((clientY - top) / height * 2 - 1);
    aim.level = 1;
    return true;
  }

  function track(event) {
    if (!event.isPrimary || !motion.matches || contrast.matches || document.hidden
      || root.matches("[data-arrival], [data-theme-transition], [data-theme-shift], [data-stellar-wave]")) return;
    const touch = event.pointerType === "touch";
    if (touch && event.type !== "pointerdown" && activePointer?.pointerId !== event.pointerId) return;
    if (!aimAt(event)) return;
    prepareOptics();
    activePointer = event;
    releaseAt = undefined;
    aim.pressure = event.type === "pointerdown" || touch || event.buttons ? 1 : 0;
    schedule();
  }

  function release() {
    activePointer = releaseAt = undefined;
    Object.assign(aim, rest);
    schedule();
  }

  function refreshHover() {
    if (!activePointer) return;
    const { clientX, clientY, pointerType } = activePointer;
    if (pointerType === "touch") {
      reset();
      return;
    }
    // The page can move under a stationary pointer.
    if (bubble.contains(document.elementFromPoint(clientX, clientY)) && aimAt(activePointer)) schedule();
    else release();
  }

  const passive = { passive: true };
  for (const type of ["pointerenter", "pointermove", "pointerdown"]) {
    bubble.addEventListener(type, track, passive);
  }
  bubble.addEventListener("pointerup", (event) => {
    if (activePointer?.pointerId !== event.pointerId) return;
    aim.pressure = 0;
    if (event.pointerType === "touch") releaseAt = performance.now() + 115;
    schedule();
  }, passive);
  bubble.addEventListener("pointerleave", (event) => {
    if (activePointer?.pointerId === event.pointerId && event.pointerType !== "touch") release();
  }, passive);
  bubble.addEventListener("pointercancel", reset, passive);
  bubble.addEventListener("lostpointercapture", (event) => {
    if (activePointer?.pointerId === event.pointerId && !releaseAt) reset();
  }, passive);
  for (const type of ["scroll", "resize"]) window.addEventListener(type, refreshHover, passive);
  for (const type of ["blur", "pagehide"]) {
    window.addEventListener(type, reset, passive);
  }
  for (const type of ["portfolio-stellar-will-start", "portfolio-theme-will-change"]) {
    document.addEventListener(type, reset);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) reset();
  });
  motion.addEventListener("change", reset);
  contrast.addEventListener("change", reset);
}
