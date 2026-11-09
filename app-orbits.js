const field = document.querySelector(".orbit-field");
const orbit = field?.querySelector(".orbit-system");
const controls = document.querySelector(".orbit-controls");
const toggle = document.querySelector(".motion-toggle");

if (orbit && controls && toggle && CSS.supports("width", "1cqw")) {
  const planets = [...orbit.querySelectorAll(".planet")];
  const links = planets.map(planet => planet.querySelector(".app-link"));
  const names = planets.map(planet => planet.querySelector(".app-label").textContent.trim());
  const current = controls.querySelector(".orbit-current");
  const currentName = current.querySelector(".orbit-current-name");
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  const pointer = matchMedia("(hover: hover) and (pointer: fine)");
  const front = Math.PI / 2;
  const turn = Math.PI * 2;
  const stepSize = turn / planets.length;
  const dragThreshold = 7;
  let selected = Math.max(0, planets.findIndex(planet => planet.hasAttribute("data-selected")));
  let angle = front - selected * stepSize;
  let paused = false;
  let visible = true;
  let press = null;
  let settling = null;
  let frame = 0;
  let suppressClick = false;

  const slotAngle = slot => front - slot * stepSize;
  const nearestSlot = position => Math.round((front - position) / stepSize);

  function paint() {
    planets.forEach((planet, index) => {
      const phase = angle + index * stepSize;
      const sine = Math.sin(phase);
      const depth = (sine + 1) / 2;
      const x = Math.cos(phase) * 41;
      const y = sine * 34;

      planet.style.transform = `translate3d(calc(-50% + ${x.toFixed(3)}cqw), calc(-50% + ${y.toFixed(3)}cqh), 0)`;
      planet.style.setProperty("--planet-scale", (.86 + depth * .26).toFixed(3));
      planet.style.setProperty("--planet-layer", String(2 + Math.round(depth * 8)));
    });
  }

  function stopSettle() {
    cancelAnimationFrame(frame);
    frame = 0;
    settling = null;
    delete field.dataset.settling;
  }

  function select(slot) {
    const previous = selected;
    const oldIndex = (previous % planets.length + planets.length) % planets.length;
    const newIndex = (slot % planets.length + planets.length) % planets.length;
    stopSettle();
    selected = slot;
    angle = slotAngle(slot);
    paint();
    if (newIndex === oldIndex) return;

    delete planets[oldIndex].dataset.selected;
    links[oldIndex].removeAttribute("aria-current");
    planets[newIndex].dataset.selected = "";
    links[newIndex].setAttribute("aria-current", "true");
    current.href = links[newIndex].href;
    currentName.textContent = names[newIndex];
    document.dispatchEvent(new CustomEvent("portfolio-orbit-settle", {
      detail: { direction: Math.sign(slot - previous) },
    }));
  }

  function tick(now) {
    if (!settling) return;
    const time = Math.max(0, now - settling.started) / 1000;
    if (time >= .48) {
      select(settling.slot);
      return;
    }

    const decay = 15;
    const frequency = 9;
    const sineWeight = (settling.velocity + decay * settling.offset) / frequency;
    const displacement = Math.exp(-decay * time) * (
      settling.offset * Math.cos(frequency * time) + sineWeight * Math.sin(frequency * time)
    );
    angle = slotAngle(settling.slot) + displacement;
    paint();
    frame = requestAnimationFrame(tick);
  }

  function settle(slot, velocity = 0) {
    stopSettle();
    const offset = angle - slotAngle(slot);
    if (paused || preference.matches || !visible || document.hidden || Math.abs(offset) < .004) {
      select(slot);
      return;
    }

    settling = { slot, offset, velocity, started: performance.now() };
    field.dataset.settling = "";
    frame = requestAnimationFrame(tick);
  }

  function step(direction) {
    if (press) return;
    settle((settling?.slot ?? selected) + direction);
  }

  function aimLight(event) {
    const hasReticle = pointer.matches && event.pointerType !== "touch";
    if (preference.matches || (!hasReticle && !press?.active)) return;
    const bounds = field.getBoundingClientRect();
    const x = Math.max(0, Math.min(event.clientX - bounds.left, bounds.width));
    const y = Math.max(0, Math.min(event.clientY - bounds.top, bounds.height));
    const relativeX = x / bounds.width * 100;
    const relativeY = y / bounds.height * 100;
    field.style.setProperty("--light-x", `${relativeX}%`);
    field.style.setProperty("--light-y", `${relativeY}%`);
    if (hasReticle) {
      field.style.setProperty("--cursor-x", `${relativeX}cqw`);
      field.style.setProperty("--cursor-y", `${relativeY}cqh`);
      field.dataset.pointer = "";
    }
  }

  orbit.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || press) return;
    suppressClick = false;
    const interrupted = settling?.slot;
    stopSettle();
    press = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startAngle: angle,
      ratio: turn * .78 / field.getBoundingClientRect().width,
      active: false,
      interrupted,
      lastAngle: angle,
      lastTime: event.timeStamp,
      velocity: 0,
    };
    field.dataset.pressed = "";
    aimLight(event);
  });

  orbit.addEventListener("pointermove", event => {
    aimLight(event);
    if (!press || event.pointerId !== press.id) return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;

    if (!press.active) {
      if (Math.abs(dy) >= dragThreshold && Math.abs(dy) >= Math.abs(dx)) {
        finishPress(event, true);
        return;
      }
      if (Math.abs(dx) < dragThreshold || Math.abs(dx) < Math.abs(dy) * 1.15) return;
      press.active = true;
      suppressClick = true;
      field.dataset.dragging = "";
      orbit.setPointerCapture(event.pointerId);
    }

    angle = press.startAngle - dx * press.ratio;
    const interval = event.timeStamp - press.lastTime;
    if (interval > 0) {
      const speed = (angle - press.lastAngle) / (interval / 1000);
      press.velocity = Math.max(-9, Math.min(9, speed));
    }
    press.lastAngle = angle;
    press.lastTime = event.timeStamp;
    paint();
  });

  function finishPress(event, cancelled = false) {
    if (!press || press.id !== event.pointerId) return;
    const gesture = press;
    press = null;
    delete field.dataset.pressed;
    delete field.dataset.dragging;

    if (!gesture.active || cancelled) {
      settle(gesture.interrupted ?? selected);
      return;
    }

    const velocity = event.timeStamp - gesture.lastTime < 85 ? gesture.velocity : 0;
    const projected = angle + (preference.matches || paused ? 0 : velocity * .14);
    settle(nearestSlot(projected), preference.matches || paused ? 0 : velocity);
  }

  orbit.addEventListener("pointerup", event => finishPress(event));
  orbit.addEventListener("pointercancel", event => finishPress(event, true));
  orbit.addEventListener("lostpointercapture", event => {
    if (event.target === orbit) finishPress(event, true);
  });
  orbit.addEventListener("pointerenter", aimLight);
  orbit.addEventListener("pointerleave", event => {
    delete field.dataset.pointer;
    if (press && !press.active) finishPress(event, true);
  });
  orbit.addEventListener("dragstart", event => event.preventDefault());
  orbit.addEventListener("focusin", event => {
    if (settling && event.target.matches(":focus-visible")) select(settling.slot);
  });
  orbit.addEventListener("click", event => {
    if (suppressClick && event.detail > 0) {
      suppressClick = false;
      event.preventDefault();
    }
  }, true);

  controls.querySelectorAll(".orbit-step").forEach(button => {
    button.addEventListener("click", () => step(Number(button.dataset.step)));
  });
  controls.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    step(event.key === "ArrowRight" ? 1 : -1);
  });
  function cancelPress() {
    if (press) finishPress({ pointerId: press.id }, true);
  }

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") cancelPress();
  });
  window.addEventListener("blur", cancelPress);

  function applyPreference() {
    toggle.hidden = preference.matches;
    if (preference.matches) {
      delete field.dataset.pointer;
      if (settling) select(settling.slot);
    }
  }

  toggle.addEventListener("click", () => {
    paused = !paused;
    const label = paused ? "Resume motion" : "Pause motion";
    toggle.setAttribute("aria-label", label);
    toggle.title = label;
    document.documentElement.dataset.motion = paused ? "paused" : "playing";
    document.dispatchEvent(new CustomEvent("portfolio-motion", { detail: { paused } }));
    if (paused && settling) select(settling.slot);
  });

  if ("IntersectionObserver" in window) {
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      field.toggleAttribute("data-visible", visible);
      if (!visible && settling) select(settling.slot);
    });
    visibility.observe(field);
  } else {
    field.dataset.visible = "";
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && settling) select(settling.slot);
  });
  preference.addEventListener("change", applyPreference);

  paint();
  orbit.dataset.live = "";
  field.dataset.interactive = "";
  controls.hidden = false;
  document.querySelector(".orbit-hint").hidden = false;
  applyPreference();
}
