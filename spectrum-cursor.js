import { currentPalette } from "./ascii-refraction.js";

const root = document.documentElement;
const mode = matchMedia("(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)");
const textSelector = [
  ".identity-name", ".pitch", ".background > p", ".dock-title",
  ".social-label", ".social-secondary a", ".section-title", ".expertise-group h3", ".skill dt", ".skill dd",
].join(", ");
const filter = document.querySelector("#cursor-etch");
const glyphs = "+*:/x=<>~.%";
const radius = 51;
const burstSize = 14;
const burstBanks = 3;
const passive = { passive: true };

if (filter && "animate" in Element.prototype) {
  const field = filter.querySelector("feImage");
  const erode = filter.querySelector("feMorphology");
  const echo = filter.querySelector("feOffset");
  const cursor = document.createElement("span");
  const lens = document.createElement("span");
  cursor.className = "spectrum-cursor";
  cursor.setAttribute("aria-hidden", "true");
  lens.className = "spectrum-cursor-lens";
  cursor.append(lens);
  document.body.append(cursor);

  const pointer = { x: 0, y: 0, target: null, pressed: false };
  const particles = [];
  let candidate = null;
  let etched = null;
  let geometry;
  let previous;
  let lastBurst;
  let frame = 0;
  let settle;
  let burstOffset = 0;

  function measure(node) {
    // Use the rendered lines so the empty end of a paragraph doesn't trigger the lens.
    const bounds = node.getBoundingClientRect();
    const range = document.createRange();
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const lines = [];
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (!text.data.trim()) continue;
      range.selectNodeContents(text);
      for (const line of range.getClientRects()) {
        if (line.width && line.height) lines.push(line);
      }
    }
    return { bounds, lines };
  }

  function setEtch(node) {
    if (etched === node) return;
    etched?.classList.remove("cursor-ink");
    etched = node;
    cursor.toggleAttribute("data-etch", Boolean(node));
    if (!node) return;
    const { width, height } = geometry.bounds;
    field.setAttribute("width", 2 * radius / width);
    field.setAttribute("height", 2 * radius / height);
    erode.setAttribute("radius", `${1.32 / width} ${1.32 / height}`);
    node.classList.add("cursor-ink");
  }

  function clearTarget() {
    setEtch(null);
    candidate = null;
    geometry = undefined;
    pointer.target = null;
    cursor.removeAttribute("data-link");
  }

  function hide() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    clearTimeout(settle);
    cursor.style.removeProperty("--cursor-stretch");
    root.removeAttribute("data-spectrum-cursor");
    cursor.removeAttribute("data-pressed");
    lens.classList.remove("is-glitch");
    clearTarget();
    for (const particle of particles) particle.animation?.cancel();
    previous = lastBurst = undefined;
  }

  function burst(x, y, now, dx, dy, speed) {
    if (!particles.length) {
      const fragment = document.createDocumentFragment();
      for (let index = 0; index < burstSize * burstBanks; index += 1) {
        const node = document.createElement("span");
        node.className = "cursor-particle";
        node.setAttribute("aria-hidden", "true");
        fragment.append(node);
        particles.push({ node });
      }
      document.body.append(fragment);
    }
    const palette = currentPalette();
    const offset = now * .008;
    const wake = Math.min(speed * 2.7, 32) / Math.max(speed, 1);
    lens.classList.add("is-glitch");
    for (let index = 0; index < burstSize; index += 1) {
      const particle = particles[burstOffset + index];
      const { node } = particle;
      const angle = offset + index * 2 * Math.PI / burstSize;
      const distance = 36 + (index * 17 % 48);
      const xTravel = Math.cos(angle) * distance - dx * wake;
      const yTravel = Math.sin(angle) * distance - dy * wake;
      const size = .84 + (index % 5) * .15;
      node.textContent = glyphs[(index + Math.floor(offset)) % glyphs.length];
      node.style.left = `${x}px`;
      node.style.top = `${y}px`;
      node.style.setProperty("--particle-ink", palette[2 + (index * 3 + Math.floor(offset)) % (palette.length - 2)]);
      particle.animation?.cancel();
      particle.animation = node.animate([
        { opacity: 0, transform: `translate3d(${xTravel * .16}px, ${yTravel * .16}px, 0) rotate(0deg) scale(${size * .66})` },
        { opacity: 1, transform: `translate3d(${xTravel * .57}px, ${yTravel * .57}px, 0) rotate(${xTravel * .18}deg) scale(${size})`, offset: .24 },
        { opacity: .72, offset: .5 },
        { opacity: 0, transform: `translate3d(${xTravel}px, ${yTravel}px, 0) rotate(${xTravel * .62}deg) scale(${size * .57})` },
      ], { duration: 430 + index % 4 * 37, easing: "cubic-bezier(.16, .63, .29, 1)" });
    }
    burstOffset = (burstOffset + burstSize) % particles.length;
    lastBurst = { x, y, time: now };
  }

  function paint(now) {
    frame = 0;
    const { x, y, target, pressed } = pointer;
    if (!target) return;
    let text = pressed ? null : target.closest(textSelector);
    if (text?.closest(".arrival-inked, .arrival-trace, .arrival-released")) text = null;
    if (text !== candidate) {
      candidate = text;
      geometry = text ? measure(text) : undefined;
    }
    const onInk = geometry?.lines.some(line => x >= line.left - 3 && x <= line.right + 3
      && y >= line.top - 3 && y <= line.bottom + 3);

    const dx = previous ? x - previous.x : 0;
    const dy = previous ? y - previous.y : 0;
    const speed = Math.hypot(dx, dy);
    cursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    if (speed > .8) {
      cursor.style.setProperty("--cursor-angle", `${Math.atan2(dy, dx)}rad`);
      cursor.style.setProperty("--cursor-stretch", 1 + Math.min(.18, speed * .012));
      clearTimeout(settle);
      settle = setTimeout(() => {
        cursor.style.removeProperty("--cursor-stretch");
        if (etched) {
          echo.setAttribute("dx", .9 / geometry.bounds.width);
          echo.setAttribute("dy", .45 / geometry.bounds.height);
        }
      }, 70);
    }
    cursor.toggleAttribute("data-link", Boolean(target.closest("a[href], button")));
    cursor.toggleAttribute("data-pressed", pressed);
    root.toggleAttribute("data-spectrum-cursor", true);

    const entering = Boolean(onInk && text !== etched);
    if (onInk) {
      const { left, top, width, height } = geometry.bounds;
      field.setAttribute("x", (x - left - radius) / width);
      field.setAttribute("y", (y - top - radius) / height);
      const fringe = Math.min(speed * .46, 5.3) / Math.max(speed, 1);
      echo.setAttribute("dx", (.9 - dx * fringe) / width);
      echo.setAttribute("dy", (.45 - dy * fringe) / height);
      setEtch(text);
      if (!lastBurst || (now - lastBurst.time >= 102
        && (entering || Math.hypot(x - lastBurst.x, y - lastBurst.y) >= 18))) burst(x, y, now, dx, dy, speed);
    } else {
      setEtch(null);
    }
    previous = { x, y };
  }

  function track(event) {
    const { target, pointerType, isPrimary, clientX, clientY, buttons } = event;
    if (!mode.matches || document.hidden || root.matches("[data-arrival], [data-theme-transition], [data-theme-shift]")
      || pointerType !== "mouse" || !isPrimary || !(target instanceof Element)
      || target.closest("input, textarea, select, [contenteditable]")) {
      hide();
      return;
    }
    pointer.x = clientX;
    pointer.y = clientY;
    pointer.target = target;
    pointer.pressed = buttons !== 0;
    if (!frame) frame = requestAnimationFrame(paint);
  }

  lens.addEventListener("animationend", () => lens.classList.remove("is-glitch"));
  for (const type of ["pointermove", "pointerdown", "pointerup"]) window.addEventListener(type, track, passive);
  window.addEventListener("pointerout", event => { if (!event.relatedTarget) hide(); }, passive);
  for (const type of ["pointercancel", "blur", "pagehide", "keydown"]) window.addEventListener(type, hide, passive);
  for (const type of ["scroll", "resize"]) window.addEventListener(type, clearTarget, passive);
  document.addEventListener("visibilitychange", () => { if (document.hidden) hide(); });
  document.fonts?.ready.then(clearTarget);
  mode.addEventListener("change", hide);
}
