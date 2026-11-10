const divisions = 3;
const pointsPerSide = divisions + 1;
const surfaceSize = 288;
const warpThreshold = .16;
const mesh = new Float64Array(pointsPerSide * pointsPerSide * 2);
let surface;
let painter;

function warpMesh(width, height, strength, phase, angle) {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const length = Math.abs(cosine) * width + Math.abs(sine) * height;
  const breadth = Math.abs(sine) * width + Math.abs(cosine) * height;
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;

  for (let row = 0; row <= divisions; row++) {
    const y = (row / divisions - .5) * height;
    for (let column = 0; column <= divisions; column++) {
      const x = (column / divisions - .5) * width;
      const along = (x * cosine + y * sine) / length;
      const across = (-x * sine + y * cosine) / breadth;
      const lead = along + .5;
      const wave = phase + along * 5.2;

      // The forward edge accelerates as the cross section narrows and its spine curls.
      const pull = .29 * lead * lead - .052 + across * .14 * Math.sin(wave) * (.3 + .7 * lead);
      const pinch = across * (.10 + .41 * lead * lead);
      const curl = .24 * Math.sin(wave) * (.18 + .82 * lead) + .15 * lead * lead;
      const long = (along + strength * pull) * length;
      const cross = (across + strength * (curl - pinch)) * breadth;
      const warpedX = long * cosine - cross * sine;
      const warpedY = long * sine + cross * cosine;
      const index = (row * pointsPerSide + column) * 2;
      mesh[index] = warpedX;
      mesh[index + 1] = warpedY;
      left = Math.min(left, warpedX);
      top = Math.min(top, warpedY);
      right = Math.max(right, warpedX);
      bottom = Math.max(bottom, warpedY);
    }
  }

  return { left: left - 1, top: top - 1, width: right - left + 2, height: bottom - top + 2 };
}

function triangle(context, image, a, b, c, cell, upper) {
  const ax = mesh[a], ay = mesh[a + 1];
  const bx = mesh[b], by = mesh[b + 1];
  const cx = mesh[c], cy = mesh[c + 1];
  const xx = (upper ? bx - ax : bx - cx) / cell.width;
  const xy = (upper ? by - ay : by - cy) / cell.width;
  const yx = (upper ? cx - bx : cx - ax) / cell.height;
  const yy = (upper ? cy - by : cy - ay) / cell.height;

  context.save();
  // Adjacent clips meet at the same vertices and add their fractional edge coverage.
  context.beginPath();
  context.moveTo(ax, ay);
  context.lineTo(bx, by);
  context.lineTo(cx, cy);
  context.closePath();
  context.clip();
  context.transform(xx, xy, yx, yy, ax - xx * cell.x - yx * cell.y, ay - xy * cell.x - yy * cell.y);
  // Clipping a complete image avoids fractional source-crop gaps in WebKit.
  context.drawImage(image, -cell.imageWidth / 2, -cell.imageHeight / 2, cell.imageWidth, cell.imageHeight);
  context.restore();
}

export function drawWarpedObject(context, image, width, height, strength, phase, inwardAngle = 0) {
  const size = Math.max(width, height);
  const imageWidth = image.naturalWidth ?? image.width;
  const imageHeight = image.naturalHeight ?? image.height;
  if (!Number.isFinite(size) || width <= 0 || height <= 0 || !imageWidth || !imageHeight) return;

  if (strength > warpThreshold && size > 30 && typeof document !== "undefined" && !surface) {
    surface = document.createElement("canvas");
    surface.width = surface.height = surfaceSize;
    painter = surface.getContext("2d");
  }
  if (!(strength > warpThreshold) || size <= 30 || !painter) {
    context.drawImage(image, -width / 2, -height / 2, width, height);
    return;
  }

  const t = Math.min(1, (strength - warpThreshold) / (1 - warpThreshold));
  const aspect = Math.min(width, height) / size;
  const amount = t * t * (3 - 2 * t) * Math.min(1, (size - 30) / 24, aspect / .70);
  const bounds = warpMesh(width, height, amount, Number.isFinite(phase) ? phase : 0,
    Number.isFinite(inwardAngle) ? inwardAngle : 0);
  const density = Math.min(1.4, (surfaceSize - 1) / Math.max(bounds.width, bounds.height));
  const pixelWidth = Math.ceil(bounds.width * density);
  const pixelHeight = Math.ceil(bounds.height * density);

  painter.setTransform(1, 0, 0, 1, 0, 0);
  painter.clearRect(0, 0, pixelWidth, pixelHeight);
  painter.setTransform(density, 0, 0, density, -bounds.left * density, -bounds.top * density);
  // Warp at full source opacity, then blend the finished image into the field once.
  painter.globalCompositeOperation = "lighter";

  const stepX = width / divisions;
  const stepY = height / divisions;
  const cell = { width: stepX, height: stepY, imageWidth: width, imageHeight: height };

  for (let row = 0; row < divisions; row++) {
    cell.y = -height / 2 + row * stepY;
    for (let column = 0; column < divisions; column++) {
      cell.x = -width / 2 + column * stepX;
      const a = (row * pointsPerSide + column) * 2;
      const b = a + 2;
      const c = a + pointsPerSide * 2;
      const d = c + 2;
      triangle(painter, image, a, b, d, cell, true);
      triangle(painter, image, a, d, c, cell, false);
    }
  }

  context.drawImage(surface, 0, 0, pixelWidth, pixelHeight, bounds.left, bounds.top,
    pixelWidth / density, pixelHeight / density);
}
