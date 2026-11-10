const tau = 2 * Math.PI;
const captureEnd = 11.66;
const intactProperty = "--stellar-glass-intact";
const intactAttribute = "data-stellar-glass";
const paneGrids = { dock: [6, 3], profile: [4, 2], portrait: [4, 3] };
const materials = {
  light: { body: "#e7eff9c9", edge: "#a3b9db9c", sky: "#ffffffc4", blue: "#8fbfea83", violet: "#c8b8e566", facet: "#668fc3" },
  dark: { body: "#182638c4", edge: "#7ca4d998", sky: "#ddf5ffb2", blue: "#4f96cba1", violet: "#ae8ee988", facet: "#d1f0ff" },
};

function ease(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

function buffer(width, height, scale) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.scale(scale, scale);
  return { canvas, context };
}

function outline(width, height, radius, oval) {
  const points = [];
  if (oval) {
    for (let index = 0; index < 32; index++) {
      const angle = tau * index / 32;
      points.push([width * (.5 + .5 * Math.cos(angle)), height * (.5 + .5 * Math.sin(angle))]);
    }
    return points;
  }
  const corner = Math.max(0, Math.min(radius || 0, width / 2, height / 2));
  if (!corner) return [[0, 0], [width, 0], [width, height], [0, height]];
  const corners = [[width - corner, corner], [width - corner, height - corner],
    [corner, height - corner], [corner, corner]];
  for (const [index, [x, y]] of corners.entries()) {
    for (let step = 0; step <= 4; step++) {
      const angle = (index - 1 + step / 4) * Math.PI / 2;
      points.push([x + corner * Math.cos(angle), y + corner * Math.sin(angle)]);
    }
  }
  return points;
}

function appendPolygon(context, points) {
  context.moveTo(points[0][0], points[0][1]);
  for (let index = 1; index < points.length; index++) context.lineTo(points[index][0], points[index][1]);
  context.closePath();
}

function clipCell(points, nx, ny, split) {
  const next = [];
  let [x, y] = points.at(-1);
  let distance = x * nx + y * ny - split;
  for (const point of points) {
    const [toX, toY] = point;
    const side = toX * nx + toY * ny - split;
    if ((distance <= 0) !== (side <= 0)) {
      const amount = distance / (distance - side);
      next.push([x + amount * (toX - x), y + amount * (toY - y)]);
    }
    if (side <= 0) next.push(point);
    x = toX;
    y = toY;
    distance = side;
  }
  return next;
}

function paintPane(pane, shape, colors, scale) {
  const { left, top, width, height, image, photo, kind } = pane;
  const base = buffer(width, height, scale);
  if (!base) return null;
  const { context } = base;
  context.beginPath();
  appendPolygon(context, shape);
  context.clip();
  context.fillStyle = colors.body;
  context.fillRect(0, 0, width, height);

  const volume = context.createLinearGradient(0, 0, width * .20, height);
  volume.addColorStop(0, colors.sky);
  volume.addColorStop(.37, "#ffffff08");
  volume.addColorStop(.77, "#ffffff00");
  volume.addColorStop(1, colors.blue);
  context.fillStyle = volume;
  context.globalAlpha = .74;
  context.fillRect(0, 0, width, height);

  if (kind === "portrait" && image?.complete && image.naturalWidth) {
    const x = photo ? photo.left - left : width * .095;
    const y = photo ? photo.top - top : height * .095;
    const photoWidth = photo?.width || width * .81;
    const photoHeight = photo?.height || height * .81;
    context.save();
    context.beginPath();
    context.ellipse(x + photoWidth / 2, y + photoHeight / 2, photoWidth / 2, photoHeight / 2, 0, 0, tau);
    context.clip();
    context.globalAlpha = 1;
    context.drawImage(image, x, y, photoWidth, photoHeight);
    context.restore();
  }

  const edge = context.createLinearGradient(0, height * .2, width, height * .8);
  edge.addColorStop(0, colors.sky);
  edge.addColorStop(.28, colors.edge);
  edge.addColorStop(.53, colors.blue);
  edge.addColorStop(.84, colors.violet);
  edge.addColorStop(1, colors.sky);
  context.globalAlpha = .92;
  context.strokeStyle = edge;
  context.lineWidth = kind === "portrait" ? 2.5 : 1.9;
  context.beginPath();
  appendPolygon(context, shape);
  context.stroke();
  return base.canvas;
}

