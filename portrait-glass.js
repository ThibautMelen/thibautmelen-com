const bubble = document.querySelector(".portrait-bubble");
const optics = document.querySelector("#portrait-glass");
const root = document.documentElement;
const motion = matchMedia("(prefers-reduced-motion: no-preference)");
const contrast = matchMedia("(forced-colors: active)");
const clamp = (value) => Math.max(-1, Math.min(1, value));

function createScan(canvas) {
  const cells = 20;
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

  function paint(edge, origin, tones) {
    context.clearRect(0, 0, canvas.width, canvas.height);
    for (let row = 0; row < cells; row++) {
      for (let col = 0; col < cells; col++) {
        const rx = (col + .5) / cells - origin.x;
        const ry = (row + .5) / cells - origin.y;
        const distance = Math.hypot(rx, ry) / origin.radius - edge;
        const feather = Math.max(0, 1 - Math.abs(distance) / .17);
        const intensity = feather * feather * (3 - 2 * feather);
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
        const angle = (Math.atan2(ry, rx) + Math.PI) / (2 * Math.PI);
        const color = colors[Math.floor(angle * colors.length + edge * 2 + 1) % colors.length];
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
  let scan, tones, origin, progress = 0, scanVelocity = 0;

  function prepareOptics() {
    if (opticsRequested) return;
    opticsRequested = true;
    const map = new Image();
    map.src = field.dataset.href;
    map.decode().then(() => {
      field.setAttribute("href", field.dataset.href);
      bubble.dataset.avatarOptics = "";
      if (aim.level) schedule();
    }, () => {});
    const surround = surroundSource.content.firstElementChild.cloneNode(true);
    surroundSource.replaceWith(surround);
    surround.decode().then(() => {
      bubble.dataset.avatarSurround = "";
      if (aim.level) schedule();
    }, () => {});
  }

  function prepareProfile() {
    if (profileRequested) return;
    profileRequested = true;
    const profile = profileSource.content.firstElementChild.cloneNode(true);
    canvas.before(profile);
    profile.decode().then(() => {
      bubble.dataset.avatarProfile = "";
      prepareScan(profile);
    }, () => {
      profile.remove();
      original.decode().then(() => prepareScan(original), () => {});
    });
  }

  function prepareScan(image) {
    scan ??= createScan(canvas);
    // A decoded photo can still be revealed when canvas is unavailable.
    tones = scan ? scan.read(image) : [];
    if (activePointer?.pointerType === "touch" && releaseAt) {
      releaseAt = Math.max(releaseAt, performance.now() + 820);
    }
    if (motion.matches && aim.level) schedule();
  }

  function paintPreview() {
    const edge = progress * 1.3 - .16;
    const scanning = progress > 0 && progress < 1;
    bubble.style.setProperty("--avatar-preview-opacity", progress > 0 ? "1" : "0");
    bubble.style.setProperty("--avatar-scan-edge", `${edge * 100}%`);
    bubble.toggleAttribute("data-avatar-scanning", scanning);
    bubble.toggleAttribute("data-avatar-photo", edge >= 1.09 && bubble.hasAttribute("data-avatar-profile"));
    if (scanning) scan?.paint(edge, origin, tones);
  }

  function advanceScan(target, delta) {
    if (progress === target && !scanVelocity) return;
    // Keep the same velocity when the pointer reverses the reveal halfway through.
    const time = delta / 1000;
    const response = target ? 13 : 17;
    const distance = progress - target;
    const momentum = scanVelocity + response * distance;
    const decay = Math.exp(-response * time);
    progress = Math.max(0, Math.min(1, target + (distance + momentum * time) * decay));
    scanVelocity = (scanVelocity - response * momentum * time) * decay;
    if (Math.abs(progress - target) < .008 && Math.abs(scanVelocity) < .12) {
      progress = target;
      scanVelocity = 0;
    }
    paintPreview();
  }

  const rest = { x: 0, y: 0, level: 0, pressure: 0 };
  const channels = Object.keys(rest);
  const properties = [
    "--avatar-x", "--avatar-y", "--avatar-scale-x", "--avatar-scale-y", "--avatar-zoom",
    "--avatar-light-x", "--avatar-light-y", "--avatar-rim-angle",
    "--avatar-level", "--avatar-focus-x", "--avatar-focus-y", "--avatar-glint",
    "--avatar-preview-opacity", "--avatar-scan-edge", "--avatar-scan-origin",
  ];
  const current = { ...rest };
  const aim = { ...rest };
  let activePointer, releaseAt, frame = 0, previous = 0;

  function reset() {
    if (!frame && !bubble.hasAttribute("data-avatar-active")) return;
    cancelAnimationFrame(frame);
    frame = previous = 0;
    progress = scanVelocity = 0;
    origin = undefined;
    activePointer = releaseAt = undefined;
    Object.assign(current, rest);
    Object.assign(aim, rest);
    bubble.removeAttribute("data-avatar-active");
    bubble.removeAttribute("data-avatar-scanning");
    bubble.removeAttribute("data-avatar-photo");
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
    advanceScan(target, delta);

    if (!aim.level && error < .008 && !progress) {
      reset();
      return;
    }

    const { x, y, level, pressure } = current;
    const wave = Math.sin(progress * Math.PI);
    const scale = 1 + level * .27 + wave * .038 - pressure * .095;
    const bend = (Math.abs(x) - Math.abs(y)) * level * .025;
    const values = [
      `${x * 2.9}px`, `${y * 2.7}px`, scale + bend, scale - bend,
      1 + level * .21 + pressure * .065,
      `${31 + x * 25}%`, `${12 + y * 12}%`, `${-48 + x * 31 + y * 15 + wave * 24}deg`,
      level, `${50 + x * 29}%`, `${50 + y * 29}%`, .82 - progress * .33 + wave * .17,
    ];
    values.forEach((value, index) => bubble.style.setProperty(properties[index], value));
    if (bubble.matches("[data-avatar-optics][data-avatar-surround]:not([data-avatar-photo])")) {
      offset.setAttribute("dx", x * .145);
      offset.setAttribute("dy", y * .145);
      displacement.setAttribute("scale", level * .24 + pressure * .10);
    }
    bubble.dataset.avatarActive = "";

    previous = now;
    if (error > .008 || releaseAt || progress !== target || scanVelocity) schedule();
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
    if (!origin) {
      const x = .5 + aim.x * .31;
      const y = .5 + aim.y * .31;
      origin = { x, y, radius: Math.hypot(Math.max(x, 1 - x), Math.max(y, 1 - y)) };
      bubble.style.setProperty("--avatar-scan-origin", `${x * 100}% ${y * 100}%`);
    }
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
    if (event.pointerType === "touch") releaseAt = performance.now() + 1000;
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
  document.addEventListener("portfolio-stellar-portrait-return", ({ detail: pointer }) => {
    if (bubble.contains(document.elementFromPoint(pointer.clientX, pointer.clientY))) track(pointer);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) reset();
  });
  motion.addEventListener("change", reset);
  contrast.addEventListener("change", reset);
}
