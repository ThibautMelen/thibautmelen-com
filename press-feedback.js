const links = document.querySelectorAll(".social-link, .dock-link");

for (const link of links) {
  link.addEventListener("pointerdown", event => {
    if (event.pointerType === "touch" && event.isPrimary) link.setAttribute("data-pressed", "");
  });

  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    link.addEventListener(type, event => {
      if (event.pointerType === "touch" && event.isPrimary) link.removeAttribute("data-pressed");
    });
  }
}

function clearPresses() {
  for (const link of links) link.removeAttribute("data-pressed");
}

window.addEventListener("pagehide", clearPresses);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) clearPresses();
});
