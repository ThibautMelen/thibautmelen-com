const scenes = document.querySelectorAll(".margin-sky-art, .margin-sea");

if (scenes.length && "IntersectionObserver" in window) {
  const visible = new Set();
  const threshold = .01;

  function update(scene) {
    const running = visible.has(scene) && !document.hidden;
    if (running) scene.setAttribute("data-motion-ready", "");
    scene.toggleAttribute("data-motion-running", running);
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
