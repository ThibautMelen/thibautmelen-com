const boat = document.querySelector(".margin-sea");

if (boat && "IntersectionObserver" in window) {
  let visible = false;

  function update() {
    const running = visible && !document.hidden;
    if (running) boat.setAttribute("data-boat-ready", "");
    boat.toggleAttribute("data-boat-running", running);
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio > 0;
    update();
  });
  observer.observe(boat);

  document.addEventListener("visibilitychange", update);
  window.addEventListener("pagehide", () => boat.removeAttribute("data-boat-running"));
  window.addEventListener("pageshow", update);
}
