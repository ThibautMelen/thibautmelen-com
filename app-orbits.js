const orbit = document.querySelector(".orbit-system");
const toggle = document.querySelector(".motion-toggle");

if (orbit && toggle && "IntersectionObserver" in window && CSS.supports("width", "1cqw")) {
  const planets = [...orbit.querySelectorAll(".planet")];
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  const pointer = matchMedia("(hover: hover) and (pointer: fine)");
  const fullTurn = Math.PI * 2;
  const initialAngle = -2;
  let angle = initialAngle;
  let visible = false;
  let hovered = false;
  let paused = false;
  let previous = null;
  let frame = 0;

  function paint() {
    planets.forEach((planet, index) => {
      const position = angle + index * fullTurn / planets.length;
      const sine = Math.sin(position);
      const depth = (sine + 1) / 2;
      const x = Math.cos(position) * 41;
      const y = sine * 34;

      planet.style.transform = `translate3d(calc(-50% + ${x.toFixed(3)}cqw), calc(-50% + ${y.toFixed(3)}cqh), 0)`;
      planet.style.setProperty("--planet-scale", (.86 + depth * .26).toFixed(3));
      planet.style.setProperty("--planet-layer", String(2 + Math.round(depth * 8)));
    });
  }

  function tick(now) {
    if (previous !== null) {
      angle = (angle + Math.min(now - previous, 60) * fullTurn / 42000) % fullTurn;
      paint();
    }
    previous = now;
    frame = requestAnimationFrame(tick);
  }

  function update() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    previous = null;

    if (preference.matches) {
      angle = initialAngle;
      paint();
      return;
    }

    if (visible && !document.hidden && !paused && !hovered && !orbit.contains(document.activeElement)) {
      frame = requestAnimationFrame(tick);
    }
  }

  paint();
  orbit.dataset.live = "";

  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  });
  visibility.observe(orbit);

  orbit.addEventListener("pointerenter", (event) => {
    hovered = pointer.matches && event.pointerType !== "touch";
    update();
  });
  orbit.addEventListener("pointerleave", () => {
    hovered = false;
    update();
  });
  orbit.addEventListener("focusin", update);
  orbit.addEventListener("focusout", () => queueMicrotask(update));
  document.addEventListener("visibilitychange", update);

  function applyPreference() {
    toggle.hidden = preference.matches;
    update();
  }

  toggle.addEventListener("click", () => {
    paused = !paused;
    const label = paused ? "Resume motion" : "Pause motion";
    toggle.setAttribute("aria-label", label);
    toggle.title = label;
    document.documentElement.dataset.motion = paused ? "paused" : "playing";
    document.dispatchEvent(new CustomEvent("portfolio-motion", { detail: { paused } }));
    update();
  });

  preference.addEventListener("change", applyPreference);
  applyPreference();
}
