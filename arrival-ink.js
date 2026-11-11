const materialTargets = [
  ".pitch", ".background > p", ".dock-title", ".social-secondary a", ".section-title", ".expertise-group h3", ".skill",
].join(", ");
const controlTargets = ".dock, .social-primary .social-link, .portrait-lens";
const traceTargets = [
  ".identity-name", materialTargets, controlTargets,
  ".theme-toggle", ".coastal-scene", ".margin-sky-art", ".margin-sea", ".margin-supernova",
  ".expertise-ascii", ".storm-image",
].join(", ");

const supportsMaterial = CSS.supports("background-clip", "text")
  && CSS.supports("-webkit-text-stroke", ".75px currentColor")
  && CSS.supports("color", "color-mix(in srgb, red, blue)");

// The slanted alpha ramp feathers the wet edge without blurring each control every frame.
const controlWash = "data:image/svg+xml," + encodeURIComponent(`
  <svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">
    <linearGradient id="wash" gradientUnits="userSpaceOnUse" x1="49" y1="7" x2="49.7" y2="16">
      <stop stop-opacity="0"/>
      <stop offset=".34" stop-opacity=".18"/>
      <stop offset=".67" stop-opacity=".79"/>
      <stop offset="1" stop-opacity="1"/>
    </linearGradient>
    <rect width="100" height="100" fill="url(#wash)"/>
  </svg>`);

function crestHeight(crest, matrix, length, x) {
  // The crest advances monotonically across the viewport in x.
  let start = 0;
  let end = length;
  for (let step = 0; step < 12; step += 1) {
    const middle = (start + end) / 2;
    if (crest.getPointAtLength(middle).matrixTransform(matrix).x < x) start = middle;
    else end = middle;
  }
  return crest.getPointAtLength((start + end) / 2).matrixTransform(matrix).y;
}

function trackCurtain(curtain, sweep, height) {
  const effect = sweep.effect;
  const { duration, delay, iterations, iterationStart, direction, easing } = effect.getTiming();
  const keys = effect.getKeyframes();
  const positions = [];
  const readTop = () => curtain.getBoundingClientRect().top;
  // Reuse the compositor's translation track. A geometry read after an ink
  // update would make the browser resolve those styles synchronously.
  if (delay || iterations !== 1 || iterationStart || direction !== "normal" || easing !== "linear"
    || typeof duration !== "number" || !duration
    || keys[0]?.computedOffset !== 0 || keys.at(-1)?.computedOffset !== 1) return readTop;
  for (const [index, { transform, computedOffset, easing: curve }] of keys.entries()) {
    const match = transform?.match(/^translate3d\(0px, (?:(-?[\d.]+)%|calc\((-?[\d.]+)% \+ ([\d.]+)px\)), 0px\)$/);
    if (curve !== "linear" || (!match && index !== 0)) return readTop;
    // Some engines leave the viewport-dependent clearance unresolved at 0%.
    if (!match) continue;
    const [, percent, calcPercent, pixels = 0] = match;
    positions.push({ time: computedOffset * duration, y: Number(percent ?? calcPercent) / 100 * height + Number(pixels) });
  }
  return () => {
    const time = sweep.currentTime ?? 0;
    let previous = positions[0];
    if (time < previous.time) return readTop();
    for (let index = 1; index < positions.length; index++) {
      const next = positions[index];
      if (time <= next.time) {
        const progress = Math.max(0, time - previous.time) / (next.time - previous.time);
        return previous.y + (next.y - previous.y) * progress;
      }
      previous = next;
    }
    return previous.y;
  };
}

function prepareControl(template, node, index, control) {
  const filter = template.cloneNode(true);
  filter.id = `arrival-control-${index}`;
  const spectrum = filter.querySelector('[result="spectrum"]');
  const front = filter.querySelector('[result="front"]');
  spectrum.setAttribute("href", spectrum.dataset.href);
  front.setAttribute("href", controlWash);
  if (document.documentElement.dataset.theme === "dark") {
    for (const channel of filter.querySelector("feComponentTransfer").children) channel.setAttribute("slope", "1.72");
  }
  template.after(filter);
  node.style.setProperty("--arrival-outline", `url(#${filter.id})`);
  node.classList.add("arrival-inked");
  return { ...control, filter, front };
}

function settleControl(node, { filter, film }) {
  node.classList.remove("arrival-inked");
  node.style.removeProperty("--arrival-outline");
  film?.style.removeProperty("--arrival-portrait-shine");
  filter.remove();
}

function settleName(node) {
  node.classList.remove("arrival-material");
  node.style.removeProperty("--material-settle");
}

