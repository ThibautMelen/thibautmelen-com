import { mountThemeGlyph } from "./theme-glyph.js?v=2";
import { createThemeBurst } from "./theme-burst.js";

const key = "portfolio-theme";
const root = document.documentElement;
const button = document.querySelector(".theme-toggle");
const themeColor = document.querySelector('meta[name="theme-color"]');
const sky = document.querySelectorAll(".margin-sky-art");
const system = matchMedia("(prefers-color-scheme: dark)");
const still = matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)");
const valid = (theme) => theme === "dark" || theme === "light";
let preference;
let transition;
let burst;
let shiftTimer;

try { preference = localStorage.getItem(key); } catch {}

function selectedTheme() {
  return valid(preference) ? preference : system.matches ? "dark" : "light";
}

function notifyThemeChange() {
  if (selectedTheme() !== root.dataset.theme) document.dispatchEvent(new Event("portfolio-theme-will-change"));
}

function applyTheme() {
  const theme = selectedTheme();
  const changed = root.dataset.theme !== theme;
  root.dataset.theme = theme;
  button.setAttribute("aria-pressed", String(theme === "dark"));
  themeColor.content = theme === "dark" ? "#0b1020" : "#ffffff";
  if (changed) document.dispatchEvent(new CustomEvent("portfolio-theme-change", { detail: { theme } }));
}

function clearShift() {
  delete root.dataset.themeShift;
  for (const art of sky) art.style.removeProperty("--sky-ripple-delay");
}

function stopShift() {
  const active = transition;
  transition = undefined;
  active?.skipTransition();
  burst?.stop();
  burst = undefined;
  clearTimeout(shiftTimer);
  delete root.dataset.themeTransition;
  clearShift();
}

function applyImmediately() {
  stopShift();
  applyTheme();
}

function toggleTheme() {
  const selected = valid(preference) ? preference : root.dataset.theme;
  preference = selected === "dark" ? "light" : "dark";
  try { localStorage.setItem(key, preference); } catch {}
  notifyThemeChange();

  if (still.matches || document.hidden || transition || root.hasAttribute("data-arrival")) {
    applyImmediately();
    return;
  }

  stopShift();
  const bounds = button.getBoundingClientRect();
  const x = bounds.left + bounds.width / 2;
  const y = bounds.top + bounds.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.style.setProperty("--theme-x", x + "px");
  root.style.setProperty("--theme-y", y + "px");
  root.style.setProperty("--theme-radius", Math.ceil((radius + 4) / .88) + "px");
  root.style.setProperty("--theme-before", themeColor.content);

  function update(radial = false) {
    if (radial) {
      for (const art of sky) {
        const { width, height, left, top } = art.getBoundingClientRect();
        if (!width || !height) continue;
        const distance = Math.hypot(left + width / 2 - x, top + height / 2 - y);
        const reach = Math.min(1, distance / Math.max(1, radius));
        const delay = Math.max(0, 410 * reach + 140 * reach ** 2 - 65);
        art.style.setProperty("--sky-ripple-delay", Math.round(delay) + "ms");
      }
    }
    root.dataset.themeShift = preference;
    applyTheme();
    burst = createThemeBurst(x, y, () => { burst = undefined; });
    shiftTimer = setTimeout(clearShift, 960);
  }

  if (typeof document.startViewTransition !== "function") {
    update();
    burst?.play();
    return;
  }

  // Keep the celestial glyph and sky in the same reveal as the page.
  root.dataset.themeTransition = "";
  let current;
  try {
    current = document.startViewTransition(() => {
      if (transition === current) update(true);
    });
  } catch {
    delete root.dataset.themeTransition;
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
    delete root.dataset.themeTransition;
  };
  current.ready.then(play, play);
  current.finished.then(finish, finish);
}

button.addEventListener("click", toggleTheme);

// Captured layers can still retarget a pointer click to the root in some browsers.
document.addEventListener("click", (event) => {
  if (!transition || event.target !== root || !event.detail) return;
  const { left, top, right, bottom } = button.getBoundingClientRect();
  if (event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom) {
    toggleTheme();
  }
});

system.addEventListener("change", () => {
  if (!valid(preference)) {
    notifyThemeChange();
    applyImmediately();
  }
});

still.addEventListener("change", ({ matches }) => {
  if (matches) applyImmediately();
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && (transition || burst || root.hasAttribute("data-theme-shift"))) applyImmediately();
});

window.addEventListener("storage", (event) => {
  if (event.key !== key && event.key !== null) return;
  let saved;
  try {
    const storage = localStorage;
    if (event.storageArea !== storage) return;
    // Another tab can supersede a write before its event reaches this page.
    saved = storage.getItem(key);
  } catch { return; }
  if (preference === saved) return;
  preference = saved;
  notifyThemeChange();
  applyImmediately();
});

applyTheme();
mountThemeGlyph(button, still);
button.hidden = false;
