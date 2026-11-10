import { lightStellarObject, paintObjectLight } from "./stellar-light.js";
import { drawWarpedObject } from "./stellar-warp.js";

const poses = {
  glide: { sway: .027, phaseSpeed: 5.0, bank: .12, give: .12, bend: .10 },
  hover: { sway: .020, phaseSpeed: 5.8, bank: .10, give: .08, bend: .07 },
  flex: { sway: .025, phaseSpeed: 4.2, bank: .14, give: .13, bend: .22 },
  rock: { sway: .032, phaseSpeed: 3.8, bank: .20, give: .15, bend: .10 },
  pastry: { sway: .030, phaseSpeed: 3.6, bank: .15, give: .08, bend: .08, turn: .88, crumbs: true },
  cloth: { sway: .027, phaseSpeed: 7.6, bank: .09, give: .30, bend: .34, fold: .36, light: .67 },
};
const arrivals = [
  { name: "croissant", size: 151, origin: [-1, .56, .38], pose: "pastry" },
  { name: "french-flag", size: 162, origin: [1, .55, .47], pose: "cloth" },
  { name: "grandmother-cart", size: 161, origin: [-1, .50, .51], pose: "glide" },
  { name: "nokia-3310", size: 122, origin: [1, .43, .36], pose: "hover" },
  { name: "daft-punk", size: 150, origin: [-1, .64, .27], pose: "hover" },
  { name: "palm-tree", size: 160, origin: [1, .62, .67], pose: "flex" },
  { name: "cow", size: 148, origin: [-1, .49, .46], pose: "glide" },
  { name: "mp3-player", size: 120, origin: [1, .64, .23], pose: "hover" },
  { name: "car", size: 158, origin: [1, .39, .37], pose: "glide" },
  { name: "eiffel-tower", size: 163, origin: [-1, .60, .66], pose: "flex" },
  { name: "luffy-hat", size: 126, origin: [1, .66, .24], pose: "rock" },
  { name: "cactus", size: 133, origin: [1, .47, .66], pose: "flex" },
  { name: "t-rex", size: 158, origin: [-1, .56, .78], pose: "glide" },
  { name: "pirate-galleon", size: 173, origin: [1, .55, .72], pose: "rock" },
  { name: "ice-cream", size: 122, origin: [-1, .65, .23], pose: "rock" },
  { name: "mac", size: 133, origin: [-1, .62, .72], pose: "hover" },
  { name: "heart", size: 115, origin: [1, .40, .53], pose: "flex" },
  { name: "camera", size: 133, origin: [1, .55, .86], pose: "hover" },
];
const objectCache = new Map();
const wakeMarks = [".", ":", "~"];
const cadence = .93;
const preloadCount = 4;
const lookAhead = 1.45;
const cycle = cadence * arrivals.length;
const turn = Math.PI * 2;
const wakeFont = "500 10px ui-monospace, Menlo, monospace";

function requestObject(name) {
  const cached = objectCache.get(name);
  if (cached) return cached;
  const image = new Image();
  const object = { image, ready: false };
  image.decoding = "async";
  image.addEventListener("load", () => {
    const ready = () => { object.ready = image.naturalWidth > 0; };
    if (image.decode) image.decode().then(ready, ready);
    else ready();
  }, { once: true });
  image.addEventListener("error", () => objectCache.delete(name), { once: true });
  objectCache.set(name, object);
  image.src = new URL(`./assets/stellar-objects/${name}.webp`, import.meta.url).href;
  return object;
}

