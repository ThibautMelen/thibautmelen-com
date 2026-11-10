import { lightStellarObject, paintObjectLight } from "./stellar-light.js";
import { drawWarpedObject } from "./stellar-warp.js";

const launchDelay = 1.32;
const stagger = 1.14;
const captureEnd = 11.66;
const opacityProperty = "--stellar-tile-opacity";

function smooth(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

function snapshot({ image, width, height, radius, background }) {
  if (!image?.complete || !image.naturalWidth || width <= 0 || height <= 0) return null;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * 1.5);
  canvas.height = Math.ceil(height * 1.5);
  const context = canvas.getContext("2d");
  if (!context) return null;

  // Match the tile's original crop, including the solid backing of a transparent image.
  context.scale(canvas.width / width, canvas.height / height);
  context.beginPath();
  context.roundRect(0, 0, width, height, Number.isFinite(radius) ? Math.max(0, radius) : width * .23);
  context.clip();
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
  }
  context.drawImage(image, 0, 0, width, height);
  return canvas;
}

export function prepareStellarApps({ icons = [], sink, width = sink.x * 2, height = sink.y * 2, dark, seeds, rail }) {
  const tiles = [];
  for (const [index, icon] of icons.entries()) {
    const { left, top, width: tileWidth, height, element } = icon;
    if (!element || ![left, top, tileWidth, height].every(Number.isFinite)) continue;
    const image = snapshot(icon);
    if (!image) continue;
    const { a, b, c, d } = seeds[(14 + index * 31) % seeds.length];
    const warm = index % 2 === 0;
    const launch = icon.launch ?? launchDelay + index * stagger;
    const duration = Math.min(captureEnd - launch, (icon.launch === undefined ? 4.78 : 5.32) + a * .55);
    if (duration <= 0) continue;
    tiles.push({
      element, image, width: tileWidth, height,
      dx: left + tileWidth / 2 - sink.x,
      dy: top + height / 2 - sink.y,
      launch, duration,
      turn: 3.83 + b * .68,
      lean: (c - .5) * .23,
      phase: d * Math.PI * 2,
      warm, opacity: 1,
      ink: dark ? (warm ? "#f1b78e" : "#87d7f0") : (warm ? "#b38469" : "#5a80b3"),
    });
  }
  return { tiles, sink, width, height, dark, rail, point: { x: 0, y: 0 } };
}

function setTileOpacity(tile, opacity) {
  const rounded = Math.round(opacity * 50) / 50;
  if (rounded === tile.opacity) return;
  tile.opacity = rounded;
  if (rounded === 1) tile.element.style.removeProperty(opacityProperty);
  else tile.element.style.setProperty(opacityProperty, rounded);
}

export function clearStellarApps(scene) {
  for (const tile of scene.tiles) setTileOpacity(tile, 1);
}

function confine(offset, before, after, padding) {
  const room = Math.max(padding * 2, (offset < 0 ? before : after) - padding);
  const feather = room * .37;
  const interior = Math.min(Math.abs(offset), room - feather);
  return Math.sign(offset) * (interior + feather * Math.tanh((Math.abs(offset) - interior) / feather));
}

function follow({ sink, width, height, point }, tile, age) {
  const lift = smooth(age / .24) * (1 - smooth((age - .28) / .46));
  const draw = smooth((age - .12) / .88);
  const spin = tile.turn * draw ** .79;
  const distance = (1 - draw) ** 1.22;
  const cosine = Math.cos(spin);
  const sine = Math.sin(spin);
  const offsetX = (tile.dx * cosine - tile.dy * sine) * distance;
  const offsetY = (tile.dx * sine + tile.dy * cosine) * distance * (1 - .47 * draw) - tile.height * .68 * lift;
  const bound = smooth(age / .18);
  point.x = sink.x + offsetX * (1 - bound) + confine(offsetX, sink.x, width - sink.x, tile.width * .42) * bound;
  point.y = sink.y + offsetY * (1 - bound) + confine(offsetY, sink.y, height - sink.y, tile.height * .42) * bound;
}

function copyClearance(rail, x, y, radius) {
  if (!rail) return 1;
  const horizontal = Math.min(x - rail.left, rail.right - x);
  const vertical = Math.min(y - rail.top, rail.bottom - y);
  return 1 - .43 * smooth((horizontal + radius) / (radius + 12))
    * smooth((vertical + radius) / (radius + 12));
}

function paintWake(context, scene, tile, age, x, y, opacity, fold) {
  const tail = Math.max(0, age - .08 - .07 * fold);
  context.beginPath();
  for (let index = 0; index < 5; index++) {
    follow(scene, tile, tail + (age - tail) * index / 5);
    if (index === 0) context.moveTo(scene.point.x, scene.point.y);
    else context.lineTo(scene.point.x, scene.point.y);
  }
  context.lineTo(x, y);
  context.lineCap = "round";
  context.strokeStyle = tile.ink;
  context.globalAlpha = opacity * .15;
  context.lineWidth = 2.4 - fold;
  context.stroke();
  context.globalAlpha = opacity * .45;
  context.lineWidth = .72;
  context.stroke();
}

export function paintStellarApps(context, scene, cue) {
  const { sink, rail, dark, tiles, point } = scene;
  for (const tile of tiles) {
    const age = Math.min(1, (cue.age - tile.launch) / tile.duration) * (1 - cue.restore);
    // Bring the copy up to full ink before the original fully leaves the dock.
    const reveal = smooth((age - .025) / .12);
    const detach = smooth((age - .055) / .16);
    setTileOpacity(tile, 1 - detach);
    if (age <= 0 || age >= 1) continue;

    follow(scene, tile, age);
    const { x, y } = point;
    const dx = sink.x - x;
    const dy = sink.y - y;
    const fold = smooth((age - .55) / .39);
    const aperture = smooth((Math.hypot(dx, dy * 1.62) - 12) / 64);
    const clearance = 1 - (1 - copyClearance(rail, x, y, tile.width * .5)) * smooth((age - .25) / .18);
    const visible = reveal * aperture * clearance * (1 - smooth((age - .88) / .12));
    if (visible < .012) continue;

    const toward = Math.atan2(dy, dx);
    const arc = smooth((age - .12) / .60);
    const tilt = tile.lean * Math.sin(age * 5 + tile.phase) * reveal + arc * (.38 + tile.lean);
    const scale = 1 + .12 * Math.sin(Math.PI * smooth(age / .47)) - .76 * smooth((age - .73) / .27);
    const width = tile.width * scale;
    const height = tile.height * scale;
    const keylight = smooth((age - .14) / .26) * (1 - smooth((age - .65) / .32));

    context.save();
    const wake = visible * smooth((age - .10) / .22);
    if (wake > .035) paintWake(context, scene, tile, age, x, y, wake, fold);
    context.translate(x, y);
    context.rotate(toward);
    if (visible * keylight > .09) {
      context.globalAlpha = visible * keylight * .42;
      paintObjectLight(context, width, fold, dark, tile.warm);
    }
    context.globalAlpha = visible;
    context.scale(1 + .87 * fold, 1 - .48 * fold);
    context.rotate(tilt - toward);
    const image = lightStellarObject(tile.image, keylight * .64, toward - tilt, dark, tile.warm);
    drawWarpedObject(context, image, width, height, fold * .87, tile.phase + age * 4.8, toward - tilt);
    context.restore();
  }
}
