const materialTargets = [
  ".pitch", ".background > p", ".dock-title", ".social-secondary a", ".section-title", ".expertise-group h3", ".skill",
].join(", ");
const traceTargets = [
  ".identity", materialTargets, ".dock", ".social-link",
  ".theme-toggle", ".coastal-scene", ".margin-sky-art", ".margin-sea", ".margin-supernova",
  ".storm-image",
].join(", ");

const supportsMaterial = CSS.supports("background-clip", "text")
  && CSS.supports("-webkit-text-stroke", ".75px currentColor")
  && CSS.supports("color", "color-mix(in srgb, red, blue)");

function traceOnEntry(nodes) {
  const motion = matchMedia("(prefers-reduced-motion: no-preference) and (forced-colors: none)");
  if (!nodes.length || !motion.matches || document.hidden || !("IntersectionObserver" in window)) return;

  const pending = new Set(nodes);
  const active = new Set();
  const events = new AbortController();
  const listener = { signal: events.signal };

  function stop() {
    observer.disconnect();
    for (const node of active) node.classList.remove("arrival-trace", "arrival-material");
    events.abort();
  }

  function settle(node) {
    node.classList.remove("arrival-trace", "arrival-material");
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
      if (supportsMaterial && target.matches(materialTargets)) target.classList.add("arrival-material");
    }
  }, { threshold: [0, .15] });

  function settleAnimation({ target, animationName }) {
    if (active.has(target) && (animationName === "arrival-local-trace" || animationName === "arrival-material-fill")) settle(target);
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

function crestOffset(entrance, x, curtainTop, fallback) {
  const ribbon = entrance.querySelector(".arrival-ribbon");
  const crest = ribbon.querySelector("#arrival-ribbon-line");
  const matrix = ribbon.getScreenCTM();
  if (!matrix) return fallback;

  // The crest advances monotonically across the viewport in x.
  let start = 0;
  let end = crest.getTotalLength();
  for (let step = 0; step < 12; step += 1) {
    const middle = (start + end) / 2;
    if (crest.getPointAtLength(middle).matrixTransform(matrix).x < x) start = middle;
    else end = middle;
  }
  return crest.getPointAtLength((start + end) / 2).matrixTransform(matrix).y - curtainTop;
}

export function traceArrival(entrance, sweep) {
  const curtain = entrance.querySelector(".arrival-curtain");
  const identity = document.querySelector(".identity");
  const below = [];
  const visible = new Map();
  const released = [];
  const materialEdges = new Map();
  const viewportHeight = innerHeight;
  const halfWidth = innerWidth / 2;
  const skew = Math.tan(4 * Math.PI / 180);
  // Allow for the highest point of the crest and its feather when mounting late.
  const curtainTop = curtain.getBoundingClientRect().top;
  const openingEdge = curtainTop - halfWidth * skew - viewportHeight * .045 - 16;

  for (const node of document.querySelectorAll(traceTargets)) {
    const { width, height, top, bottom, left } = node.getBoundingClientRect();
    if (!width || !height || bottom <= 0) continue;
    if (node === identity) {
      if (top >= viewportHeight) continue;
      const portrait = identity.querySelector(".portrait-bubble").getBoundingClientRect();
      const x = portrait.left + portrait.width / 2;
      const offset = crestOffset(entrance, x, curtainTop, viewportHeight * .024 + (halfWidth - x) * skew);
      const releaseEdge = portrait.top + portrait.height / 2 - offset;
      if (curtainTop >= releaseEdge) {
        visible.set(identity, releaseEdge);
        if (supportsMaterial) {
          materialEdges.set(identity.querySelector(".identity-name"), releaseEdge - viewportHeight * .16);
        }
      }
      continue;
    }
    if (top >= viewportHeight) {
      below.push(node);
      continue;
    }
    if (openingEdge < Math.min(bottom, viewportHeight)) continue;
    if (supportsMaterial && node.matches(materialTargets)) {
      const crest = viewportHeight * .024 + (halfWidth - left - width / 2) * skew;
      materialEdges.set(node, bottom - crest - viewportHeight * .065);
      continue;
    }
    // Restore the original artwork in the soft tail, at the target's own horizontal position.
    const washTail = viewportHeight * .19 + (halfWidth - left) * skew;
    visible.set(node, Math.max(0, top) - washTail);
  }
  const materials = [...materialEdges.keys()];
  for (const node of materials) node.classList.add("arrival-material");
  for (const node of visible.keys()) node.classList.add("arrival-inked");

  const sweepEnd = sweep.effect.getComputedTiming().endTime;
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
    let fillDuration;
    for (const [node, materialEdge] of materialEdges) {
      if (edge > materialEdge) continue;
      // Let the fill finish inside the sweep, including on short viewports.
      fillDuration ??= `${Math.max(1, Math.min(900, sweepEnd - sweep.currentTime - 40))}ms`;
      node.style.setProperty("--material-duration", fillDuration);
      node.classList.add("arrival-flowing");
      materialEdges.delete(node);
    }
    if (visible.size || materialEdges.size) frame = requestAnimationFrame(paint);
  }

  if (visible.size || materialEdges.size) frame = requestAnimationFrame(paint);
  return (complete) => {
    cancelAnimationFrame(frame);
    for (const node of visible.keys()) node.classList.remove("arrival-inked");
    for (const node of released) node.classList.remove("arrival-released");
    for (const node of materials) {
      node.classList.remove("arrival-material", "arrival-flowing");
      node.style.removeProperty("--material-duration");
    }
    if (complete) traceOnEntry(below);
  };
}
