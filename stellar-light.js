const stampSize = 72;
const surfaceLimit = 192;
const lightThreshold = .10;
const stamps = new Map();
const surfaces = new WeakMap();
const palettes = {
  "dark-cool": { cast: "#020612ac", mist: "#6eacc478", rim: "#86d8f086", gleam: "#dcfaff50" },
  "dark-warm": { cast: "#080610a6", mist: "#ba816568", rim: "#f4b18483", gleam: "#ffe1b95a" },
  "light-cool": { cast: "#101d3468", mist: "#6393ac42", rim: "#7bbdce74", gleam: "#e1faff62" },
  "light-warm": { cast: "#2c19235c", mist: "#a9715744", rim: "#d2976f6f", gleam: "#ffe6c061" },
};

function createSurface(width, height) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  return context ? { canvas, context } : null;
}

function lightStamps(dark, warm) {
  const key = `${dark ? "dark" : "light"}-${warm ? "warm" : "cool"}`;
  if (stamps.has(key)) return stamps.get(key);
  const halo = createSurface(stampSize, stampSize);
  const tint = createSurface(stampSize, stampSize);
  if (!halo || !tint) return null;
  const { cast, mist, rim, gleam } = palettes[key];

  const shade = halo.context.createRadialGradient(29, 42, 2, 29, 42, 25);
  shade.addColorStop(0, cast);
  shade.addColorStop(.47, `${cast.slice(0, 7)}46`);
  shade.addColorStop(.78, `${cast.slice(0, 7)}12`);
  shade.addColorStop(1, `${cast.slice(0, 7)}00`);
  halo.context.fillStyle = shade;
  halo.context.fillRect(0, 0, stampSize, stampSize);
  const scatter = halo.context.createRadialGradient(43, 32, 2, 43, 32, 27);
  scatter.addColorStop(0, mist);
  scatter.addColorStop(.48, `${mist.slice(0, 7)}25`);
  scatter.addColorStop(1, `${mist.slice(0, 7)}00`);
  halo.context.fillStyle = scatter;
  halo.context.fillRect(0, 0, stampSize, stampSize);

  const keylight = tint.context.createLinearGradient(0, 41, stampSize, 30);
  keylight.addColorStop(0, cast);
  keylight.addColorStop(.27, `${cast.slice(0, 7)}59`);
  keylight.addColorStop(.48, `${cast.slice(0, 7)}05`);
  keylight.addColorStop(.63, `${rim.slice(0, 7)}24`);
  keylight.addColorStop(.84, rim);
  keylight.addColorStop(1, gleam);
  tint.context.fillStyle = keylight;
  tint.context.fillRect(0, 0, stampSize, stampSize);
  const reflection = tint.context.createRadialGradient(53, 25, 0, 53, 25, 23);
  reflection.addColorStop(0, gleam);
  reflection.addColorStop(.37, `${gleam.slice(0, 7)}27`);
  reflection.addColorStop(1, `${gleam.slice(0, 7)}00`);
  tint.context.fillStyle = reflection;
  tint.context.fillRect(0, 0, stampSize, stampSize);

  const lighting = { halo: halo.canvas, tint: tint.canvas };
  stamps.set(key, lighting);
  return lighting;
}

// The caller positions and orients the object, with positive x toward the hole.
export function paintObjectLight(context, size, tension, dark, warm) {
  const lighting = lightStamps(dark, warm);
  if (!lighting) return;
  const width = size * (1.44 + .22 * tension);
  const height = size * (.98 - .22 * tension);
  context.drawImage(lighting.halo, -width * .51, -height * .48, width, height);
}

export function lightStellarObject(image, strength, inwardAngle, dark, warm) {
  if (!(strength > lightThreshold)) return image;
  const lighting = lightStamps(dark, warm);
  if (!lighting) return image;
  const imageWidth = image.naturalWidth ?? image.width;
  const imageHeight = image.naturalHeight ?? image.height;
  if (!imageWidth || !imageHeight) return image;

  let surface = surfaces.get(image);
  if (!surface) {
    const scale = Math.min(1, surfaceLimit / Math.max(imageWidth, imageHeight));
    surface = createSurface(Math.max(1, Math.round(imageWidth * scale)), Math.max(1, Math.round(imageHeight * scale)));
    if (!surface) return image;
    surfaces.set(image, surface);
  }

  const { canvas, context } = surface;
  const { width, height } = canvas;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, width, height);
  context.globalAlpha = 1;
  context.globalCompositeOperation = "source-over";
  context.drawImage(image, 0, 0, width, height);

  const amount = Math.min(1, (strength - lightThreshold) / (1 - lightThreshold));
  const cosine = Math.cos(inwardAngle);
  const sine = Math.sin(inwardAngle);
  const span = Math.abs(cosine) * width + Math.abs(sine) * height;
  const breadth = Math.abs(sine) * width + Math.abs(cosine) * height;
  context.setTransform(cosine, sine, -sine, cosine, width / 2, height / 2);
  // Match the source silhouette instead of projecting a rectangle onto the field.
  context.globalCompositeOperation = "source-atop";
  context.globalAlpha = (dark ? .76 : .67) * amount * (2 - amount);
  context.drawImage(lighting.tint, -span / 2, -breadth / 2, span, breadth);
  return canvas;
}