function stampPiece(pane, points, colors, scale, seed) {
  const xs = points.map(point => point[0]);
  const ys = points.map(point => point[1]);
  const left = Math.floor(Math.min(...xs)) - 3;
  const top = Math.floor(Math.min(...ys)) - 3;
  const width = Math.ceil(Math.max(...xs)) - left + 3;
  const height = Math.ceil(Math.max(...ys)) - top + 3;
  const sprite = buffer(width, height, scale);
  if (!sprite) return null;
  const { context } = sprite;
  context.translate(-left, -top);
  const edge = context.createLinearGradient(left, top + height * seed.a, left + width, top + height);
  edge.addColorStop(0, colors.sky);
  edge.addColorStop(.31, colors.blue);
  edge.addColorStop(.52, colors.edge);
  edge.addColorStop(.79, colors.violet);
  edge.addColorStop(1, colors.sky);

  context.beginPath();
  appendPolygon(context, points);
  context.save();
  context.clip();
  context.drawImage(pane.texture, 0, 0, pane.width, pane.height);
  context.strokeStyle = edge;
  context.lineWidth = 3.1;
  context.globalAlpha = .81;
  context.stroke();
  context.restore();
  context.globalAlpha = .54;
  context.strokeStyle = edge;
  context.lineWidth = .76;
  context.stroke();
  const edgeIndex = Math.floor(seed.d * points.length);
  const [x, y] = points[edgeIndex];
  const [toX, toY] = points[(edgeIndex + 1) % points.length];
  context.beginPath();
  context.moveTo(x + (toX - x) * .14, y + (toY - y) * .14);
  context.lineTo(x + (toX - x) * .64, y + (toY - y) * .64);
  context.globalAlpha = .66;
  context.strokeStyle = colors.facet;
  context.lineWidth = .85;
  context.stroke();
  return { canvas: sprite.canvas, left, top, width, height };
}

function tessellate(pane, shape, colors, scale, seeds, sink) {
  const [columns, rows] = paneGrids[pane.kind];
  const { width, height } = pane;
  const sites = Array.from({ length: columns * rows }, (_, index) => {
    const seed = seeds[(index * 19 + pane.index * 29 + 7) % seeds.length];
    const column = index % columns;
    const row = Math.floor(index / columns);
    return { seed, x: width * (column + .19 + seed.a * .62) / columns,
      y: height * (row + .19 + seed.b * .62) / rows };
  });
  const impactX = Math.max(0, Math.min(width, sink.x - pane.left));
  const impactY = Math.max(0, Math.min(height, sink.y - pane.top));
  const pieces = [];

  for (const site of sites) {
    const { seed } = site;
    let points = shape;
    for (const neighbor of sites) {
      if (neighbor === site) continue;
      const nx = neighbor.x - site.x;
      const ny = neighbor.y - site.y;
      points = clipCell(points, nx, ny, ((site.x + neighbor.x) * nx + (site.y + neighbor.y) * ny) / 2);
      if (points.length < 3) break;
    }
    if (points.length < 3) continue;
    let x = 0;
    let y = 0;
    for (const [px, py] of points) {
      x += px / points.length;
      y += py / points.length;
    }
    const sprite = stampPiece(pane, points, colors, scale, seed);
    if (!sprite) return [];
    const order = Math.hypot((x - impactX) / width, (y - impactY) / height) + seed.d * .14;
    pieces.push({
      points, sprite, x, y, order, seed,
      turn: 2.75 + seed.b * 1.48,
      twist: (seed.a - .47) * 4.8,
      kick: (seed.d - .5) * 18,
      origin: { x: 0, y: 0, ready: false },
    });
  }
  pieces.sort((a, b) => a.order - b.order);
  const dock = pane.kind === "dock";
  const spread = dock ? 2.25 : pane.kind === "portrait" ? 1.88 : 2.05;
  pieces.forEach((piece, index) => {
    piece.delay = .39 + spread * (index + piece.seed.a * .55) / pieces.length;
    // Leave the far edge in flight longer as the fragments nearest the pull leave first.
    const flight = (dock ? 2.82 : 2.33) + piece.seed.c * .83 + (dock ? 3.48 : 2.32) * index / pieces.length;
    piece.duration = Math.max(.45, Math.min(captureEnd - pane.start - piece.delay, flight));
  });
  return pieces;
}

