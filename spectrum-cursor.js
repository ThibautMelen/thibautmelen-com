import { currentPalette } from "./ascii-refraction.js";

const root = document.documentElement;
const mode = matchMedia("(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)");
const transitionAttributes = ["data-arrival", "data-theme-transition", "data-theme-shift"];
const transitionSelector = transitionAttributes.map(attribute => `[${attribute}]`).join(", ");
const titleSelector = "h1, h2, h3, h4, h5, h6, .pitch, .dock-title";
const textSelector = [
  titleSelector, ".background > p", ".social-label", ".social-secondary a", ".skill dt", ".skill dd",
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
  const shell = document.createElement("span");
  const lens = document.createElement("span");
  const chromatic = document.createElement("span");
  const hand = document.querySelector("#cursor-hand")?.content.firstElementChild?.cloneNode(true);
  const ring = document.createElement("span");
  cursor.className = "spectrum-cursor";
  cursor.setAttribute("aria-hidden", "true");
  shell.className = "spectrum-cursor-shell";
  lens.className = "spectrum-cursor-lens";
  chromatic.className = "cursor-chromatic";
  ring.className = "cursor-pop-ring";
  ring.setAttribute("aria-hidden", "true");
  lens.append(chromatic);
  shell.append(lens);
  if (hand) shell.append(hand);
  cursor.append(shell);
  document.body.append(cursor, ring);

  const pointer = { x: 0, y: 0, target: null, pressed: false };
  const particles = [];
  let candidate = null;
  let etched = null;
  let geometry;
  let previous;
  let lastBurst;
  let frame = 0;
  let needsHitTest = false;
  let settle;
  let direction;
  let turnAt = -Infinity;
  let burstOffset = 0;
  let lastMouseUp = -Infinity;
  let reform;
  let shockwave;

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
    node?.classList.add("cursor-ink");
  }

  function clearTarget() {
    setEtch(null);
    candidate = null;
    geometry = undefined;
    needsHitTest = false;
    pointer.target = null;
    cursor.removeAttribute("data-link");
    cursor.removeAttribute("data-portrait");
  }

  function resetOptics() {
    cursor.style.removeProperty("--cursor-stretch");
    cursor.style.removeProperty("--cursor-split");
    cursor.style.removeProperty("--cursor-split-alpha");
    cursor.style.removeProperty("--cursor-scroll-drift");
    direction = undefined;
    turnAt = -Infinity;
  }

  function shapeLens(dx, dy, distance, scrollDy, now) {
    if (distance <= .8 && Math.abs(scrollDy) <= .8) return;
    const elapsed = Math.max(8, Math.min(40, now - previous.time));
    const power = Math.max(0, Math.min(1, distance / elapsed - .06));
    const nextAngle = Math.atan2(distance > .8 ? dy : scrollDy, dx);
    if (direction !== undefined && power > .22 && Math.cos(nextAngle - direction) < .55) turnAt = now;
    direction = nextAngle;
    const kick = Math.max(0, 1 - (now - turnAt) / 115);
    const stretch = Math.min(.60, power * .56 + kick * .09);
    const split = Math.min(9.5, power * 5.9 + kick * 4.2);

    cursor.style.setProperty("--cursor-angle", `${direction}rad`);
    cursor.style.setProperty("--cursor-stretch", 1 + stretch);
    cursor.style.setProperty("--cursor-split", `${split}px`);
    cursor.style.setProperty("--cursor-split-alpha", Math.min(.96, power * .75 + kick * .44));
    if (scrollDy) {
      const drift = Math.max(-7, Math.min(7, scrollDy * .32));
      cursor.style.setProperty("--cursor-scroll-drift", `${drift}px`);
    }
    clearTimeout(settle);
    settle = setTimeout(() => {
      resetOptics();
      if (etched) {
        echo.setAttribute("dx", .9 / geometry.bounds.width);
        echo.setAttribute("dy", .45 / geometry.bounds.height);
      }
    }, 105);
  }

  function hide() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    clearTimeout(settle);
    resetOptics();
    root.removeAttribute("data-spectrum-cursor");
    cursor.removeAttribute("data-pressed");
    lens.classList.remove("is-glitch");
    clearTarget();
    reform?.cancel();
    shockwave?.cancel();
    for (const particle of particles) particle.animation?.cancel();
    lastMouseUp = -Infinity;
    previous = lastBurst = undefined;
  }

  function burst(x, y, now, dx, dy, speed, shatter = false) {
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
    lens.classList.toggle("is-glitch", !shatter);
    for (let index = 0; index < burstSize; index += 1) {
      const particle = particles[burstOffset + index];
      const { node } = particle;
      const angle = offset + index * 2 * Math.PI / burstSize;
      const distance = shatter ? 47 + (index * 17 % 50) : 36 + (index * 17 % 48);
      const xTravel = Math.cos(angle) * distance - dx * wake;
      const yTravel = Math.sin(angle) * distance - dy * wake;
      const size = .84 + (index % 5) * .15;
      const glass = shatter && index % 3 !== 0;
      node.toggleAttribute("data-fragment", glass);
      node.textContent = glass ? "" : glyphs[(index + Math.floor(offset)) % glyphs.length];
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
    if (root.matches(transitionSelector)) return;
    const retarget = needsHitTest;
    needsHitTest = false;
    if (retarget) {
      pointer.target = document.elementFromPoint(pointer.x, pointer.y);
      if (!eligible(pointer.target)) {
        hide();
        return;
      }
    }
    const { x, y, target, pressed } = pointer;
    if (!target) return;
    let text = pressed || target.closest(".studio-link") ? null : target.closest(textSelector);
    if (text?.closest(".arrival-inked, .arrival-trace, .arrival-released")) text = null;
    const remeasure = retarget || text !== candidate;
    if (remeasure) {
      candidate = text;
      geometry = text ? measure(text) : undefined;
    }
    const onInk = geometry?.lines.some(line => x >= line.left - 3 && x <= line.right + 3
      && y >= line.top - 3 && y <= line.bottom + 3);

    const viewportX = window.scrollX;
    const viewportY = window.scrollY;
    // Blend the motion of the page into the lens while the pointer stays in viewport coordinates.
    const scrollDy = (previous.viewportY - viewportY) * .65;
    const dx = x - previous.x + (previous.viewportX - viewportX) * .65;
    const dy = y - previous.y + scrollDy;
    const speed = Math.hypot(dx, dy);
    cursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    shapeLens(dx, dy, speed, scrollDy, now);
    cursor.toggleAttribute("data-portrait", Boolean(target.closest(".portrait-bubble")));
    const control = target.closest("a[href], button");
    cursor.toggleAttribute("data-link", Boolean(hand?.naturalWidth && control
      && !control.matches(":disabled") && !control.closest('[aria-disabled="true"], [inert]')));
    cursor.toggleAttribute("data-pressed", pressed);
    root.toggleAttribute("data-spectrum-cursor", true);

    const entering = Boolean(onInk && text !== etched);
    if (onInk) {
      const { left, top, width, height } = geometry.bounds;
      if (entering || remeasure) {
        field.setAttribute("width", 2 * radius / width);
        field.setAttribute("height", 2 * radius / height);
        erode.setAttribute("radius", `${1.32 / width} ${1.32 / height}`);
      }
      field.setAttribute("x", (x - left - radius) / width);
      field.setAttribute("y", (y - top - radius) / height);
      const fringe = Math.min(speed * .46, 5.3) / Math.max(speed, 1);
      echo.setAttribute("dx", (.9 - dx * fringe) / width);
      echo.setAttribute("dy", (.45 - dy * fringe) / height);
      setEtch(text);
      if (text.matches(titleSelector) && (!lastBurst || (now - lastBurst.time >= 102
        && (entering || Math.hypot(x - lastBurst.x, y - lastBurst.y) >= 18)))) burst(x, y, now, dx, dy, speed);
    } else {
      setEtch(null);
    }
    previous = { x, y, viewportX, viewportY, time: now };
  }

  function eligible(target) {
    return mode.matches && !document.hidden
      && target instanceof Element && !target.closest("input, textarea, select, [contenteditable]");
  }

  function schedulePaint() {
    if (pointer.target && !frame && !root.matches(transitionSelector)) frame = requestAnimationFrame(paint);
  }

  function refreshTarget() {
    if (!pointer.target) return;
    needsHitTest = true;
    schedulePaint();
  }

  function aim({ target, clientX, clientY, buttons }) {
    pointer.x = clientX;
    pointer.y = clientY;
    pointer.target = target;
    pointer.pressed = buttons !== 0;
    previous ??= { x: clientX, y: clientY, viewportX: window.scrollX, viewportY: window.scrollY, time: performance.now() };
    schedulePaint();
  }

  function track(event) {
    if (event.pointerType !== "mouse" || !event.isPrimary || !eligible(event.target)) {
      hide();
      return;
    }
    if (event.type === "pointerup" && event.button === 0) lastMouseUp = event.timeStamp;
    aim(event);
  }

  function pop(event) {
    // Older click events may lack pointerType. Pair those with the mouse release.
    const mouse = event.pointerType === "mouse" || (!event.pointerType && event.timeStamp - lastMouseUp < 160);
    if (!mouse || !event.detail || event.button !== 0 || root.matches(transitionSelector) || !eligible(event.target)) return;
    const { clientX: x, clientY: y } = event;
    aim(event);
    burst(x, y, performance.now(), 0, 0, 0, true);

    reform?.cancel();
    reform = shell.animate([
      { opacity: 1, transform: "scale(1)" },
      { opacity: .95, transform: "scale(1.19)", offset: .10 },
      { opacity: 0, transform: "scale(.34)", offset: .23 },
      { opacity: 0, transform: "scale(.22)", offset: .42 },
      { opacity: .74, transform: "scale(.51)", offset: .56 },
      { opacity: 1, transform: "scale(1.10)", offset: .79 },
      { opacity: 1, transform: "scale(1)" },
    ], { duration: 390 });

    ring.style.left = `${x}px`;
    ring.style.top = `${y}px`;
    shockwave?.cancel();
    shockwave = ring.animate([
      { opacity: 0, transform: "scale(.62)" },
      { opacity: .94, offset: .16 },
      { opacity: .43, offset: .55 },
      { opacity: 0, transform: "scale(2.68)" },
    ], { duration: 410, easing: "cubic-bezier(.18, .56, .3, 1)" });
  }

  lens.addEventListener("animationend", () => lens.classList.remove("is-glitch"));
  hand?.addEventListener("load", schedulePaint);
  for (const type of ["pointerover", "pointermove", "pointerdown", "pointerup"]) window.addEventListener(type, track, passive);
  window.addEventListener("wheel", event => {
    if (!pointer.target && !event.ctrlKey && eligible(event.target)) aim(event);
  }, passive);
  window.addEventListener("click", pop, { ...passive, capture: true });
  window.addEventListener("pointerout", event => { if (!event.relatedTarget) hide(); }, passive);
  for (const type of ["pointercancel", "blur", "pagehide", "keydown"]) window.addEventListener(type, hide, passive);
  window.addEventListener("scroll", refreshTarget, { ...passive, capture: true });
  window.addEventListener("resize", refreshTarget, passive);
  // Keep the last pointer position while CSS shows the static glass cursor, then hit-test again.
  new MutationObserver(refreshTarget).observe(root, { attributeFilter: transitionAttributes });
  document.addEventListener("visibilitychange", () => { if (document.hidden) hide(); });
  document.fonts?.ready.then(refreshTarget);
  mode.addEventListener("change", hide);
}
