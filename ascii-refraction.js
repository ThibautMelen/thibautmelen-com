const palettes = {
  light: ["#091887", "#1d47c9",
    "#1767bb", "#008dbd", "#039da8", "#009671", "#469a5a", "#818d32",
    "#b17b0d", "#c96116", "#d64c3d", "#ce3c70", "#a841a1", "#7848c6", "#5653c4"],
  dark: ["#a5b7ff", "#7898f8",
    "#83a7ff", "#51c5ff", "#3fd9e5", "#47e9bd", "#96e0ab", "#c6de84",
    "#ffcf75", "#ffb080", "#ff9b88", "#ff8fbe", "#eaa1ff", "#b6a0ff", "#9cacf8"],
};

export const currentPalette = () => document.documentElement.dataset.theme === "dark" ? palettes.dark : palettes.light;

export function sampleRefraction(lens, x, y, distance, sample) {
  const feather = (1 - distance * distance * (3 - 2 * distance)) * lens.level;
  const wave = Math.sin((distance * 1.48 - lens.phase) * (Math.PI * 2) + x * 1.9);
  const hue = Math.max(0, Math.min(1, .49 + x * .57 + y * .43 + wave * .21));
  const warp = feather * (lens.touch ? 21 : 2);
  sample.row = 2 + Math.round(hue * (palettes.light.length - 3));
  sample.chroma = Math.min(1, feather * 1.25);
  sample.dx = warp * (x * wave - y * .18);
  sample.dy = warp * (y * wave * .82 + x * .18);
}
