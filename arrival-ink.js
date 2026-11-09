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

export function traceArrival(entrance) {
  const curtain = entrance.querySelector(".arrival-curtain");
  const below = [];
  const visible = new Map();
  const released = [];
  const viewportHeight = innerHeight;
  const halfWidth = innerWidth / 2;
  const skew = Math.tan(4 * Math.PI / 180);
  // Allow for the highest point of the crest and its feather when mounting late.
  const openingEdge = curtain.getBoundingClientRect().top - halfWidth * skew - viewportHeight * .045 - 16;

  for (const node of document.querySelectorAll(traceTargets)) {
    const { width, height, top, bottom, left } = node.getBoundingClientRect();
    if (!width || !height || bottom <= 0) continue;
    if (top >= viewportHeight) below.push(node);
    else if (openingEdge >= Math.min(bottom, viewportHeight)) {
      // Restore the original artwork in the soft tail, at the target's own horizontal position.
      const washTail = viewportHeight * .19 + (halfWidth - left) * skew;
      visible.set(node, Math.max(0, top) - washTail);
    }
  }
  for (const node of visible.keys()) node.classList.add("arrival-inked");

  let frame;
  function paint() {
    const edge = curtain.getBoundingClientRect().top;
    for (const [node, restoreEdge] of visible) {
      if (edge <= restoreEdge) {
        node.classList.remove("arrival-inked");
        node.classList.add("arrival-released");
        released.push(node);
        visible.delete(node);
      }
    }
    if (visible.size) frame = requestAnimationFrame(paint);
  }

  if (visible.size) frame = requestAnimationFrame(paint);
  return (complete) => {
    cancelAnimationFrame(frame);
    for (const node of visible.keys()) node.classList.remove("arrival-inked");
    for (const node of released) node.classList.remove("arrival-released");
    if (complete) traceOnEntry(below);
  };
}
