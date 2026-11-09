import { mountThemeGlyph } from "./theme-glyph.js";

const key = "portfolio-theme";
const root = document.documentElement;
const button = document.querySelector(".theme-toggle");
const themeColor = document.querySelector('meta[name="theme-color"]');
const system = matchMedia("(prefers-color-scheme: dark)");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const valid = (theme) => theme === "dark" || theme === "light";
let preference;
let transition;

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
  transition?.skipTransition();
  applyTheme();
}

button.addEventListener("click", () => {
  const selected = valid(preference) ? preference : root.dataset.theme;
  preference = selected === "dark" ? "light" : "dark";
  try { localStorage.setItem(key, preference); } catch {}

  if (reduced.matches || document.hidden || transition || typeof document.startViewTransition !== "function") {
    applyImmediately();
    return;
  }

  const bounds = button.getBoundingClientRect();
  const x = bounds.left + bounds.width / 2;
  const y = bounds.top + bounds.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.style.setProperty("--theme-origin", `${x}px ${y}px`);
  root.style.setProperty("--theme-radius", `${Math.ceil(radius)}px`);

  const current = document.startViewTransition(applyTheme);
  transition = current;
  const finish = () => {
    if (transition === current) transition = undefined;
  };
  current.ready.catch(() => {});
  current.finished.then(finish, finish);
});

system.addEventListener("change", () => {
  if (!valid(preference)) applyImmediately();
});

reduced.addEventListener("change", ({ matches }) => {
  if (matches) transition?.skipTransition();
});

window.addEventListener("storage", (event) => {
  if (event.key !== key && event.key !== null) return;
  preference = event.newValue;
  applyImmediately();
});

applyTheme();
mountThemeGlyph(button, reduced);
button.hidden = false;