export function traceArrival(entrance, sweep) {
  const curtain = entrance.querySelector(".arrival-curtain");
  const ribbon = entrance.querySelector(".arrival-ribbon");
  const crest = ribbon.querySelector("#arrival-ribbon-line");
  const crestMatrix = ribbon.getScreenCTM();
  const crestLength = crest.getTotalLength();
  const controlFilter = document.querySelector("#arrival-control");
  const controls = new Map();
  const visible = new Map();
  const released = [];
  const materialEdges = new Map();
  let nameWash;
  let portraitPop;
  const viewportHeight = innerHeight;
  const halfWidth = innerWidth / 2;
  const skew = crestMatrix?.a ? -crestMatrix.b / crestMatrix.a : Math.tan(4 * Math.PI / 180);
  // Allow for the highest point of the crest and its feather when mounting late.
  const { top: curtainTop, height: curtainHeight } = curtain.getBoundingClientRect();
  const curtainPosition = trackCurtain(curtain, sweep, curtainHeight);
  const feather = curtain.querySelector(".arrival-cover-feather");
  const coverMatrix = feather?.ownerSVGElement.getScreenCTM();
  const left = Number(feather?.getAttribute("x"));
  const right = left + Number(feather?.getAttribute("width"));
  const top = Number(feather?.getAttribute("y"));
  const featherTop = coverMatrix
    ? Math.min(new DOMPoint(left, top).matrixTransform(coverMatrix).y,
      new DOMPoint(right, top).matrixTransform(coverMatrix).y) - curtainTop
    : -Infinity;
  const openingEdge = curtainTop - halfWidth * skew - viewportHeight * .045 - 16;
  const crestOffset = (x) => crestMatrix
    ? crestHeight(crest, crestMatrix, crestLength, x) - curtainTop
    : viewportHeight * .024 + (halfWidth - x) * skew;
  for (const node of document.querySelectorAll(traceTargets)) {
    const { width, height, top, bottom, left } = node.getBoundingClientRect();
    if (!width || !height || bottom <= 0 || top >= viewportHeight) continue;
    if (openingEdge < Math.min(bottom, viewportHeight)) continue;
    const offset = crestOffset(left + width / 2);
    if (node.matches(".identity-name")) {
      if (supportsMaterial) nameWash = { node, start: bottom - offset, distance: height + 64 };
      continue;
    }
    if (controlFilter && node.matches(controlTargets)) {
      // The cover is still opaque above the feather. Arm the expensive SVG
      // graph just ahead of its earliest possible contact, including its bleed.
      const armEdge = bottom - featherTop + height * .45 + 32;
      if (node.matches(".portrait-lens")) {
        controls.set(node, {
          // Start the soft mask just before the crest reaches the bottom of the lens.
          start: bottom - offset + height * .34, distance: height * 1.65, armEdge, film: node.parentElement,
        });
        continue;
      }
      const start = bottom - offset - viewportHeight * .035;
      const distance = Math.min(viewportHeight * .38, start + viewportHeight * .44);
      if (distance > 0) controls.set(node, { start, distance, armEdge });
      continue;
    }
    if (supportsMaterial && node.matches(materialTargets)) {
      materialEdges.set(node, bottom - offset - viewportHeight * .065);
      continue;
    }
    // Restore the original artwork in the soft tail, at the target's own horizontal position.
    const washTail = viewportHeight * .16 + offset;
    visible.set(node, Math.max(0, top) - washTail);
  }
  // Measure every target before adding filters or classes that invalidate styles.
  const materials = [...materialEdges.keys()];
  nameWash?.node.classList.add("arrival-material");
  for (const node of materials) node.classList.add("arrival-material");
  for (const node of visible.keys()) node.classList.add("arrival-inked");

  const sweepEnd = sweep.effect.getComputedTiming().endTime;
  let controlIndex = 0;
  let frame;
  function paint() {
    const edge = curtainPosition();
    for (const [node, pending] of controls) {
      let control = pending;
      if (!control.filter) {
        if (edge > control.armEdge) continue;
        control = prepareControl(controlFilter, node, controlIndex++, control);
        controls.set(node, control);
      }
      const { front, start, distance, film } = control;
      if (edge >= start) continue;
      const progress = (start - edge) / distance;
      if (progress >= 1) {
        settleControl(node, control);
        controls.delete(node);
        const remaining = sweepEnd - sweep.currentTime - 24;
        if (film && remaining >= 170 && node.querySelector(".portrait")?.naturalWidth) {
          // Rebound only after the moving mask has restored the photograph.
          portraitPop = film;
          film.style.setProperty("--arrival-portrait-pop-time", `${Math.min(380, remaining)}ms`);
          film.setAttribute("data-arrival-portrait-pop", "");
        }
      } else {
        front.setAttribute("y", (1.43 - progress * 2.45).toFixed(4));
        film?.style.setProperty("--arrival-portrait-shine", Math.sin(progress * Math.PI).toFixed(3));
      }
    }
    if (nameWash && edge < nameWash.start) {
      const { node, start, distance } = nameWash;
      const progress = (start - edge) / distance;
      if (progress >= 1) {
        settleName(node);
        nameWash = undefined;
      } else {
        node.style.setProperty("--material-settle", (progress * progress * (3 - 2 * progress)).toFixed(3));
      }
    }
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
    if (nameWash || visible.size || materialEdges.size || controls.size) frame = requestAnimationFrame(paint);
  }

  if (nameWash || visible.size || materialEdges.size || controls.size) frame = requestAnimationFrame(paint);
  return () => {
    cancelAnimationFrame(frame);
    if (nameWash) settleName(nameWash.node);
    if (portraitPop) {
      portraitPop.removeAttribute("data-arrival-portrait-pop");
      portraitPop.style.removeProperty("--arrival-portrait-pop-time");
    }
    for (const [node, control] of controls) {
      if (control.filter) settleControl(node, control);
    }
    for (const node of visible.keys()) node.classList.remove("arrival-inked");
    for (const node of released) node.classList.remove("arrival-released");
    for (const node of materials) {
      node.classList.remove("arrival-material", "arrival-flowing");
      node.style.removeProperty("--material-duration");
    }
  };
}