export function prepareStellarGlass({ surfaces = [], sink, width, height, dark, seeds }) {
  const panes = [];
  if (!seeds?.length) return { panes, sink, width, height };
  const defaults = dark ? materials.dark : materials.light;
  for (const [index, surface] of surfaces.entries()) {
    const { kind, width, height, left, top, start } = surface;
    if (!paneGrids[kind] || !surface.element || ![width, height, left, top, start].every(Number.isFinite)
      || width <= 0 || height <= 0) continue;
    const colors = { ...defaults, ...surface.colors };
    const scale = Math.min(1.5, 448 / Math.max(width, height));
    const shape = outline(width, height, surface.radius, kind === "portrait");
    const texture = paintPane(surface, shape, colors, scale);
    const resting = buffer(width, height, scale);
    if (!texture || !resting) continue;
    const pane = { ...surface, index: surface.index ?? index, texture, resting, colors, intact: 1, mask: -1, cracks: -1 };
    pane.pieces = tessellate(pane, shape, colors, scale, seeds, sink);
    pane.end = pane.pieces.reduce((end, piece) => Math.max(end, piece.delay + piece.duration), 0);
    if (pane.pieces.length) panes.push(pane);
  }
  return { panes, sink, width, height };
}

function nativeGlass(pane, opacity) {
  const value = Math.round(opacity * 50) / 50;
  if (value === pane.intact) return;
  const { element } = pane;
  if (value < 1) {
    if (pane.intact === 1) element.setAttribute(intactAttribute, "");
    element.style.setProperty(intactProperty, value);
  } else {
    element.style.removeProperty(intactProperty);
    element.removeAttribute(intactAttribute);
  }
  pane.intact = value;
}

export function clearStellarGlass(scene) {
  for (const pane of scene.panes) nativeGlass(pane, 1);
}

function retainedGlass(pane, mask, cracks) {
  if (mask === pane.mask && cracks === pane.cracks) return;
  pane.mask = mask;
  pane.cracks = cracks;
  const { context } = pane.resting;
  const { width, height, pieces, colors } = pane;
  context.clearRect(0, 0, width + 1, height + 1);
  context.save();
  context.beginPath();
  for (const [index, piece] of pieces.entries()) {
    if (mask & (1 << index)) appendPolygon(context, piece.points);
  }
  context.clip();
  context.drawImage(pane.texture, 0, 0, width, height);
  if (cracks) {
    context.beginPath();
    for (const [index, piece] of pieces.entries()) {
      if (cracks & (1 << index)) appendPolygon(context, piece.points);
    }
    context.strokeStyle = colors.edge;
    context.lineWidth = 1.55;
    context.globalAlpha = .81;
    context.stroke();
    context.strokeStyle = colors.sky;
    context.lineWidth = .57;
    context.globalAlpha = .67;
    context.stroke();
  }
  context.restore();
}

