import { mountThemeGlyph } from "./theme-glyph.js";
import { createThemeBurst } from "./theme-burst.js";

const key = "portfolio-theme";
const root = document.documentElement;
const button = document.querySelector(".theme-toggle");
const themeColor = document.querySelector('meta[name="theme-color"]');
const system = matchMedia("(prefers-color-scheme: dark)");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const valid = (theme) => theme === "dark" || theme === "light";
let preference;
let transition;
let burst;

try { preference = localStorage.getItem(key); } catch {}

function applyTheme() {
  const theme = valid(preference) ? preference : system.matches ? "dark" : "light";
  const changed = root.dataset.theme !== theme;
  root.dataset.theme = theme;
  button.setAttribute("aria-pressed", String(theme === "dark"));
  themeColor.content = theme === "dark" ? "#0b1020" : "#ffffff";
  if (changed) document.dispatchEvent(new CustomEvent("portfolio-theme-change", { detail: { theme } }));
}

function applyImmediately() {
  const active = transition;
  transition = undefined;
  active?.skipTransition();
  burst?.stop();
  burst = undefined;
  applyTheme();
}

function toggleTheme() {
  const selected = valid(preference) ? preference : root.dataset.theme;
  preference = selected === "dark" ? "light" : "dark";
  try { localStorage.setItem(key, preference); } catch {}

  if (reduced.matches || document.hidden || transition) {
    applyImmediately();
    return;
  }

  const bounds = button.getBoundingClientRect();
  const x = bounds.left + bounds.width / 2;
  const y = bounds.top + bounds.height / 2;
  burst?.stop();

  function update() {
    applyTheme();
    if (!reduced.matches && !document.hidden) {
      burst = createThemeBurst(x, y, () => { burst = undefined; });
    }
  }

  if (typeof document.startViewTransition !== "function") {
    update();
    burst?.play();
    return;
  }

  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.style.setProperty("--theme-x", x + "px");
  root.style.setProperty("--theme-y", y + "px");
  root.style.setProperty("--theme-radius", Math.ceil((radius + 4) / .92) + "px");
  root.style.setProperty("--theme-before", themeColor.content);

  let current;
  try {
    current = document.startViewTransition(() => {
      if (transition === current) update();
    });
  } catch {
    update();
    burst?.play();
    return;
  }
  transition = current;
  const play = () => {
    if (transition === current) burst?.play();
  };
  const finish = () => {
    if (transition !== current) return;
    burst?.play();
    transition = undefined;
  };
  current.ready.then(play, () => {});
  current.finished.then(finish, finish);
}

button.addEventListener("click", toggleTheme);

// The view transition temporarily intercepts clicks on the captured button.
document.addEventListener("click", (event) => {
  if (!transition || event.target !== root || !event.detail) return;
  const { left, top, right, bottom } = button.getBoundingClientRect();
  if (event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom) {
    toggleTheme();
  }
});

system.addEventListener("change", () => {
  if (!valid(preference)) applyImmediately();
});

reduced.addEventListener("change", ({ matches }) => {
  if (matches) applyImmediately();
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && (transition || burst)) applyImmediately();
});

window.addEventListener("storage", (event) => {
  if (event.key !== key && event.key !== null) return;
  preference = event.newValue;
  applyImmediately();
});

applyTheme();
mountThemeGlyph(button, reduced);
button.hidden = false;
