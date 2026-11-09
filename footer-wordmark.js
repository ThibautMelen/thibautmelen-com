function mountWordmark(wordmark) {
  if (!wordmark || !("IntersectionObserver" in window)) return;

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const events = new AbortController();
  const listener = { signal: events.signal };
  let started = false;

  function settle() {
    wordmark.classList.remove("is-scanning");
    observer.disconnect();
    events.abort();
  }

  const observer = new IntersectionObserver(([{ isIntersecting }]) => {
    if (isIntersecting && !started && !motion.matches && !document.hidden) {
      started = true;
      wordmark.classList.add("is-scanning");
    } else if (!isIntersecting && started) {
      settle();
    }
  });

  wordmark.querySelector(".storm-contours > path:last-child")?.addEventListener("animationend", settle, listener);
  motion.addEventListener("change", ({ matches }) => {
    if (started && matches) settle();
  }, listener);
  document.addEventListener("visibilitychange", () => {
    if (started && document.hidden) settle();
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
    import("./storm-ocean.js").catch(() => {});
  }, { rootMargin: "420px 0px" });
  preload.observe(ocean);
}
