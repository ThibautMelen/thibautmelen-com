import { currentPalette } from "./ascii-refraction.js";

const root = document.documentElement;
const mode = matchMedia("(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)");
const transitionAttributes = ["data-arrival", "data-theme-transition", "data-theme-shift"];
const transitionSelector = transitionAttributes.map(attribute => `[${attribute}]`).join(", ");
const textSelector = [
  "h1, h2, h3, h4, h5, h6, .pitch, .dock-title",
  ".background > p", ".social-label", ".social-secondary a", ".skill dt", ".skill dd",
].join(", ");
const surfaceSelector = [
  ".margin-sky-art", ".margin-supernova", ".expertise-ascii",
  ".dock-tile", ".social-mark", "img", "canvas",
].join(", ");
const filter = document.querySelector("#cursor-etch");
const artFilter = document.querySelector("#cursor-art-mirror");
const avatar = document.querySelector(".portrait-bubble");
const mill = document.querySelector(".coastal-scene");
const glyphs = "+*:/x=<>~.%";
const prismRows = [3, 4, 13, 12, 11, 8];
const radius = 51;
const mirrorRadius = 18;
const inkBleed = 10;
const burstSize = 14;
const hoverBurstSize = 7;
const burstBanks = 3;
const passive = { passive: true };

if (filter && artFilter && "animate" in Element.prototype) {
  const field = filter.querySelector("feImage");
  const aperture = filter.querySelector('[result="aperture"]');
  const reflection = filter.querySelector("feDisplacementMap");
  const artAperture = artFilter.querySelector("feImage");
  const artReflection = artFilter.querySelector("feDisplacementMap");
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
  const scroll = { offset: 0, velocity: 0, target: 0, sampledAt: 0, paintedAt: 0, frame: 0 };
  const particles = [];
  let candidate = null;
  let etched = null;
  let mirroredArt = null;
  let mirrorWidth;
  let mirrorHeight;
  let reflectingInk = false;
  let geometry;
  let previous;
  let lastBurst;
  let frame = 0;
  let needsHitTest = false;
  let needsMeasure = false;
  let hoverTarget = null;
  let lastMouseX;
  let lastMouseY;
  let settle;
  let direction;
  let turnAt = -Infinity;
  let burstOffset = 0;
  let lastMouseUp = -Infinity;
  let reform;
  let shockwave;

  function updateFilterAttribute(node, name, value) {
    const next = String(value);
    if (node.getAttribute(name) !== next) node.setAttribute(name, next);
  }

  function positionField(image, size, x, y, width, height) {
    updateFilterAttribute(image, "x", (x - size) / width);
    updateFilterAttribute(image, "y", (y - size) / height);
  }

  function positionMirror(map, displacement, bounds, x, y, size) {
    const { left, top, width, height } = bounds;
    if (!map.hasAttribute("href")) map.setAttribute("href", map.dataset.href);
    updateFilterAttribute(map, "width", 2 * size / width);
    updateFilterAttribute(map, "height", 2 * size / height);
    // The red channel samples the opposite x coordinate across the center of the glass.
    updateFilterAttribute(displacement, "scale", -4 * size / width);
    positionField(map, size, x - left, y - top, width, height);
  }

  function placeMirror(ink, art, bounds, x, y, size) {
    cursor.toggleAttribute("data-mirror", Boolean(ink || art));

    if (ink) positionMirror(aperture, reflection, ink, x, y, size);
    else if (reflectingInk) {
      aperture.setAttribute("width", 0);
      aperture.setAttribute("height", 0);
      reflection.setAttribute("scale", 0);
    }
    reflectingInk = Boolean(ink);

    const switched = mirroredArt !== art;
    if (switched) {
      mirroredArt?.classList.remove("cursor-art-mirrored");
      mirroredArt = art;
    }
    if (!art) return;
    if (switched || (art === mill && (bounds.width !== mirrorWidth || bounds.height !== mirrorHeight))) {
      // The mill paints inside its canvas. Its mirror only needs the aperture's bleed.
      // Other art can overflow, especially the avatar's rim and shadow.
      const bleed = art === avatar ? .50 : .28;
      const padX = art === mill ? Math.min(bleed, (size + 1) / bounds.width) : bleed;
      const padY = art === mill ? Math.min(bleed, (size + 1) / bounds.height) : bleed;
      updateFilterAttribute(artFilter, "x", -padX);
      updateFilterAttribute(artFilter, "y", -padY);
      updateFilterAttribute(artFilter, "width", 1 + 2 * padX);
      updateFilterAttribute(artFilter, "height", 1 + 2 * padY);
      mirrorWidth = bounds.width;
      mirrorHeight = bounds.height;
    }
    if (switched) art.classList.add("cursor-art-mirrored");
    positionMirror(artAperture, artReflection, bounds, x, y, size);
  }

  function visibleSurface(target, portrait) {
    // The scan and refraction own the image until the photo has settled.
    if (portrait) return avatar.matches("[data-avatar-photo]:not([data-avatar-scanning])") ? avatar : null;
    const scene = target.closest(".coastal-scene, .margin-sea, .storm-ocean, .theme-toggle");
    if (scene) return scene;
    return target.closest(surfaceSelector)
      ?? target.closest(".dock-link")?.querySelector(".dock-tile")
      ?? target.closest(".social-link")?.querySelector(".social-mark");
  }

  function measure(node, bounds) {
    // Use the rendered lines so the empty end of a paragraph doesn't trigger the lens.
    const range = document.createRange();
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const lines = [];
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (!text.data.trim()) continue;
      range.selectNodeContents(text);
      for (const line of range.getClientRects()) {
        if (line.width && line.height) lines.push({
          left: line.left - bounds.left,
          right: line.right - bounds.left,
          top: line.top - bounds.top,
          bottom: line.bottom - bounds.top,
        });
      }
    }
    return { bounds, lines };
  }

  function setEtch(node) {
    if (etched === node) return;
    if (etched?.matches(".pitch")) {
      lens.classList.remove("is-glitch");
      for (const particle of particles) {
        if (!particle.hoverConfetti) continue;
        particle.animation?.cancel();
        particle.hoverConfetti = false;
      }
    }
    etched?.classList.remove("cursor-ink");
    etched = node;
    cursor.toggleAttribute("data-etch", Boolean(node));
    node?.classList.add("cursor-ink");
  }

  function clearTarget() {
    setEtch(null);
    placeMirror(null, null);
    candidate = null;
    geometry = undefined;
    needsHitTest = needsMeasure = false;
    pointer.target = null;
    cursor.removeAttribute("data-link");
    cursor.removeAttribute("data-portrait");
  }

  function resetOptics() {
    cursor.style.removeProperty("--cursor-stretch");
    cursor.style.removeProperty("--cursor-split");
    cursor.style.removeProperty("--cursor-split-alpha");
    direction = undefined;
    turnAt = -Infinity;
  }

  function resetScrollDrift() {
    cancelAnimationFrame(scroll.frame);
    scroll.frame = scroll.offset = scroll.velocity = 0;
    cursor.style.removeProperty("--cursor-scroll-drift");
  }

  function settleScrollDrift(now) {
    const step = Math.min(24, now - scroll.paintedAt) / 1000;
    const released = now - scroll.sampledAt >= 84;
    const target = released ? 0 : scroll.target;
    scroll.paintedAt = now;
    // Only animate the glass shell here. Hit-testing stays on real scroll and pointer events.
    scroll.velocity += ((target - scroll.offset) * 540 - scroll.velocity * 24) * step;
    scroll.offset = Math.max(-18, Math.min(18, scroll.offset + scroll.velocity * step));

    if (root.matches(transitionSelector) || (released && Math.abs(scroll.offset) < .12 && Math.abs(scroll.velocity) < 2)) {
      resetScrollDrift();
      return;
    }
    cursor.style.setProperty("--cursor-scroll-drift", `${scroll.offset.toFixed(2)}px`);
    scroll.frame = requestAnimationFrame(settleScrollDrift);
  }

  function shapeLens(dx, dy, distance, scrollDy, pinned, now) {
    if (pinned && scroll.frame) resetScrollDrift();
    const elapsed = Math.max(8, Math.min(40, now - previous.time));
    if (!pinned && scrollDy) {
      scroll.target = Math.max(-17, Math.min(17, scrollDy * 20 / elapsed));
      scroll.sampledAt = now;
      if (!scroll.frame) {
        scroll.velocity = scroll.target * 6;
        scroll.paintedAt = now;
        scroll.frame = requestAnimationFrame(settleScrollDrift);
      }
    }
    if (distance <= .8 && Math.abs(scrollDy) <= .8) return;
    const power = Math.max(0, Math.min(1, distance / elapsed - .06));
    const scrollPower = Math.min(1, Math.abs(scrollDy) / elapsed);
    const nextAngle = Math.atan2(distance > .8 ? dy : scrollDy, dx);
    if (direction !== undefined && power > .22 && Math.cos(nextAngle - direction) < .55) turnAt = now;
    direction = nextAngle;
    const kick = Math.max(0, 1 - (now - turnAt) / 115);
    const stretch = Math.min(.74, power * .56 + kick * .09 + scrollPower * .16);
    const split = Math.min(12, power * 5.9 + kick * 4.2 + scrollPower * 2.8);

    cursor.style.setProperty("--cursor-angle", `${direction}rad`);
    cursor.style.setProperty("--cursor-stretch", 1 + stretch);
    cursor.style.setProperty("--cursor-split", `${split}px`);
    cursor.style.setProperty("--cursor-split-alpha", Math.min(.96, power * .75 + kick * .44 + scrollPower * .16));
    clearTimeout(settle);
    settle = setTimeout(() => {
      resetOptics();
      if (etched) {
        updateFilterAttribute(echo, "dx", .9 / geometry.bounds.width);
        updateFilterAttribute(echo, "dy", .45 / geometry.bounds.height);
      }
    }, 105);
  }

  function clearTransients() {
    clearTimeout(settle);
    resetOptics();
    resetScrollDrift();
    lens.classList.remove("is-glitch");
    reform?.cancel();
    reform = undefined;
    shockwave?.cancel();
    for (const particle of particles) particle.animation?.cancel();
  }

  function hide() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    hoverTarget = null;
    clearTransients();
    root.removeAttribute("data-spectrum-cursor");
    cursor.removeAttribute("data-pressed");
    clearTarget();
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
    const count = shatter ? burstSize : hoverBurstSize;
    const wake = Math.min(speed * 2.7, shatter ? 32 : 14) / Math.max(speed, 1);
    const peakOpacity = shatter ? 1 : .68;
    lens.classList.toggle("is-glitch", !shatter);
    for (let index = 0; index < count; index += 1) {
      const particle = particles[burstOffset + index];
      const { node } = particle;
      particle.hoverConfetti = !shatter;
      const angle = offset + index * 2 * Math.PI / count;
      const distance = shatter ? 47 + (index * 17 % 50) : 18 + (index * 17 % 21);
      const xTravel = Math.cos(angle) * distance - dx * wake;
      const yTravel = Math.sin(angle) * distance - dy * wake;
      const size = (.84 + (index % 5) * .15) * (shatter ? 1 : .78);
      const duration = shatter ? 430 + index % 4 * 37 : 300 + index % 4 * 24;
      node.toggleAttribute("data-fragment", shatter);
      node.textContent = shatter ? "" : glyphs[(index + Math.floor(offset)) % glyphs.length];
      node.style.left = `${x}px`;
      node.style.top = `${y}px`;
      node.style.setProperty("--particle-ink", palette[prismRows[Math.floor(index * prismRows.length / count)]]);
      particle.animation?.cancel();
      particle.animation = node.animate([
        { opacity: 0, transform: `translate3d(${xTravel * .16}px, ${yTravel * .16}px, 0) rotate(0deg) scale(${size * .66})` },
        { opacity: peakOpacity, transform: `translate3d(${xTravel * .57}px, ${yTravel * .57}px, 0) rotate(${xTravel * .18}deg) scale(${size})`, offset: .24 },
        { opacity: peakOpacity * .72, offset: .5 },
        { opacity: 0, transform: `translate3d(${xTravel}px, ${yTravel}px, 0) rotate(${xTravel * .62}deg) scale(${size * .57})` },
      ], { duration, easing: "cubic-bezier(.16, .63, .29, 1)" });
    }
    burstOffset = (burstOffset + burstSize) % particles.length;
    if (!shatter) lastBurst = { x, y, time: now };
  }

  function paint(now) {
    frame = 0;
    const hoverPitch = hoverTarget?.closest(".pitch");
    hoverTarget = null;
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
    const inVortex = root.hasAttribute("data-stellar-wave");
    let text = pressed || inVortex || target.closest(".studio-link") ? null : target.closest(textSelector);
    if (text?.closest(".arrival-inked, .arrival-released")) text = null;
    let remeasure = needsMeasure || text !== candidate;
    needsMeasure = false;
    candidate = text;
    if (!text) {
      geometry = undefined;
    } else if (retarget || remeasure) {
      // Scrolling moves the box. Its line breaks stay reusable at the same size.
      const bounds = text.getBoundingClientRect();
      remeasure ||= bounds.width !== geometry.bounds.width || bounds.height !== geometry.bounds.height;
      if (remeasure) geometry = measure(text, bounds);
      else geometry.bounds = bounds;
    }
    const inkX = x - (geometry?.bounds.left ?? 0);
    const inkY = y - (geometry?.bounds.top ?? 0);
    const onInk = geometry?.lines.some(line => inkX >= line.left - 3 && inkX <= line.right + 3
      && inkY >= line.top - 3 && inkY <= line.bottom + 3);

    const viewportX = window.scrollX;
    const viewportY = window.scrollY;
    // Blend the motion of the page into the lens while the pointer stays in viewport coordinates.
    const scrollDy = (previous.viewportY - viewportY) * .65;
    const dx = x - previous.x + (previous.viewportX - viewportX) * .65;
    const dy = y - previous.y + scrollDy;
    const speed = Math.hypot(dx, dy);
    const portrait = avatar?.contains(target) ?? false;
    const control = target.closest("a[href], button");
    const link = Boolean(hand?.naturalWidth && control
      && !control.matches(":disabled") && !control.closest('[aria-disabled="true"], [inert]'));
    const reflect = !pressed && !reform && !inVortex;
    const ink = reflect && onInk ? geometry.bounds : null;
    let art = reflect && !ink ? visibleSurface(target, portrait) : null;
    const artBounds = art?.getBoundingClientRect();
    if (!artBounds?.width || !artBounds?.height) art = null;

    if (x !== previous.x || y !== previous.y || !root.hasAttribute("data-spectrum-cursor")) {
      cursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }
    cursor.toggleAttribute("data-portrait", portrait);
    cursor.toggleAttribute("data-link", link);
    cursor.toggleAttribute("data-pressed", pressed);
    shapeLens(dx, dy, speed, scrollDy, portrait || link || pressed || ink || art, now);
    root.toggleAttribute("data-spectrum-cursor", true);

    const entering = Boolean(onInk && text !== etched);
    if (onInk) {
      const { width, height } = geometry.bounds;
      if (entering || remeasure) {
        // Keep enough room for the shifted fringe without filtering a large empty border.
        const padX = Math.min(.28, inkBleed / width);
        const padY = Math.min(.30, inkBleed / height);
        updateFilterAttribute(filter, "x", -padX);
        updateFilterAttribute(filter, "y", -padY);
        updateFilterAttribute(filter, "width", 1 + 2 * padX);
        updateFilterAttribute(filter, "height", 1 + 2 * padY);
        updateFilterAttribute(field, "width", 2 * radius / width);
        updateFilterAttribute(field, "height", 2 * radius / height);
        updateFilterAttribute(erode, "radius", `${1.32 / width} ${1.32 / height}`);
      }
      positionField(field, radius, inkX, inkY, width, height);
      const fringe = Math.min(speed * .46, 5.3) / Math.max(speed, 1);
      updateFilterAttribute(echo, "dx", (.9 - dx * fringe) / width);
      updateFilterAttribute(echo, "dy", (.45 - dy * fringe) / height);
      setEtch(text);
      if (hoverPitch === text && (!lastBurst || (now - lastBurst.time >= 210
        && (entering || Math.hypot(x - lastBurst.x, y - lastBurst.y) >= 36)))) burst(x, y, now, dx, dy, speed);
    } else {
      setEtch(null);
    }
    placeMirror(ink, art, artBounds, x, y, portrait ? 8 : link ? 13 : mirrorRadius);
    previous = { x, y, viewportX, viewportY, time: now };
  }

  function eligible(target) {
    return mode.matches && !document.hidden
      && target instanceof Element && !target.closest("input, textarea, select, [contenteditable]");
  }

  function schedulePaint() {
    if (!pointer.target || frame) return;
    if (root.matches(transitionSelector)) {
      hoverTarget = null;
      return;
    }
    frame = requestAnimationFrame(paint);
  }

  function refreshTarget() {
    if (!pointer.target) return;
    needsHitTest = true;
    schedulePaint();
  }

  function refreshGeometry() {
    needsMeasure = true;
    refreshTarget();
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
    // Scrolling can dispatch a pointermove at the same coordinates in WebKit.
    if (event.type === "pointermove") {
      if (event.clientX !== lastMouseX || event.clientY !== lastMouseY) {
        lastMouseX = event.clientX;
        lastMouseY = event.clientY;
        hoverTarget = event.buttons === 0 ? event.target : null;
      } else if (event.clientX === pointer.x && event.clientY === pointer.y
        && event.target === pointer.target && (event.buttons !== 0) === pointer.pressed) {
        return;
      }
    }
    aim(event);
  }

  function ripple(x, y, energy = 1) {
    ring.style.left = `${x}px`;
    ring.style.top = `${y}px`;
    shockwave?.cancel();
    shockwave = ring.animate([
      { opacity: 0, transform: "scale(.62)" },
      { opacity: .94 * energy, offset: .16 },
      { opacity: .43 * energy, offset: .55 },
      { opacity: 0, transform: `scale(${1 + 1.68 * energy})` },
    ], { duration: 410, easing: "cubic-bezier(.18, .56, .3, 1)" });
  }

  function pop(event) {
    // Older click events may lack pointerType. Pair those with the mouse release.
    const mouse = event.pointerType === "mouse" || (!event.pointerType && event.timeStamp - lastMouseUp < 160);
    if (!mouse || !event.detail || event.button !== 0 || root.matches(transitionSelector) || !eligible(event.target)) return;
    const { clientX: x, clientY: y } = event;
    aim(event);
    resetScrollDrift();
    burst(x, y, performance.now(), 0, 0, 0, true);

    placeMirror(null, null);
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
    reform.addEventListener("finish", (event) => {
      if (event.currentTarget !== reform) return;
      reform = undefined;
      schedulePaint();
    }, { once: true });

    ripple(x, y);
  }

  lens.addEventListener("animationend", () => lens.classList.remove("is-glitch"));
  hand?.addEventListener("load", schedulePaint);
  for (const type of ["pointerover", "pointermove", "pointerdown", "pointerup"]) window.addEventListener(type, track, passive);
  window.addEventListener("wheel", event => {
    if (!pointer.target && !event.ctrlKey && eligible(event.target)) {
      lastMouseX = event.clientX;
      lastMouseY = event.clientY;
      aim(event);
    }
  }, passive);
  window.addEventListener("click", pop, { ...passive, capture: true });
  window.addEventListener("pointerout", event => { if (!event.relatedTarget) hide(); }, passive);
  for (const type of ["pointercancel", "blur", "pagehide", "keydown"]) window.addEventListener(type, hide, passive);
  window.addEventListener("scroll", refreshTarget, { ...passive, capture: true });
  window.addEventListener("resize", refreshGeometry, passive);
  document.addEventListener("portfolio-theme-will-change", () => {
    clearTransients();
    setEtch(null);
    placeMirror(null, null);
  });
  document.addEventListener("portfolio-stellar-will-start", () => {
    setEtch(null);
    placeMirror(null, null);
  });
  document.addEventListener("portfolio-stellar-pop", () => {
    if (pointer.target?.closest(".studio-link") && root.hasAttribute("data-spectrum-cursor")) {
      ripple(pointer.x, pointer.y, .56);
    }
  });
  // Keep the last pointer position while CSS shows the static glass cursor, then hit-test again.
  new MutationObserver(refreshGeometry).observe(root, {
    attributeFilter: [...transitionAttributes, "data-stellar-wave"],
  });
  if (avatar) new MutationObserver(() => {
    if (avatar.contains(pointer.target)) schedulePaint();
  }).observe(avatar, { attributeFilter: ["data-avatar-photo", "data-avatar-scanning"] });
  document.addEventListener("visibilitychange", () => { if (document.hidden) hide(); });
  document.fonts?.ready.then(refreshGeometry);
  mode.addEventListener("change", hide);
}