function smooth(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

function noise(seed) {
  seed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
  seed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
  return ((seed ^ (seed >>> 16)) >>> 0) / 4294967296;
}

function motionFor(route, lap) {
  if (route.motionLap === lap) return route.motion;
  const seed = route.seed ^ Math.imul(lap + 1, 0x9e3779b1);
  const take = index => noise(seed ^ Math.imul(index, 0x85ebca6b));
  // Sample the lap once so a reversal retraces the same orbit and body motion.
  route.motion = {
    curvature: 2.34 + take(1) * .57,
    spin: route.spin * (.89 + take(2) * .23),
    phase: route.phase + take(3) * turn,
    pace: .88 + take(4) * .25,
    shape: .94 + take(5) * .20,
    tightenAt: .47 + take(6) * .085,
    warpAt: .29 + take(7) * .08,
    roll: take(8) < .5 ? -1 : 1,
  };
  route.motionLap = lap;
  return route.motion;
}

export function prepareStellarObjects({ width, height, sink, dark, seeds, rail }) {
  const narrow = width < 600;
  const scale = Math.max(.37, Math.min(1, width / 1150));
  const railWidth = Math.min(480, width - 48);
  const reading = rail ?? {
    left: (width - railWidth) / 2, right: (width + railWidth) / 2,
    top: Math.max(0, sink.y - height * .36), bottom: height,
  };
  const hoverSeed = Math.floor(Math.random() * 4294967296);
  // The finite hold still makes the whole collection reachable across repeat visits.
  const offset = 2 + hoverSeed % (arrivals.length - 2);
  const roster = [...arrivals.slice(0, 2), ...arrivals.slice(offset), ...arrivals.slice(2, offset)];
  const routes = roster.map(({ name, size, origin: [side, depth, level], pose }, index) => {
    const { a, b, c, d } = seeds[(17 + index * 19) % seeds.length];
    const extent = size * scale;
    const margin = side < 0 ? reading.left : width - reading.right;
    const room = margin > extent * 1.12;
    const inset = room
      ? Math.max(extent * .58, Math.min(margin - extent * .58, margin * (depth + (a - .5) * .13)))
      : width * (.14 + a * .1);
    const x = side < 0 ? inset : width - inset;
    let y = height * (level + (b - .5) * .09);
    // A narrow view uses the space above the copy when the side margins cannot fit the image.
    if (!room && reading.top > extent * 2) y = reading.top * (.32 + level * .42 + b * .07);
    y = Math.max(extent * .59, Math.min(height - extent * .59, y));
    return {
      name, pose: poses[pose],
      object: index < preloadCount ? requestObject(name) : objectCache.get(name),
      seed: hoverSeed ^ Math.imul(index + 1, 0x9e3779b1),
      x: x - sink.x, y: y - sink.y, room,
      size: extent,
      life: (narrow ? 2.56 : 3.54) + b * .24,
      launch: .12 + index * cadence,
      spin: 4.05 + c * 1.30,
      tilt: (d - .5) * .36,
      phase: a * turn,
      warm: side > 0,
      tone: dark ? (side < 0 ? "#a8dcff" : "#fface0") : (side < 0 ? "#526fba" : "#b45996"),
      wake: index % wakeMarks.length,
    };
  });
  return { width, height, routes, sink, dark, narrow, reading, point: { x: 0, y: 0 } };
}

function followOrbit({ sink, point }, route, motion, age) {
  const pull = .08 * age + .92 * smooth((age - .23) / .77);
  const angle = motion.spin * age ** motion.curvature;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const distance = (1 - pull) ** 1.13;
  const ripple = Math.sin(age * Math.PI) * 9;
  const orbitX = (route.x * cosine - route.y * sine) * distance;
  // Let the readable silhouette drift in the margin before the stronger inward turn.
  const handoff = route.room ? smooth((age - .24) / .43) : 1;
  const driftX = route.x * (1 + .033 * Math.sin(age * 4 + motion.phase)) * (1 - .16 * age);
  point.x = sink.x + driftX * (1 - handoff) + orbitX * handoff + Math.sin(age * 5.5 + motion.phase) * ripple;
  point.y = sink.y + (route.x * sine + route.y * cosine) * distance * (1 - pull * .45)
    + Math.cos(age * 4.4 + motion.phase) * ripple * .65;
}

function copyOverlap(reading, x, y, radius) {
  const horizontal = Math.min(x - reading.left, reading.right - x);
  const vertical = Math.min(y - reading.top, reading.bottom - y);
  return smooth((horizontal + radius) / (radius + 16)) * smooth((vertical + radius) / (radius + 14));
}

function paintWake(context, scene, route, motion, age, opacity, tension) {
  if (age <= .15) return;
  const { point } = scene;
  const crumbs = route.pose.crumbs;
  if (crumbs) context.fillStyle = scene.dark ? "#fac782" : "#b37b3b";
  context.beginPath();
  for (let index = 5; index >= 0; index--) {
    followOrbit(scene, route, motion, age - index * .021);
    if (index === 5) context.moveTo(point.x, point.y);
    else context.lineTo(point.x, point.y);
    if (crumbs && index % 2 === 1) {
      const radius = 1.7 - index * .18;
      const offset = Math.sin(motion.phase + index * 1.6) * index;
      context.globalAlpha = opacity * (.29 - index * .031);
      context.fillRect(point.x - radius / 2, point.y + offset - radius / 2, radius, radius);
    } else if (!crumbs && (index === 2 || index === 4)) {
      context.globalAlpha = opacity * (.18 + .12 * tension - index * .024);
      context.fillText(wakeMarks[(route.wake + index) % wakeMarks.length], point.x, point.y);
    }
  }
  context.strokeStyle = route.tone;
  context.lineWidth = .58 + tension * .36;
  context.globalAlpha = opacity * (.085 + tension * .16);
  context.stroke();
}

function paintInfall(context, scene, route, motion, x, y, age, opacity, tension, focus) {
  const remaining = (1 - age) * (.69 + focus * .22);
  const { point } = scene;
  followOrbit(scene, route, motion, age + remaining * .5);
  const middleX = point.x;
  const middleY = point.y;
  followOrbit(scene, route, motion, age + remaining);
  const endX = point.x;
  const endY = point.y;
  // Pass through the sampled midpoint so the forward wake follows the orbit.
  const curveX = 2 * middleX - (x + endX) * .5;
  const curveY = 2 * middleY - (y + endY) * .5;
  const strength = opacity * tension;
  context.strokeStyle = route.tone;
  context.fillStyle = route.tone;
  context.globalAlpha = strength * (.20 + focus * .08);
  context.lineWidth = .78 - focus * .33;
  context.beginPath();
  context.moveTo(x, y);
  context.quadraticCurveTo(curveX, curveY, endX, endY);
  context.stroke();

  for (let index = 1; index <= 4; index++) {
    const t = index * .18 + focus * .10;
    const u = 1 - t;
    context.globalAlpha = strength * (.50 - index * .08);
    context.fillText(wakeMarks[(route.wake + index + 2) % wakeMarks.length],
      u * u * x + 2 * u * t * curveX + t * t * endX,
      u * u * y + 2 * u * t * curveY + t * t * endY);
  }
}

export function paintStellarObjects(context, scene, progress, clock, draw = 0) {
  if (progress <= 0) return;
  const { routes, sink, dark, narrow, reading, point } = scene;
  const gravity = smooth(progress);
  context.save();
  context.font = wakeFont;
  context.textAlign = "center";
  context.textBaseline = "middle";

  for (const route of routes) {
    if (!route.object && clock + lookAhead >= route.launch) route.object = requestObject(route.name);
    if (clock < route.launch || !route.object) continue;
    const { image, ready } = route.object;
    if (!ready) continue;
    const elapsed = clock - route.launch;
    const lap = Math.floor(elapsed / cycle);
    const orbit = (elapsed % cycle) / route.life;
    if (orbit >= 1) continue;
    const age = orbit + (1 - orbit) * draw;
    // A late decode joins quietly at its current position, including during a reversal.
    if (route.firstLap === undefined) {
      route.firstLap = lap;
      route.readyAge = age;
    }
    if (lap < route.firstLap) continue;
    const decoded = lap === route.firstLap ? smooth((age - route.readyAge) / .19) : 1;
    const opacity = gravity * decoded * smooth(age / .20) * (1 - smooth((age - .80) / .20));
    if (opacity < .02) continue;
    const motion = motionFor(route, lap);
    const tension = smooth((age - motion.tightenAt) / (.98 - motion.tightenAt));
    const collapse = smooth((age - .68) / .32);
    const emergence = smooth((age - .04) / .29);
    const size = route.size * (.78 + .26 * emergence) * (1 - .80 * collapse);
    const scale = size / Math.max(image.naturalWidth, image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;

    followOrbit(scene, route, motion, age);
    const pose = route.pose;
    const float = smooth(age / .25) * (1 - smooth((age - .62) / .35));
    const phase = motion.phase + age * pose.phaseSpeed * motion.pace;
    const sway = Math.sin(phase) * float;
    const flex = Math.cos(phase + .62) * float;
    const approach = Math.atan2(sink.y - point.y, sink.x - point.x);
    const towardX = Math.cos(approach);
    const towardY = Math.sin(approach);
    const lift = size * pose.sway * sway;
    const x = point.x - towardY * lift;
    const y = point.y + towardX * lift + size * .012 * flex;
    const dx = sink.x - x;
    const dy = sink.y - y;
    const inward = Math.atan2(dy, dx);
    const turnIn = (pose.turn ?? 0) * smooth((age - .09) / .48);
    const roll = route.tilt + pose.bank * sway
      + motion.roll * (turnIn + tension * ((pose.fold ?? 1.04) + route.tilt * .45));
    const give = pose.give * flex * .66;
    const bend = pose.bend * sway;
    const warp = Math.min(1, motion.shape * smooth((age - motion.warpAt) / .24));
    const aperture = smooth((Math.hypot(dx, dy * 1.73) - 17) / 112);
    const overCopy = copyOverlap(reading, x, y, size * (.53 + warp * .12));
    const bodyOpacity = opacity * emergence * aperture * (1 - (narrow ? .83 : .86) * overCopy);
    const crossing = smooth((age - .12) / .28) * (1 - smooth((age - .62) / .33));
    const light = (crossing * .58 + tension * .41) * (pose.light ?? 1);
    const glint = opacity * aperture * (crossing * .30 + tension * .49) * (1 - .70 * overCopy);

    context.fillStyle = route.tone;
    paintWake(context, scene, route, motion, age, opacity * (1 - .47 * overCopy), tension);
    const infallOpacity = opacity * aperture * (1 - .62 * overCopy);
    if (infallOpacity * tension > .012) {
      paintInfall(context, scene, route, motion, x, y, age, infallOpacity, tension, collapse);
    }
    if (bodyOpacity > .008 || glint > .012) {
      context.save();
      context.translate(x, y);
      context.rotate(inward);
      if (glint > .012) {
        context.globalAlpha = glint;
        paintObjectLight(context, size, tension, dark, route.warm);
      }
      if (bodyOpacity > .008) {
        context.globalAlpha = bodyOpacity;
        context.scale((1 + tension * 1.34) * (1 + give), (1 - tension * .59) * (1 - give * .72));
        context.rotate(roll - inward);
        context.transform(1, 0, bend, 1, 0, 0);
        const warpPhase = motion.phase + (4.2 + motion.pace * 2.5) * age + bend;
        const source = lightStellarObject(image, light, inward - roll, dark, route.warm);
        drawWarpedObject(context, source, width, height, warp, warpPhase, inward - roll);
      }
      context.restore();
    }
  }

  context.restore();
}
