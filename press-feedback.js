for (const link of document.querySelectorAll(".social-link, .dock-link")) {
  link.addEventListener("pointerdown", event => {
    if (event.pointerType === "touch" && event.isPrimary) link.setAttribute("data-pressed", "");
  });

  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    link.addEventListener(type, event => {
      if (event.pointerType === "touch" && event.isPrimary) link.removeAttribute("data-pressed");
    });
  }
}
