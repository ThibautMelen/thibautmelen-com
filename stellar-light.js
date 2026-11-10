const stampSize = 72;
const surfaceLimit = 192;
const lightThreshold = .10;
const stamps = new Map();
const surfaces = new WeakMap();
const palettes = {
  "dark-cool": { cast: "#050c1bb0", mist: "#5b9cb563", rim: "#78c2df84", gleam: "#d3effc60" },
  "dark-warm": { cast: "#070d1bad", mist: "#706f8c4b", rim: "#c99f8384", gleam: "#f2d9bd58" },
  "light-cool": { cast: "#2539545a", mist: "#7396b343", rim: "#75b4d177", gleam: "#e4f3f95e" },
  "light-warm": { cast: "#26364f5f", mist: "#8892a23e", rim: "#bd94797d", gleam: "#f2dac064" },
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

  // The cast trails the object, while the refracted mist leans toward the core.
  const shade = halo.context.createRadialGradient(24, 44, 2, 24, 44, 23);
  shade.addColorStop(0, cast);
  shade.addColorStop(.42, `${cast.slice(0, 7)}38`);
  shade.addColorStop(.74, `${cast.slice(0, 7)}10`);
  shade.addColorStop(1, `${cast.slice(0, 7)}00`);
  halo.context.fillStyle = shade;
  halo.context.fillRect(0, 0, stampSize, stampSize);
  const scatter = halo.context.createRadialGradient(48, 30, 1, 48, 30, 23);
  scatter.addColorStop(0, mist);
  scatter.addColorStop(.46, `${mist.slice(0, 7)}22`);
  scatter.addColorStop(1, `${mist.slice(0, 7)}00`);
  halo.context.fillStyle = scatter;
  halo.context.fillRect(0, 0, stampSize, stampSize);

  const keylight = tint.context.createLinearGradient(0, 44, stampSize, 29);
  keylight.addColorStop(0, cast);
  keylight.addColorStop(.25, `${cast.slice(0, 7)}49`);
  keylight.addColorStop(.48, `${cast.slice(0, 7)}00`);
  keylight.addColorStop(.64, `${rim.slice(0, 7)}10`);
  keylight.addColorStop(.78, `${rim.slice(0, 7)}38`);
  keylight.addColorStop(.91, rim);
  keylight.addColorStop(1, gleam);
  tint.context.fillStyle = keylight;
  tint.context.fillRect(0, 0, stampSize, stampSize);
  const reflection = tint.context.createRadialGradient(57, 23, 0, 57, 23, 17);
  reflection.addColorStop(0, gleam);
  reflection.addColorStop(.34, `${gleam.slice(0, 7)}24`);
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
  const width = size * (1.33 + .33 * tension);
  const height = size * (.92 - .26 * tension);
  context.drawImage(lighting.halo, -width * .53, -height * .47, width, height);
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
  // Keep the ambient pass clear and let the strongest key light build near the rim.
  context.globalAlpha = (dark ? .80 : .67) * amount * (.42 + .58 * amount);
  context.drawImage(lighting.tint, -span / 2, -breadth / 2, span, breadth);
  return canvas;
}
