const traceTargets = [
  ".identity", ".pitch", ".background > p", ".dock-title", ".dock",
  ".social-link", ".social-secondary a", ".section-title", ".expertise-group h3", ".skill",
  ".theme-toggle", ".coastal-scene", ".margin-sky-art", ".margin-sea", ".margin-supernova",
  ".storm-image",
].join(", ");

function traceOnEntry(nodes) {
  const motion = matchMedia("(prefers-reduced-motion: no-preference) and (forced-colors: none)");
  if (!nodes.length || !motion.matches || document.hidden || !("IntersectionObserver" in window)) return;

  const pending = new Set(nodes);
  const active = new Set();
  const events = new AbortController();
  const listener = { signal: events.signal };

  function stop() {
    observer.disconnect();
    for (const node of active) node.classList.remove("arrival-trace");
    events.abort();
  }

  function settle(node) {
    node.classList.remove("arrival-trace");
    active.delete(node);
    pending.delete(node);
    observer.unobserve(node);
    if (!pending.size) stop();
  }

  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting, intersectionRatio } of entries) {
      if (!pending.has(target)) continue;
      if (active.has(target)) {
        if (!isIntersecting) settle(target);
        continue;
      }
      if (!isIntersecting || intersectionRatio < .15) continue;
      if (target.matches(":focus-within")) {
        settle(target);
        continue;
      }
      active.add(target);
      target.classList.add("arrival-trace");
    }
  }, { threshold: [0, .15] });

  function settleAnimation({ target, animationName }) {
    if (animationName === "arrival-local-trace" && active.has(target)) settle(target);
  }

  function settleInteraction(event) {
    const target = event.target.closest(".arrival-trace");
    if (target) settle(target);
  }

  document.addEventListener("animationend", settleAnimation, listener);
  document.addEventListener("animationcancel", settleAnimation, listener);
  document.addEventListener("focusin", settleInteraction, listener);
  document.addEventListener("pointerdown", settleInteraction, { ...listener, capture: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  }, listener);
  window.addEventListener("pagehide", stop, listener);
  motion.addEventListener("change", stop, listener);
  for (const node of nodes) observer.observe(node);
}

export function traceArrival(entrance, sweep) {
  const curtain = entrance.querySelector(".arrival-curtain");
  const front = entrance.querySelector(".arrival-front");
  const below = [];
  const visible = new Map();
  const viewportHeight = innerHeight;
  const openingEdge = curtain.getBoundingClientRect().top;
  const duration = sweep.effect.getComputedTiming().endTime;
  // Match the travel window of arrival-wash, then keep the whole drawing in color.
  const washStart = .33;
  const washEnd = .76;

  for (const node of document.querySelectorAll(traceTargets)) {
    const { width, height, top, bottom } = node.getBoundingClientRect();
    if (!width || !height || bottom <= 0) continue;
    if (top >= viewportHeight) below.push(node);
    else if (openingEdge >= Math.min(bottom, viewportHeight)) {
      const center = (Math.max(0, top) + Math.min(bottom, viewportHeight)) / 2;
      visible.set(node, {
        colorEdge: center + viewportHeight * .08,
        restoreAt: .84 + .12 * (1 - center / viewportHeight),
        colored: false,
      });
    }
  }
  for (const node of visible.keys()) node.classList.add("arrival-inked");

  let frame;
  function paint() {
    const progress = sweep.currentTime / duration;
    const edge = progress >= washStart && progress < washEnd ? front.getBoundingClientRect().top : Infinity;
    for (const [node, ink] of visible) {
      if (progress >= ink.restoreAt) {
        node.classList.remove("arrival-inked", "arrival-colored");
        visible.delete(node);
      } else if (!ink.colored && (progress >= washEnd || edge <= ink.colorEdge)) {
        node.classList.add("arrival-colored");
        ink.colored = true;
      }
    }
    if (visible.size) frame = requestAnimationFrame(paint);
  }

  if (visible.size) frame = requestAnimationFrame(paint);
  return (complete) => {
    cancelAnimationFrame(frame);
    for (const node of visible.keys()) node.classList.remove("arrival-inked", "arrival-colored");
    if (complete) traceOnEntry(below);
  };
}
