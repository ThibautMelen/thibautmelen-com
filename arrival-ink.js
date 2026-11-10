const materialTargets = [
  ".pitch", ".background > p", ".dock-title", ".social-secondary a", ".section-title", ".expertise-group h3", ".skill",
].join(", ");
const controlTargets = ".dock, .social-primary .social-link";
const traceTargets = [
  ".identity", materialTargets, controlTargets,
  ".theme-toggle", ".coastal-scene", ".margin-sky-art", ".margin-sea", ".margin-supernova",
  ".storm-image",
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

function prepareControl(template, node, index, start, distance) {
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
  return { filter, front, start, distance };
}

function settleControl(node, filter) {
  node.classList.remove("arrival-inked");
  node.style.removeProperty("--arrival-outline");
  filter.remove();
}

export function traceArrival(entrance, sweep) {
  const curtain = entrance.querySelector(".arrival-curtain");
  const ribbon = entrance.querySelector(".arrival-ribbon");
  const crest = ribbon.querySelector("#arrival-ribbon-line");
  const crestMatrix = ribbon.getScreenCTM();
  const crestLength = crest.getTotalLength();
  const identity = document.querySelector(".identity");
  const controlFilter = document.querySelector("#arrival-control");
  const controls = new Map();
  const visible = new Map();
  const released = [];
  const materialEdges = new Map();
  const viewportHeight = innerHeight;
  const halfWidth = innerWidth / 2;
  const skew = crestMatrix?.a ? -crestMatrix.b / crestMatrix.a : Math.tan(4 * Math.PI / 180);
  // Allow for the highest point of the crest and its feather when mounting late.
  const curtainTop = curtain.getBoundingClientRect().top;
  const openingEdge = curtainTop - halfWidth * skew - viewportHeight * .045 - 16;
  const crestOffset = (x) => crestMatrix
    ? crestHeight(crest, crestMatrix, crestLength, x) - curtainTop
    : viewportHeight * .024 + (halfWidth - x) * skew;
  const centerCrest = crestOffset(halfWidth);

  for (const node of document.querySelectorAll(traceTargets)) {
    const { width, height, top, bottom, left } = node.getBoundingClientRect();
    if (!width || !height || bottom <= 0 || top >= viewportHeight) continue;
    if (node === identity) {
      const portrait = identity.querySelector(".portrait-bubble").getBoundingClientRect();
      const x = portrait.left + portrait.width / 2;
      const offset = crestOffset(x);
      const releaseEdge = portrait.top + portrait.height / 2 - offset;
      if (curtainTop >= releaseEdge) {
        visible.set(identity, releaseEdge);
        if (supportsMaterial) {
          materialEdges.set(identity.querySelector(".identity-name"), releaseEdge - viewportHeight * .16);
        }
      }
      continue;
    }
    if (openingEdge < Math.min(bottom, viewportHeight)) continue;
    if (controlFilter && node.matches(controlTargets)) {
      const x = left + width / 2;
      const offset = crestOffset(x);
      const start = bottom - offset - viewportHeight * .035;
      const distance = Math.min(viewportHeight * .38, start + viewportHeight * .44);
      if (distance > 0) controls.set(node, { start, distance });
      continue;
    }
    if (supportsMaterial && node.matches(materialTargets)) {
      const crest = centerCrest + (halfWidth - left - width / 2) * skew;
      materialEdges.set(node, bottom - crest - viewportHeight * .065);
      continue;
    }
    // Restore the original artwork in the soft tail, at the target's own horizontal position.
    const washTail = viewportHeight * .19 + (halfWidth - left) * skew;
    visible.set(node, Math.max(0, top) - washTail);
  }
  // Measure every target before adding filters or classes that invalidate styles.
  let controlIndex = 0;
  for (const [node, { start, distance }] of controls) {
    controls.set(node, prepareControl(controlFilter, node, controlIndex++, start, distance));
  }
  const materials = [...materialEdges.keys()];
  for (const node of materials) node.classList.add("arrival-material");
  for (const node of visible.keys()) node.classList.add("arrival-inked");

  const sweepEnd = sweep.effect.getComputedTiming().endTime;
  let frame;
  function paint() {
    const edge = curtain.getBoundingClientRect().top;
    for (const [node, { filter, front, start, distance }] of controls) {
      if (edge >= start) continue;
      const progress = (start - edge) / distance;
      if (progress >= 1) {
        settleControl(node, filter);
        controls.delete(node);
      } else {
        front.setAttribute("y", (1.43 - progress * 2.45).toFixed(4));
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
    if (visible.size || materialEdges.size || controls.size) frame = requestAnimationFrame(paint);
  }

  if (visible.size || materialEdges.size || controls.size) frame = requestAnimationFrame(paint);
  return () => {
    cancelAnimationFrame(frame);
    for (const [node, { filter }] of controls) settleControl(node, filter);
    for (const node of visible.keys()) node.classList.remove("arrival-inked");
    for (const node of released) node.classList.remove("arrival-released");
    for (const node of materials) {
      node.classList.remove("arrival-material", "arrival-flowing");
      node.style.removeProperty("--material-duration");
    }
  };
}