function drawRetained(context, pane, opacity) {
  context.save();
  context.globalAlpha = opacity;
  const anchor = pane.anchor;
  if (anchor?.pose) {
    const { a, b, c, d, x, y } = anchor.pose;
    context.translate(anchor.originX + x, anchor.originY + y);
    context.transform(a, b, c, d, 0, 0);
    context.translate(pane.left - anchor.originX, pane.top - anchor.originY);
  } else context.translate(pane.left, pane.top);
  context.drawImage(pane.resting.canvas, 0, 0, pane.width, pane.height);
  context.restore();
}

function drawPiece(context, scene, pane, piece, age) {
  const { sink, width, height } = scene;
  const { sprite, origin } = piece;
  let x = pane.left + piece.x;
  let y = pane.top + piece.y;
  const anchor = pane.anchor;
  const pose = anchor?.pose;
  if (pose) {
    const dx = x - anchor.originX;
    const dy = y - anchor.originY;
    x = anchor.originX + pose.x + pose.a * dx + pose.c * dy;
    y = anchor.originY + pose.y + pose.b * dx + pose.d * dy;
  }
  if (!origin.ready) {
    origin.x = x;
    origin.y = y;
    origin.ready = true;
  }
  const release = ease(age / .21);
  const dx = x + (origin.x - x) * release - sink.x;
  const dy = y + (origin.y - y) * release - sink.y;
  const pull = ease((age - .07) / .93) ** 1.15;
  const angle = piece.turn * pull ** .81;
  const distance = (1 - pull) ** 1.21;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const lift = Math.sin(Math.PI * ease(age / .28));
  const offsetX = (dx * cosine - dy * sine) * distance;
  const offsetY = (dx * sine + dy * cosine) * distance * (1 - .45 * pull);
  const roomX = Math.max(28, offsetX < 0 ? sink.x : width - sink.x);
  const roomY = Math.max(28, offsetY < 0 ? sink.y : height - sink.y);
  const bound = ease((age - .09) / .40);
  const px = sink.x + offsetX + (roomX * Math.tanh(offsetX / roomX) - offsetX) * bound + piece.kick * lift;
  const py = sink.y + offsetY + (roomY * Math.tanh(offsetY / roomY) - offsetY) * bound - 7 * lift;
  const horizon = Math.max(1 - release, ease((Math.hypot(px - sink.x, (py - sink.y) * 1.58) - 10) / 56));
  const opacity = horizon * (1 - ease((age - .86) / .14));
  if (opacity < .015) return;

  context.save();
  context.globalAlpha = opacity;
  context.translate(px, py);
  const carry = 1 - release;
  if (pose) context.transform(1 + (pose.a - 1) * carry, pose.b * carry, pose.c * carry, 1 + (pose.d - 1) * carry, 0, 0);
  context.rotate(piece.twist * pull + piece.kick * .014 * lift);
  const fold = ease((age - .37) / .55);
  const size = 1 - .68 * ease((age - .58) / .42);
  context.scale(size * (1 + fold * .39), size * (1 - fold * .46));
  context.drawImage(sprite.canvas, sprite.left - piece.x, sprite.top - piece.y, sprite.width, sprite.height);
  context.restore();
}

export function paintStellarGlass(context, scene, cue) {
  const time = cue.age * (1 - cue.restore);
  for (const pane of scene.panes) {
    const age = time - pane.start;
    nativeGlass(pane, 1 - ease((age - .055) / .31));
    if (age <= 0 || age >= pane.end) continue;

    const { pieces } = pane;
    const showCracks = Math.floor(pieces.length * ease(age / .46));
    let mask = 0;
    for (const [index, piece] of pieces.entries()) {
      if (age <= piece.delay) mask |= 1 << index;
    }
    if (mask) {
      retainedGlass(pane, mask, mask & ((1 << showCracks) - 1));
      drawRetained(context, pane, ease(age / .16));
    }
    for (const piece of pieces) {
      const flight = (age - piece.delay) / piece.duration;
      if (flight > 0 && flight < 1) drawPiece(context, scene, pane, piece, flight);
    }
  }
}
