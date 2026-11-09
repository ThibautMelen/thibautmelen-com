const motion = matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
const scenes = new Map(
  [...document.querySelectorAll(".skill-ascii")].map((art) => [art, art.textContent])
);
const active = new Map();

const sweeps = {
  across: (_row, column) => column,
  up: (row, _column, height) => height - 1 - row,
  diagonal: (row, column) => row + column,
  center: (row, column, height, width) =>
    Math.abs(row - (height - 1) / 2) + Math.abs(column - (width - 1) / 2)
};

function finish(art) {
  clearInterval(active.get(art));
  active.delete(art);
  art.textContent = scenes.get(art);
}

function finishAll() {
  for (const art of active.keys()) finish(art);
}

function play(art) {
  if (motion.matches || document.hidden || active.has(art)) return;

  const lines = scenes.get(art).split("\n");
  const width = Math.max(...lines.map((line) => line.length));
  const sweep = sweeps[art.dataset.sweep];
  const cells = lines.map((line, row) => Array.from(line, (character, column) => ({
    character,
    rank: sweep(row, column, lines.length, width)
  })));
  const ranks = cells.flat().filter(({ character }) => character !== " ").map(({ rank }) => rank);
  const start = Math.min(...ranks);
  const end = Math.max(...ranks);
  const frames = 8;
  let frame = 0;

  function paint() {
    const threshold = start + (end - start + 1) * frame / frames;
    art.textContent = cells.map((line) => line.map(({ character, rank }) => {
      if (character === " " || rank < threshold) return character;
      return rank < threshold + 2 ? "." : " ";
    }).join("")).join("\n");
  }

  paint();
  active.set(art, setInterval(() => {
    frame += 1;
    if (frame === frames) finish(art);
    else paint();
  }, 85));
}

if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      play(target);
    }
  });

  for (const art of scenes.keys()) observer.observe(art);
}

for (const art of scenes.keys()) {
  art.closest(".skill").addEventListener("pointerenter", (event) => {
    if (finePointer.matches && event.pointerType !== "touch") play(art);
  });
}

motion.addEventListener("change", ({ matches }) => {
  if (matches) finishAll();
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) finishAll();
});
