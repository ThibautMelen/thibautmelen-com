const scenes = document.querySelectorAll(".margin-sky-art, .margin-sea, .expertise-ascii");
const root = document.documentElement;
const sea = document.querySelector(".margin-sea");
const launch = sea?.querySelector(".sailboat-launch");
let voyageWidth = 0;

function resetVoyage() {
  if (!sea?.hasAttribute("data-sailing")) return;
  voyageWidth = 0;
  sea.removeAttribute("data-sailing");
  sea.style.removeProperty("--sailboat-available-width");
  sea.style.removeProperty("--sailboat-exit-x");
  sea.style.removeProperty("--sailboat-return-x");
  launch.removeAttribute("aria-disabled");
  launch.removeAttribute("tabindex");
}

if (sea) {
  const route = sea.querySelector(".sailboat-route");
  const artWidth = sea.querySelector(".sailboat-art").viewBox.baseVal.width;
  const motion = matchMedia("(prefers-reduced-motion: no-preference)");

  function startVoyage() {
    if (document.hidden || root.hasAttribute("data-stellar-wave")
      || sea.hasAttribute("data-sailing")) return;
    if (!motion.matches) {
      sea.toggleAttribute("data-waves");
      return;
    }

    const { left, width } = sea.getBoundingClientRect();
    if (!width) return;
    voyageWidth = document.documentElement.clientWidth;
    const available = voyageWidth - left;
    const style = getComputedStyle(sea);
    const exitScale = Number(style.getPropertyValue("--sailboat-exit-scale"));
    const returnScale = Number(style.getPropertyValue("--sailboat-return-scale"));
    const pivot = artWidth * .53;
    const hullLeft = route.getBBox().x - pivot;
    const edge = available * artWidth / width - pivot;
    // Clear the hull and the stretched foam, allowing for roll and font rounding.
    const exit = edge - hullLeft * exitScale + 30;
    const offshore = edge - hullLeft * returnScale + 16;
    sea.style.setProperty("--sailboat-available-width", `${available}px`);
    sea.style.setProperty("--sailboat-exit-x", `${exit}px`);
    sea.style.setProperty("--sailboat-return-x", `${offshore}px`);
    launch.setAttribute("aria-disabled", "true");
    launch.tabIndex = -1;
    sea.dataset.sailing = "outbound";
  }

  launch.hidden = false;
  launch.addEventListener("click", startVoyage);
  launch.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse" && event.buttons === 0 && motion.matches
      && !root.hasAttribute("data-arrival")) startVoyage();
  });

  route.addEventListener("animationend", (event) => {
    if (event.target !== route) return;
    if (event.animationName === "sailboat-route" && sea.dataset.sailing === "outbound") {
      sea.dataset.sailing = "return";
    } else if (event.animationName === "sailboat-home" && sea.dataset.sailing === "return") {
      resetVoyage();
    }
  });
  window.addEventListener("resize", () => {
    // The horizontal clip stays valid when browser chrome changes only the height.
    if (voyageWidth && voyageWidth !== document.documentElement.clientWidth) resetVoyage();
  }, { passive: true });
  window.addEventListener("pagehide", resetVoyage);
  motion.addEventListener("change", () => {
    sea.removeAttribute("data-waves");
    resetVoyage();
  });
}

if (scenes.length && "IntersectionObserver" in window) {
  const visible = new Set();
  const threshold = .01;

  function update(scene) {
    const running = visible.has(scene) && !document.hidden;
    if (running) scene.setAttribute("data-motion-ready", "");
    scene.toggleAttribute("data-motion-running", running);
    if (!running && scene === sea) resetVoyage();
  }

  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting, intersectionRatio } of entries) {
      if (isIntersecting && intersectionRatio >= threshold) visible.add(target);
      else visible.delete(target);
      update(target);
    }
  }, { threshold });
  for (const scene of scenes) observer.observe(scene);

  const updateAll = () => scenes.forEach(update);
  document.addEventListener("visibilitychange", updateAll);
  window.addEventListener("pageshow", updateAll);
  window.addEventListener("pagehide", () => {
    for (const scene of scenes) scene.removeAttribute("data-motion-running");
  });
}
