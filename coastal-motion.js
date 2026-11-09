const scenes = document.querySelectorAll(".margin-sky-art, .margin-sea");
const sea = document.querySelector(".margin-sea");
const launch = sea?.querySelector(".sailboat-launch");
let voyageWidth = 0;

function clearRoute() {
  sea.removeAttribute("data-sailing");
  sea.style.removeProperty("--sailboat-available-width");
  sea.style.removeProperty("--sailboat-exit-x");
}

function resetVoyage() {
  if (!sea?.matches("[data-sailing], [data-sailboat-away]")) return;
  voyageWidth = 0;
  clearRoute();
  sea.removeAttribute("data-sailboat-away");
  launch.removeAttribute("aria-disabled");
  launch.removeAttribute("tabindex");
}

if (sea) {
  const route = sea.querySelector(".sailboat-route");
  const artWidth = sea.querySelector(".sailboat-art").viewBox.baseVal.width;
  const motion = matchMedia("(prefers-reduced-motion: no-preference)");

  function startVoyage() {
    if (document.hidden || sea.matches("[data-sailing], [data-sailboat-away]")) return;
    if (!motion.matches) {
      sea.toggleAttribute("data-waves");
      return;
    }

    const { left, width } = sea.getBoundingClientRect();
    if (!width) return;
    voyageWidth = document.documentElement.clientWidth;
    const available = voyageWidth - left;
    const scale = Number(getComputedStyle(sea).getPropertyValue("--sailboat-exit-scale"));
    const pivot = artWidth * .53;
    const leftAtExit = pivot + (route.getBBox().x - pivot) * scale;
    // Clear the hull and the stretched foam, allowing for roll and font rounding.
    const exit = available * artWidth / width - leftAtExit + 30;
    sea.style.setProperty("--sailboat-available-width", `${available}px`);
    sea.style.setProperty("--sailboat-exit-x", `${exit}px`);
    launch.setAttribute("aria-disabled", "true");
    launch.tabIndex = -1;
    sea.setAttribute("data-sailing", "");
  }

  launch.hidden = false;
  launch.addEventListener("click", startVoyage);
  launch.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse" && event.buttons === 0 && motion.matches
      && !document.documentElement.hasAttribute("data-arrival")) startVoyage();
  });

  route.addEventListener("animationend", (event) => {
    if (event.target !== route || event.animationName !== "sailboat-route"
      || !sea.hasAttribute("data-sailing")) return;
    sea.setAttribute("data-sailboat-away", "");
    clearRoute();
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
