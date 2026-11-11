const bubble = document.querySelector(".portrait-bubble");
const optics = document.querySelector("#portrait-glass");
const root = document.documentElement;
const motion = matchMedia("(prefers-reduced-motion: no-preference)");
const contrast = matchMedia("(forced-colors: active)");
const clamp = (value) => Math.max(-1, Math.min(1, value));

function createScan(canvas) {
  const cells = 16;
  const sample = document.createElement("canvas");
  sample.width = sample.height = cells;
  const sampler = sample.getContext("2d", { willReadFrequently: true });
  const context = canvas.getContext("2d");
  if (!sampler || !context) return;

  const cell = canvas.width / cells;
  const glyphs = " .:~+x*#%@";
  const colors = ["#70deff", "#91a5ff", "#c49dff", "#ffa0d1", "#ffca91"];
  context.font = `600 ${cell * 1.05}px ui-monospace, monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineWidth = .9;

  function read(image) {
    sampler.drawImage(image, 0, 0, cells, cells);
    const { data } = sampler.getImageData(0, 0, cells, cells);
    return Array.from({ length: cells * cells }, (_, index) => {
      const offset = index * 4;
      return (data[offset] * .213 + data[offset + 1] * .715 + data[offset + 2] * .072) / 255;
    });
  }

  function paint(edge, tones) {
    context.clearRect(0, 0, canvas.width, canvas.height);
    for (let row = 0; row < cells; row++) {
      for (let col = 0; col < cells; col++) {
        const distance = (col + row + 1) / (2 * cells) - edge;
        const intensity = Math.max(0, 1 - Math.abs(distance) / .2);
        if (!intensity) continue;

        const index = row * cells + col;
        const tone = tones[index];
        const dx = tones[row * cells + Math.min(cells - 1, col + 1)]
          - tones[row * cells + Math.max(0, col - 1)];
        const dy = tones[Math.min(cells - 1, row + 1) * cells + col]
          - tones[Math.max(0, row - 1) * cells + col];
        const edgeStrength = Math.hypot(dx, dy);
        const x = (col + .5) * cell;
        const y = (row + .5) * cell;
        const color = colors[(Math.floor((col + 2 * row) / 4) + 1) % colors.length];
        context.fillStyle = context.strokeStyle = color;
        context.globalAlpha = intensity * .93;
        context.fillText(glyphs[Math.round((1 - tone) * (glyphs.length - 1))], x, y);
        if (edgeStrength > .16) {
          const length = cell * .62;
          context.globalAlpha = intensity * Math.min(.95, edgeStrength * 1.8);
          context.beginPath();
          context.moveTo(x - dy / edgeStrength * length, y + dx / edgeStrength * length);
          context.lineTo(x + dy / edgeStrength * length, y - dx / edgeStrength * length);
          context.stroke();
        }
      }
    }
  }

  return { read, paint };
}

if (bubble && optics) {
  const field = optics.querySelector("feImage");
  const offset = optics.querySelector("feOffset");
  const displacement = optics.querySelector("feDisplacementMap");
  const surroundSource = bubble.querySelector(".portrait-surround-source");
  const profileSource = bubble.querySelector(".portrait-preview-source");
  const original = bubble.querySelector(".portrait");
  const canvas = bubble.querySelector(".portrait-scan");
  let opticsRequested = false;
  let profileRequested = false;
  let scan, tones, progress = 0;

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

  function prepareProfile() {
    if (profileRequested) return;
    profileRequested = true;
    const profile = profileSource.content.firstElementChild.cloneNode(true);
    canvas.before(profile);
    profile.decode().then(() => prepareScan(profile), () => {
      profile.remove();
      original.decode().then(() => prepareScan(original), () => {});
    });
  }

  function prepareScan(image) {
    scan ??= createScan(canvas);
    // A decoded photo can still be revealed when canvas is unavailable.
    tones = scan ? scan.read(image) : [];
    if (motion.matches && aim.level) schedule();
  }

  function paintPreview() {
    const edge = progress * 1.36 - .18;
    const scanning = progress > 0 && progress < 1;
    bubble.style.setProperty("--avatar-preview-opacity", progress > 0 ? "1" : "0");
    bubble.style.setProperty("--avatar-scan-edge", `${edge * 100}%`);
    bubble.toggleAttribute("data-avatar-scanning", scanning);
    if (scanning) scan?.paint(edge, tones);
  }

  const rest = { x: 0, y: 0, level: 0, pressure: 0 };
  const channels = Object.keys(rest);
  const properties = [
    "--avatar-x", "--avatar-y", "--avatar-scale", "--avatar-zoom",
    "--avatar-light-x", "--avatar-light-y", "--avatar-rim-angle",
    "--avatar-level", "--avatar-focus-x", "--avatar-focus-y",
    "--avatar-preview-opacity", "--avatar-scan-edge",
  ];
  const current = { ...rest };
  const aim = { ...rest };
  let activePointer, releaseAt, frame = 0, previous = 0;

  function reset() {
    if (!frame && !bubble.hasAttribute("data-avatar-active")) return;
    cancelAnimationFrame(frame);
    frame = previous = 0;
    progress = 0;
    activePointer = releaseAt = undefined;
    Object.assign(current, rest);
    Object.assign(aim, rest);
    bubble.removeAttribute("data-avatar-active");
    bubble.removeAttribute("data-avatar-scanning");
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
    const target = tones ? aim.level : 0;
    const remaining = target - progress;
    if (remaining) {
      const step = delta / (remaining > 0 ? 520 : 370);
      progress += Math.sign(remaining) * Math.min(Math.abs(remaining), step);
      paintPreview();
    }

    if (!aim.level && error < .008 && !progress) {
      reset();
      return;
    }

    const { x, y, level, pressure } = current;
    const values = [
      `${x * 2.9}px`, `${y * 2.7}px`, 1 + level * .29 - pressure * .09, 1 + level * .21 + pressure * .065,
      `${34 + x * 31}%`, `${17 + y * 19}%`, `${-48 + x * 31 + y * 15}deg`,
      level, `${50 + x * 29}%`, `${50 + y * 29}%`,
    ];
    values.forEach((value, index) => bubble.style.setProperty(properties[index], value));
    offset.setAttribute("dx", x * .145);
    offset.setAttribute("dy", y * .145);
    displacement.setAttribute("scale", level * .24 + pressure * .10);
    bubble.dataset.avatarActive = "";

    previous = now;
    if (error > .008 || releaseAt || progress !== target) schedule();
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
    if (!event.isPrimary || contrast.matches || document.hidden
      || root.matches("[data-arrival], [data-theme-transition], [data-theme-shift], [data-stellar-wave]")) return;
    const touch = event.pointerType === "touch";
    if (touch && event.type !== "pointerdown" && activePointer?.pointerId !== event.pointerId) return;
    prepareProfile();
    if (!motion.matches) return;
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
    if (event.pointerType === "touch") releaseAt = performance.now() + 690;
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
