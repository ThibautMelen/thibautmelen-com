function mountWordmark(wordmark) {
  if (!wordmark || !("IntersectionObserver" in window)) return;

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const events = new AbortController();
  const listener = { signal: events.signal };
  let visible = false;
  let started = false;

  function settle() {
    wordmark.classList.remove("is-scanning");
    observer.disconnect();
    events.abort();
  }

  function sync() {
    if (!visible || motion.matches || document.hidden) {
      if (started) settle();
      return;
    }
    if (started) return;
    started = true;
    wordmark.classList.add("is-scanning");
  }

  const observer = new IntersectionObserver(([{ isIntersecting }]) => {
    visible = isIntersecting;
    sync();
  });

  const lastContour = wordmark.querySelector(".storm-contours > path:last-child");
  for (const type of ["animationend", "animationcancel"]) lastContour?.addEventListener(type, settle, listener);
  motion.addEventListener("change", sync, listener);
  document.addEventListener("visibilitychange", sync, listener);
  window.addEventListener("pagehide", () => {
    if (started) settle();
  }, listener);
  observer.observe(wordmark);
}

mountWordmark(document.querySelector(".footer-wordmark"));

const ocean = document.querySelector(".storm-ocean");
if (ocean && "IntersectionObserver" in window) {
  const preload = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    preload.disconnect();
    // The static poster also covers a slow or failed module request.
    import("./storm-ocean.js?v=2").catch(() => {});
  }, { rootMargin: "420px 0px" });
  preload.observe(ocean);
}
