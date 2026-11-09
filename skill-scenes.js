const motion = matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
const scenes = document.querySelectorAll(".skill-ascii");
const wordmark = document.querySelector(".footer-wordmark");

function finish(art) {
  art.classList.remove("is-scanning");
}

function finishAll() {
  for (const art of scenes) finish(art);
  if (wordmark) finish(wordmark);
}

function play(art) {
  if (!motion.matches && !document.hidden) art.classList.add("is-scanning");
}

if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver((entries) => {
    for (const { target, intersectionRatio } of entries) {
      if (intersectionRatio < .25) continue;
      observer.unobserve(target);
      play(target);
    }
  }, { threshold:.25 });

  for (const art of scenes) observer.observe(art);

  if (wordmark) {
    let started = false;
    const wordmarkObserver = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !started) {
        play(wordmark);
        started = wordmark.classList.contains("is-scanning");
      } else if (!entry.isIntersecting && started) {
        settleWordmark();
      }
    });
    function settleWordmark() {
      finish(wordmark);
      wordmarkObserver.disconnect();
    }
    wordmark.lastElementChild?.addEventListener("animationend", settleWordmark, { once: true });
    wordmarkObserver.observe(wordmark);
  }
}

for (const art of scenes) {
  art.closest(".skill").addEventListener("pointerenter", (event) => {
    if (finePointer.matches && event.pointerType !== "touch") play(art);
  });
  art.addEventListener("animationend", () => finish(art));
  art.addEventListener("animationcancel", () => finish(art));
}

motion.addEventListener("change", ({ matches }) => {
  if (matches) finishAll();
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) finishAll();
});
