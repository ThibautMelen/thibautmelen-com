import { currentPalette, sampleRefraction } from "./ascii-refraction.js";
import { traceArrival } from "./arrival-ink.js?v=2";
import { createCoastalGlint, sampleCoastalGlint } from "./coastal-glint.js";

const figure = document.querySelector(".coastal-scene");
const canvas = figure?.querySelector(".scene-canvas");
const poster = figure?.querySelector(".scene-poster");

const width = 440;
const height = 250;
const turn = Math.PI * 2;
const glyphs = ".:~-=+*x%#@";
const stillAngle = .70;
const wakeDuration = 1.25;

const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const smooth = (value) => {
  const progress = clamp(value);
  return progress * progress * (3 - 2 * progress);
};

const seaLanes = Array.from({ length: 26 }, (_, lane) => {
  const z = -3.7 + lane * .278;
  const extent = 4.75 * Math.sqrt(clamp(1 - (z / 3.9) ** 2));
  const fade = clamp(1 - (z / 4.05) ** 2) * (.64 + .36 * clamp((z + 3.7) / 6.6));
  const left = -extent + .19 * Math.sin(lane * 7.2);
  const right = extent - .47 + .23 * Math.cos(lane * 4.5);
  const segments = Array.from({ length: 5 }, (_, segment) => ({
    start: left + (right - left) * segment / 5,
    end: left + (right - left) * (segment + 1) / 5 + .025,
    phase: lane * 1.47 + segment * .73,
    fade: fade * (segment % 4 === 0 ? .63 : 1),
  }));
  return { z, segments };
});

function ring(count, radius, y, rough = 0) {
  return Array.from({ length: count }, (_, index) => {
    const angle = index * turn / count;
    const size = radius * (1 + rough * Math.sin(angle * 5 + y * 4));
    return [Math.cos(angle) * size, y, Math.sin(angle) * size];
  });
}

function joinRings(faces, low, high, material, texture = 0) {
  low.forEach((point, index) => {
    const next = (index + 1) % low.length;
    const grain = texture * Math.sin(index * 5.3 + low[0][1] * 18);
    faces.push({ points: [point, high[index], high[next], low[next]], material: material + grain });
  });
}

function prism(faces, front, thickness, material) {
  const back = front.map(([x, y, z]) => [x, y, z - thickness]);
  faces.push({ points: front, material }, { points: [...back].reverse(), material });
  front.forEach((point, index) => {
    const next = (index + 1) % front.length;
    faces.push({ points: [point, back[index], back[next], front[next]], material });
  });
}

function addStonework(faces, courses) {
  const wall = (angle, y) => {
    const next = courses.findIndex(([, level]) => level >= y);
    const [lower, floor] = courses[next - 1];
    const [upper, ceiling] = courses[next];
    const radius = lower + (upper - lower) * (y - floor) / (ceiling - floor) + .014;
    return [radius * Math.sin(angle), y, radius * Math.cos(angle)];
  };
  [.53, .75, 1.15, 1.38, 1.73, 1.95].forEach((y, row) => {
    for (let stone = 0; stone < 6; stone += 1) {
      const a = -1.08 + stone * .43 + (row % 2) * .18;
      const b = a + .35;
      const top = y + .14;
      faces.push({
        points: [wall(a, y), wall(b, y), wall(b, top), wall(a, top)],
        material: .45 + .16 * (.5 + .5 * Math.sin(stone * 4.6 + row * 2.8)),
        detail: true,
      });
    }
  });
}

function buildWindmill() {
  const faces = [];
  const shore = (radius, level, phase) => ring(14, radius, level, .13)
    .map(([x, y, z], index) => [
      x * 1.15 + .06 * Math.sin(index * 4.4 + phase),
      y + .075 * Math.sin(index * 2.7 + phase),
      z * .77 + .065 * Math.cos(index * 3.2 + phase),
    ]);
  const submerged = shore(1.34, -.13, .35);
  const wetRock = shore(1.29, .025, .85);
  const ledge = shore(1.15, .17, 1.6);
  const shelf = shore(.93, .34, 2);
  joinRings(faces, submerged, wetRock, .76, .12);
  joinRings(faces, wetRock, ledge, .55, .13);
  joinRings(faces, ledge, shelf, .65, .18);
  shelf.forEach((point, index) => faces.push({
    points: [[0, .34, 0], shelf[(index + 1) % shelf.length], point],
    material: .34 + .09 * Math.sin(index * 3.2),
  }));

  for (const [x, z, size, rise] of [[-1.03, .34, .31, .36], [.85, .47, .36, .40], [.32, .77, .32, .29]]) {
    const rock = (radius, y, shift) => ring(7, radius, y, .16)
      .map(([u, v, w]) => [x + u + shift, v, z + w * .72]);
    const base = rock(size, .07, 0);
    const edge = rock(size * .88, rise * .60, -.025);
    const crown = rock(size * .51, rise, .035);
    joinRings(faces, base, edge, .60, .16);
    joinRings(faces, edge, crown, .63, .14);
    faces.push({ points: [...crown].reverse(), material: .48 });
  }

  const courses = [
    [.68, .30, .70], [.65, .41, .58], [.62, .49, .43],
    [.56, 1.01, .55], [.57, 1.07, .48], [.55, 1.11, .43],
    [.51, 1.58, .52], [.52, 1.64, .47], [.50, 1.68, .43],
    [.46, 2.12, .69], [.59, 2.16, .96], [.58, 2.26, .82],
    [.49, 2.39, .70], [.40, 2.53, .87], [.31, 2.65, .66],
    [.21, 2.79, .86], [.035, 3.05, .81],
  ];
  const rings = courses.map(([radius, y]) => ring(16, radius, y));
  for (let index = 1; index < rings.length; index += 1) {
    const grain = index > 11 ? .12 : .056;
    joinRings(faces, rings[index - 1], rings[index], courses[index - 1][2], grain);
  }
  addStonework(faces, courses);

  // The doorway sits on the front of the taper, so it follows the wall.
  const arch = [
    [-1, 0], [1, 0], [1, .71], [.72, .90],
    [0, 1], [-.72, .90], [-1, .71],
  ];
  const cutout = (x, y, size, rise, depth, material) => ({
    points: arch.map(([u, v]) => [x + u * size, y + v * rise, depth - v * rise * .095]),
    material,
  });
  faces.push(cutout(-.08, .39, .244, .73, .662, .27));
  faces.push(cutout(-.08, .39, .168, .58, .683, .99));
  faces.push(cutout(.07, 1.29, .164, .42, .571, .29));
  faces.push(cutout(.07, 1.32, .111, .34, .587, .96));
  faces.push(cutout(-.23, 1.79, .092, .23, .492, .77));
  for (let step = 0; step < 3; step += 1) {
    const half = .33 - step * .04;
    const depth = 1.04 - step * .13;
    const top = .25 + step * .08;
    prism(faces, [
      [-.08 - half, .13, depth], [-.08 + half, .13, depth],
      [-.08 + half, top, depth], [-.08 - half, top, depth],
    ], .35, .55 + step * .09);
  }
  return faces;
}

function buildSail() {
  const faces = [];
  const plane = (radius, tangent, depth) => [
    radius, tangent, .69 + radius * .026 - tangent * .17 + depth,
  ];

  const edge = (radius) => -.25 - (radius - .43) * .30;
  const strip = (start, end, outside, inside, depth, material) => faces.push({
    points: [
      plane(start, outside(start), depth), plane(end, outside(end), depth),
      plane(end, inside(end), depth), plane(start, inside(start), depth),
    ],
    material,
  });
  prism(faces, [
    plane(.04, -.078, 0), plane(1.75, -.078, 0),
    plane(1.75, .072, 0), plane(.04, .08, 0),
  ], .085, .94);
  strip(.43, 1.75, edge, (radius) => edge(radius) + .088, .027, .86);
  for (let panel = 0; panel < 3; panel += 1) {
    const start = .50 + panel * .40;
    strip(start, start + .235, (radius) => edge(radius) + .075, () => -.052, .016, .27 + panel * .065);
    strip(start + .235, start + .313, edge, () => .028, .045, .90);
  }
  strip(1.68, 1.75, edge, () => .063, .041, .89);
  return faces;
}

function buildSailHubs() {
  const faces = [];
  const hub = (radius, depth) => Array.from({ length: 12 }, (_, index) => {
    const theta = index * turn / 12;
    return [Math.cos(theta) * radius, 2.47 + Math.sin(theta) * radius, depth];
  });
  prism(faces, hub(.179, .88), .26, .96);
  prism(faces, hub(.087, .924), .048, .42);
  return faces.map(face => ({ ...face, density: shade(face) }));
}

const sailHubs = buildSailHubs();

function createRotor() {
  const sail = buildSail();
  const source = [...new Set(sail.flatMap(face => face.points))];
  const indices = new Map(source.map((point, index) => [point, index]));
  const normals = sail.map(face => faceNormal(face.points));
  const blades = Array.from({ length: 4 }, () => {
    const points = source.map(([, , z]) => [0, 0, z]);
    const faces = sail.map(face => ({
      points: face.points.map(point => points[indices.get(point)]),
      density: 0,
    }));
    return { points, faces };
  });

  return {
    faces: [...blades.flatMap(blade => blade.faces), ...sailHubs],
    rotate(angle) {
      for (let blade = 0; blade < blades.length; blade += 1) {
        const phase = angle + blade * turn / 4;
        const cos = Math.cos(phase);
        const sin = Math.sin(phase);
        const { points, faces } = blades[blade];
        for (let index = 0; index < source.length; index += 1) {
          const [radius, tangent] = source[index];
          points[index][0] = radius * cos - tangent * sin;
          points[index][1] = 2.47 + radius * sin + tangent * cos;
        }
        // Rotation changes the light angle while preserving the normal length.
        for (let index = 0; index < faces.length; index += 1) {
          const [x, y, z] = normals[index];
          faces[index].density = surfaceDensity(sail[index].material, x * cos - y * sin, x * sin + y * cos, z);
        }
      }
    },
  };
}

function createCamera(yaw, pitch) {
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  return (x, y, z, point) => {
    const viewDepth = x * sinYaw + z * cosYaw;
    const depth = viewDepth * cosPitch + y * sinPitch;
    const scale = 42 / (1 - depth * .049);
    point[0] = 224 + (x * cosYaw - z * sinYaw) * scale;
    point[1] = 173 - (y * cosPitch - viewDepth * sinPitch) * scale;
    point[2] = depth;
    return point;
  };
}

function faceNormal([a, b, c]) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const length = Math.hypot(nx, ny, nz) || 1;
  return [nx / length, ny / length, nz / length];
}

function surfaceDensity(material, x, y, z) {
  const lit = clamp(-.58 * x + .67 * y + .46 * z, -1, 1);
  return clamp(material * (.77 - lit * .38), .075, .99);
}

function shade({ points, material }) {
  const [x, y, z] = faceNormal(points);
  return surfaceDensity(material, x, y, z);
}

function createMeshBuffer(columns, rows) {
  return {
    columns,
    rows,
    depth: new Float32Array(columns * rows),
    density: new Float32Array(columns * rows),
    projected: new Map(),
    samples: [],
  };
}

const edge = (a, b, x, y) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);

function writeTriangle(a, b, c, density, buffer) {
  const area = edge(a, b, c[0], c[1]);
  if (Math.abs(area) < .002) return;
  const left = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
  const right = Math.min(buffer.columns - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
  if (left > right) return;
  const top = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
  const bottom = Math.min(buffer.rows - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
  const uDx = c[0] - b[0], uDy = c[1] - b[1];
  const vDx = a[0] - c[0], vDy = a[1] - c[1];
  for (let y = top; y <= bottom; y += 1) {
    const uRow = uDx * (y + .5 - b[1]);
    const vRow = vDx * (y + .5 - c[1]);
    const row = y * buffer.columns;
    for (let x = left; x <= right; x += 1) {
      const u = (uRow - uDy * (x + .5 - b[0])) / area;
      const v = (vRow - vDy * (x + .5 - c[0])) / area;
      const w = 1 - u - v;
      if (Math.min(u, v, w) < -.0001) continue;
      const depth = u * a[2] + v * b[2] + w * c[2];
      const offset = row + x;
      if (depth <= buffer.depth[offset]) continue;
      buffer.depth[offset] = depth;
      buffer.density[offset] = density;
    }
  }
}

function sampleMesh(buffer, faces, project, base) {
  if (base) {
    buffer.depth.set(base.depth);
    buffer.density.set(base.density);
  } else {
    buffer.depth.fill(-Infinity);
    buffer.density.fill(0);
  }
  const { projected, samples } = buffer;
  projected.clear();
  let nextSample = 0;
  const samplePoint = (point) => {
    let sample = projected.get(point);
    if (!sample) {
      sample = samples[nextSample] ??= [0, 0, 0];
      nextSample += 1;
      project(point[0], point[1], point[2], sample);
      sample[0] = sample[0] * buffer.columns / width;
      sample[1] = sample[1] * buffer.rows / height;
      projected.set(point, sample);
    }
    return sample;
  };
  for (const face of faces) {
    const { points } = face;
    const density = face.density ?? shade(face);
    const first = samplePoint(points[0]);
    let previous = samplePoint(points[1]);
    // Fan-triangulate the face so each glyph sample has its own occlusion depth.
    for (let index = 2; index < points.length; index += 1) {
      const current = samplePoint(points[index]);
      writeTriangle(first, previous, current, density, buffer);
      previous = current;
    }
  }
}

function waveHeight(x, z, time) {
  return .057 * Math.sin(1.66 * x + 1.3 * z - time * .82)
    + .032 * Math.sin(2.8 * z - .51 * x + time * .62);
}

const shoalCoast = [
  [-3.46, -.52], [-3.10, -1.03], [-2.62, -1.17], [-2.27, -1.62], [-1.53, -1.58],
  [-.76, -1.94], [.24, -1.63], [1.02, -1.81], [1.83, -1.21], [2.78, -1.04],
  [3.38, -.51], [3.13, -.04], [3.45, .32], [2.96, .66], [2.38, .84], [1.91, 1.24],
  [1.12, 1.53], [.64, 1.30], [-.10, 1.48], [-.71, 1.07], [-1.38, 1.22],
  [-2.16, .94], [-2.68, .74], [-3.24, .42], [-3.52, -.05],
];
const gustTerrain = new WeakMap();
const windLanes = Array.from({ length: 18 }, (_, index) => ({
  y: 128 + index * 5.8 + 4.7 * Math.sin(index * 6.19),
  start: (index * .61803398875) % 1,
  speed: .092 + index % 6 * .008,
  length: 15 + index * 17 % 42,
  density: .36 + index % 5 * .053,
}));

function traceShoal(points, closed = false) {
  const path = new Path2D();
  path.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) path.lineTo(x, y);
  if (closed) path.closePath();
  return path;
}

function projectShoal(project) {
  const shelf = (scale, rise, drift) => shoalCoast.map(([x, z], index) => project(
    x * scale - drift, rise + .024 * Math.sin(index * 2.47), z * scale - drift * .35, [0, 0, 0],
  ));
  const coast = shelf(1, .008, 0);
  const bank = shelf(.87, .22, .08);
  const hill = shelf(.68, .43, .24);
  const apron = (upper, lower) => traceShoal([
    ...upper.slice(10, 25), ...lower.slice(10, 25).reverse(),
  ], true);
  const fields = new Path2D();
  for (const side of [-1, 1]) {
    for (let row = 0; row < 8; row += 1) {
      const z = -.92 + row * .188;
      const spread = Math.sin(Math.PI * (row + 1) / 9);
      for (let column = 0; column < 6; column += 1) {
        const distance = .92 + column * spread * .27;
        const x = side * distance;
        const rise = .24 + .19 * (1 - column / 5);
        const [left, top] = project(x, rise, z, [0, 0, 0]);
        const [right, bottom] = project(x + .12, rise + .05 + .024 * Math.sin(column * 3.4 + row), z + .015, [0, 0, 0]);
        fields.moveTo(left, top);
        fields.lineTo(right, bottom);
      }
    }
  }
  return {
    silhouette: traceShoal(coast, true),
    faces: [apron(bank, coast), apron(hill, bank)],
    rims: [traceShoal(coast.slice(11, 24)), traceShoal(bank.slice(11, 24)), traceShoal(hill.slice(11, 24))],
    fields,
  };
}

function drawGust(context, project, gust) {
  const { level, phase, impulse } = gust;
  if (level < .012) return;

  context.save();
  if (typeof Path2D === "function") {
    let land = gustTerrain.get(project);
    if (!land) {
      land = projectShoal(project);
      gustTerrain.set(project, land);
    }
    const ink = context.createLinearGradient(74, 134, 374, 185);
    ink.addColorStop(0, "rgba(0, 0, 0, 0)");
    ink.addColorStop(.18, "rgba(0, 0, 0, .16)");
    ink.addColorStop(.50, "rgba(0, 0, 0, .34)");
    ink.addColorStop(.85, "rgba(0, 0, 0, .25)");
    ink.addColorStop(1, "rgba(0, 0, 0, 0)");
    context.fillStyle = "#000";
    context.globalCompositeOperation = "destination-out";
    context.globalAlpha = level * .94;
    context.fill(land.silhouette);
    context.globalCompositeOperation = "source-over";
    context.globalAlpha = level * .25;
    context.fillStyle = ink;
    context.fill(land.silhouette);
    context.globalAlpha = level;
    for (const face of land.faces) context.fill(face);
    context.strokeStyle = "#000";
    context.globalAlpha = level * .47;
    context.lineWidth = 1.8;
    for (const rim of land.rims) context.stroke(rim);
    context.globalAlpha = level * .37;
    context.lineWidth = 1.5;
    context.stroke(land.fields);
  }

  const point = [0, 0];
  context.strokeStyle = "#000";
  for (const lane of windLanes) {
    const age = (lane.start + phase * lane.speed) % 1;
    const fade = smooth(age / .14) * (1 - smooth((age - .76) / .24));
    const inset = 27 + .009 * (lane.y - 176) ** 2;
    const x = inset + (width - 2 * inset - 32) * age;
    const length = lane.length * (.70 + .40 * level + .36 * impulse);
    const density = lane.density * fade * level * (1 + .29 * impulse);
    const stream = (u) => {
      point[0] = x + length * u;
      point[1] = lane.y + .022 * (x - width / 2) + 2.9 * Math.sin(x * .027 + u * 1.23 + lane.start * turn);
      return point;
    };
    drawWaterStroke(context, 0, .54, 2, stream, density * .49, 1.30);
    drawWaterStroke(context, .53, .91, 2, stream, density, 2.15);
    drawWaterStroke(context, .90, 1, 1, stream, density * .61, 1.45);
  }
  context.restore();
}

function drawSea(context, project, time, breeze, wake, gust) {
  // Water paths consume one projected point at a time.
  const point = [0, 0, 0];
  const seaOpacity = 1 - .34 * (gust?.level || 0);
  const [shadowX, shadowY] = project(.27, 0, .12, point);
  context.save();
  context.translate(shadowX, shadowY);
  context.rotate(-.24);
  context.scale(1, .34);
  const shadow = context.createRadialGradient(-7, 0, 2, 4, 0, 66);
  shadow.addColorStop(0, "rgba(0, 0, 0, .58)");
  shadow.addColorStop(.56, "rgba(0, 0, 0, .23)");
  shadow.addColorStop(1, "rgba(0, 0, 0, 0)");
  context.fillStyle = shadow;
  context.fillRect(-65, -66, 135, 132);
  context.restore();

  context.lineCap = "round";
  context.strokeStyle = "#000";
  for (const { z, segments } of seaLanes) {
    const lift = breeze ? breeze.level * clamp(1 - Math.abs(z - breeze.z) / 1.8) : 0;

    for (const { start, end, phase, fade } of segments) {
      const bend = lift && lift * clamp(1 - Math.abs((start + end) * .5 - breeze.x) / 2.4);
      const strength = .55 + .45 * Math.cos(phase - time * .56);
      const crest = (x) => {
        const currentZ = z + (.26 + .18 * bend) * Math.sin(x * 1.16 + z * .78 + time * .57)
          + .074 * Math.sin(x * 2.38 - time * .43);
        const y = waveHeight(x, currentZ, time) * (1 + .46 * bend);
        return project(x, y, currentZ, point);
      };
      const density = (.12 + .41 * strength + .13 * bend) * fade * seaOpacity;
      drawWaterStroke(context, start, end, 7, crest, density, 1.55 + 2.4 * strength);
    }
  }

  for (let ripple = 0; ripple < 4; ripple += 1) {
    const radius = 1.25 + ripple * .27;
    const phase = time * .54 + ripple * .82;
    const shore = (angle) => {
      const distance = radius + .077 * Math.sin(angle * 4.1 - phase);
      const x = distance * Math.cos(angle) * 1.15;
      const z = distance * Math.sin(angle) * .73;
      return project(x, waveHeight(x, z, time) * .75 + .015, z, point);
    };
    drawWaterStroke(context, .21 + ripple * .07, 1.48 + ripple * .08, 12, shore, (.39 - ripple * .062) * seaOpacity, 1.7);
    drawWaterStroke(context, 1.61, 2.98 - ripple * .08, 12, shore, (.44 - ripple * .059) * seaOpacity, 2);
  }

  if (gust) drawGust(context, project, gust);

  if (wake) {
    const age = time - wake.start;
    const envelope = smooth(age / .13) * (1 - smooth(age / wakeDuration));
    const x = wake.x + wake.direction * age * .65;
    for (let ring = 0; ring < 3; ring += 1) {
      const radius = .41 + age * 1.8 + ring * .28;
      const wakeLine = (angle) => {
        const u = x + radius * Math.cos(angle);
        const z = wake.z + radius * Math.sin(angle) * .64;
        return project(u, waveHeight(u, z, time) + .05 * envelope, z, point);
      };
      drawWaterStroke(context, .18, 2.95, 18, wakeLine, envelope * (.34 - ring * .07), 2.0 - ring * .22);
    }
  }
  context.globalAlpha = 1;
}

function drawWaterStroke(context, start, end, steps, project, density, thickness) {
  context.globalAlpha = density;
  context.lineWidth = thickness;
  context.beginPath();
  for (let step = 0; step <= steps; step += 1) {
    const [x, y] = project(start + (end - start) * step / steps);
    if (step === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.stroke();
}

function sampleWater(data, reflection, offset, opacity) {
  const wave = data[offset * 4 + 3] / 255;
  return wave + reflection.density[offset] * opacity * (1 - wave);
}

function cacheGlyphs(context, fontSize, scaleX, scaleY, palette) {
  const image = context.canvas;
  const cellWidth = Math.ceil(fontSize * scaleX * 1.5);
  const cellHeight = Math.ceil(fontSize * scaleY * 1.5);
  image.width = cellWidth * glyphs.length;
  image.height = cellHeight * palette.length;
  const glyphWidth = cellWidth / scaleX;
  const glyphHeight = cellHeight / scaleY;
  context.scale(scaleX, scaleY);
  context.font = `500 ${fontSize}px ui-monospace, Menlo, monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  const atlas = { image, cellWidth, cellHeight, glyphWidth, glyphHeight, palette, tinted: false };
  paintGlyphRows(context, atlas, 0, 2);
  return atlas;
}

function paintGlyphRows(context, { palette, glyphWidth, glyphHeight }, first, end) {
  for (let row = first; row < end; row += 1) {
    context.fillStyle = palette[row];
    for (let column = 0; column < glyphs.length; column += 1) {
      context.fillText(glyphs[column], (column + .5) * glyphWidth, (row + .5) * glyphHeight);
    }
  }
}

function drawGlyphs(context, atlas, samples, solid, reflection, time, waterline, lens, wave) {
  const columns = solid.columns / 2;
  const rows = solid.rows / 2;
  const stepX = width / columns;
  const stepY = height / rows;
  const stride = solid.columns;
  const data = samples.data;
  const density = (offset, opacity) => solid.density[offset] || sampleWater(data, reflection, offset, opacity);
  const { image, cellWidth, cellHeight, glyphWidth, glyphHeight } = atlas;
  const refraction = {};
  const radiusX = lens?.touch ? 96 : 84;
  const radiusY = lens?.touch ? 82 : 72;
  context.clearRect(0, 0, width, height);

  for (let row = 0; row < rows; row += 1) {
    const y = (row + .5) * stepY;
    const below = y - waterline;
    const edgeFade = clamp((height - y) / 17);
    const ripple = .48 + .43 * Math.cos(below * .52 - time * 1.53);
    const reflectionOpacity = clamp(below / 9) * clamp(1 - below / 71) * (.20 + .46 * ripple);
    const lensY = lens ? (y - lens.y) / radiusY : 1;
    const lensYSquared = lensY * lensY;
    for (let column = 0; column < columns; column += 1) {
      const offset = row * 2 * stride + column * 2;
      const tone = (density(offset, reflectionOpacity) + density(offset + 1, reflectionOpacity)
        + density(offset + stride, reflectionOpacity) + density(offset + stride + 1, reflectionOpacity)) / 4;
      if (tone < .076) continue;

      const hasSolid = solid.density[offset] + solid.density[offset + 1]
        + solid.density[offset + stride] + solid.density[offset + stride + 1] > .16;
      const x = (column + .5) * stepX;
      const glyphDensity = tone * (hasSolid ? 13.1 : 12.1);
      const index = Math.min(glyphs.length - 1, Math.floor(glyphDensity));
      const opacity = clamp(.16 + tone * 1.49, 0, .99) * edgeFade;
      let glyphX = x - glyphWidth / 2;
      let glyphY = y - glyphHeight / 2;
      let chroma = 0;
      let colorRow;
      if (wave) {
        sampleCoastalGlint(wave, x, y, hasSolid, refraction);
        chroma = refraction.chroma;
        colorRow = refraction.row;
      }
      if (lensYSquared < 1) {
        const lensX = (x - lens.x) / radiusX;
        const distance = lensX * lensX + lensYSquared;
        if (distance < 1) {
          sampleRefraction(lens, lensX, lensY, distance, refraction);
          if (refraction.chroma > chroma) {
            chroma = refraction.chroma;
            colorRow = refraction.row;
          }
          glyphX += refraction.dx;
          glyphY += refraction.dy;
        }
      }
      if (chroma < .98) {
        context.globalAlpha = opacity * (1 - chroma);
        context.drawImage(image, index * cellWidth, hasSolid ? 0 : cellHeight, cellWidth, cellHeight,
          glyphX, glyphY, glyphWidth, glyphHeight);
      }
      if (chroma > .015) {
        const shimmer = lens?.touch || hasSolid ? 1 : 1 + chroma * .34;
        context.globalAlpha = Math.min(.99, opacity * chroma * shimmer);
        context.drawImage(image, index * cellWidth, colorRow * cellHeight, cellWidth, cellHeight,
          glyphX, glyphY, glyphWidth, glyphHeight);
      }
    }
  }
  context.globalAlpha = 1;
}

function mount(holding = false) {
  if (!canvas || !poster) return;
  if (!("IntersectionObserver" in window) || !("ResizeObserver" in window)) return;
  const context = canvas.getContext("2d");
  const raster = document.createElement("canvas");
  const sampler = raster.getContext("2d", { willReadFrequently: true });
  const glyphContext = document.createElement("canvas").getContext("2d");
  if (!context || !sampler || !glyphContext) return;

  const windmill = buildWindmill().map((face) => ({ ...face, density: shade(face) }));
  const rotor = createRotor();
  const reflectedWindmill = [...windmill.filter(({ detail }) => !detail), ...rotor.faces];
  const view = createCamera(.41, .45);
  const waterline = view(0, 0, 0, [0, 0, 0])[1];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const forcedColors = matchMedia("(forced-colors: active)");
  const root = document.documentElement;
  const intro = document.querySelector(".introduction");
  const rail = figure.closest(".rail");
  const glint = createCoastalGlint(figure, intro, width, height);
  const events = new AbortController();
  const listener = { signal: events.signal };
  const breeze = { x: 0, z: 0, aimX: 0, aimZ: 0, level: 0, target: 0 };
  const gust = { level: 0, target: 0, phase: 0, impulse: 0 };
  const lens = { x: 0, y: 0, aimX: 0, aimY: 0, level: 0, target: 0, touch: false, phase: 0, release: null };
  let columns = 112;
  let rows = 57;
  let solid;
  let fixedSolid;
  let reflection;
  let palette = currentPalette();
  let atlas;
  let samples;
  let sampledTime;
  let visible = false;
  let introVisible = false;
  let reduced = motion.matches;
  let dirty = true;
  let angle = stillAngle;
  let elapsed = 0;
  let glintEpoch = 0;
  let previous = null;
  let scrollingUntil = 0;
  let renderCost = 0;
  let frame = 0;
  let wake;
  let touch;
  let gustLevel = 0;
  let gustPulse = 0;

  function clearAmbientGlint() {
    if (glint.active) glint.clear();
    glintEpoch = elapsed;
  }

  function ambientGlint() {
    if (holding || reduced || forcedColors.matches || lensActive() || gust.target || gust.level > .035
      || root.matches("[data-stellar-wave], [data-theme-shift], [data-theme-transition]")) {
      clearAmbientGlint();
      return null;
    }
    return glint.draw(elapsed - glintEpoch, palette);
  }

  function render() {
    const time = reduced ? 0 : elapsed;
    const wave = ambientGlint();
    // Theme and refraction can repaint a still frame without resampling its geometry.
    if (!samples || sampledTime !== time) {
      rotor.rotate(reduced ? stillAngle : angle);
      const reflect = (x, y, z, point) => view(
        x + .073 * Math.sin(y * 7.7 - time * 1.54) + .044 * Math.sin(y * 15 + time * .71),
        -.41 * Math.max(0, y) + .34 * waveHeight(x, z, time),
        z + .11, point,
      );
      sampler.clearRect(0, 0, width, height);
      const activeBreeze = !reduced && breeze.level > .008 ? breeze : null;
      const activeGust = !reduced && (gust.level > .005 || gust.impulse > .005) ? gust : null;
      drawSea(sampler, view, time, activeBreeze, reduced ? null : wake, activeGust);
      sampleMesh(solid, rotor.faces, view, fixedSolid);
      sampleMesh(reflection, reflectedWindmill, reflect);
      samples = sampler.getImageData(0, 0, raster.width, raster.height);
      sampledTime = time;
    }
    if (atlas.palette !== palette) {
      atlas = cacheGlyphs(glyphContext, height / rows * 1.38, canvas.width / width, canvas.height / height, palette);
    }
    const light = !reduced && lens.level > .01 ? lens : null;
    if ((light || wave) && !atlas.tinted) {
      paintGlyphRows(glyphContext, atlas, 2, palette.length);
      atlas.tinted = true;
    }
    drawGlyphs(context, atlas, samples, solid, reflection, time, waterline, light, wave);
  }

  function resize() {
    if (!visible) return;
    const size = figure.getBoundingClientRect().width || width;
    const ratio = Math.min(devicePixelRatio || 1, 1.75);
    const nextColumns = Math.round(clamp(size / 3.95, 66, 112));
    const nextWidth = Math.round(size * ratio);
    const nextHeight = Math.round(size * height / width * ratio);
    if (atlas && canvas.width === nextWidth && canvas.height === nextHeight && columns === nextColumns) return;
    columns = nextColumns;
    rows = Math.round(columns * height / width * .90);
    raster.width = columns * 2;
    raster.height = rows * 2;
    samples = null;
    solid = createMeshBuffer(raster.width, raster.height);
    fixedSolid = createMeshBuffer(raster.width, raster.height);
    sampleMesh(fixedSolid, windmill, view);
    reflection = createMeshBuffer(raster.width, raster.height);
    sampler.setTransform(raster.width / width, 0, 0, raster.height / height, 0, 0);
    canvas.width = nextWidth;
    canvas.height = nextHeight;
    const scaleX = canvas.width / width;
    const scaleY = canvas.height / height;
    atlas = cacheGlyphs(glyphContext, height / rows * 1.38, scaleX, scaleY, palette);
    context.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    context.imageSmoothingEnabled = false;
    dirty = true;
    schedule();
  }

  function inView() {
    return visible || (introVisible && glint.active);
  }

  function safeRender() {
    try {
      render();
      dirty = false;
      if (canvas.hidden) {
        canvas.hidden = false;
        poster.hidden = true;
      }
    } catch {
      dispose();
    }
  }

  function lensActive() {
    return lens.target > 0 || lens.level > .01 || lens.release !== null;
  }

  function advanceLens(now, delta) {
    if (lens.release) {
      const { start, duration, level, x, drift } = lens.release;
      const progress = clamp((now - start) / duration);
      lens.level = level * (1 - smooth(progress));
      lens.x = x + drift * smooth(progress);
      if (progress === 1) lens.release = null;
    } else {
      const ease = 1 - Math.exp(-delta * 18);
      lens.level += (lens.target - lens.level) * ease;
      lens.x += (lens.aimX - lens.x) * ease;
      lens.y += (lens.aimY - lens.y) * ease;
    }
    lens.phase = now * (lens.touch ? .00105 : .00036) % 1;
  }

  function publishGust() {
    const level = Math.round(gust.level * 100) / 100;
    const pulse = Math.round(gust.impulse * 100) / 100;
    if (!rail || (level === gustLevel && pulse === gustPulse)) return;
    gustLevel = level;
    gustPulse = pulse;
    if (level || pulse) {
      rail.toggleAttribute("data-coastal-gust", true);
      rail.style.setProperty("--coastal-gust", level);
      rail.style.setProperty("--coastal-gust-pulse", pulse);
    } else {
      rail.removeAttribute("data-coastal-gust");
      rail.style.removeProperty("--coastal-gust");
      rail.style.removeProperty("--coastal-gust-pulse");
    }
  }

  function clearGust() {
    if (gust.level || gust.impulse) {
      samples = null;
      dirty = true;
    }
    gust.level = gust.target = gust.impulse = gust.phase = 0;
    publishGust();
  }

  function resetGust() {
    clearGust();
    schedule();
  }

  function advanceGust(delta) {
    if (!(gust.target || gust.level || gust.impulse)) return;
    if (root.hasAttribute("data-stellar-wave")) {
      clearGust();
      return;
    }
    const response = gust.target ? 12 : 4.4;
    gust.level += (gust.target - gust.level) * -Math.expm1(-delta * response);
    gust.impulse *= Math.exp(-delta * 3.25);
    if (gust.impulse < .004) gust.impulse = 0;
    if (!gust.target && gust.level < .004 && !gust.impulse) {
      clearGust();
      return;
    }
    gust.phase += delta * (1 + 1.9 * gust.level);
    publishGust();
  }

  function advanceScene(delta) {
    elapsed += delta;
    const response = 1 - Math.exp(-delta * 9);
    breeze.level += (breeze.target - breeze.level) * response;
    breeze.x += (breeze.aimX - breeze.x) * response;
    breeze.z += (breeze.aimZ - breeze.z) * response;
    if (wake && elapsed - wake.start >= wakeDuration) wake = null;
    advanceGust(delta);
    const speed = 1 + breeze.level * .39 + gust.level * 2.58 + gust.impulse * .54;
    angle = (angle + delta * turn / 16 * speed) % turn;
  }

  function tick(now) {
    frame = 0;
    if (!inView() || document.hidden || !atlas) return;
    const coloring = lensActive();
    if (holding || reduced) {
      if (dirty) safeRender();
      return;
    }
    const firstFrame = previous === null;
    const gap = firstFrame ? 0 : now - previous;
    if (firstFrame) previous = now;
    const interacting = breeze.target || breeze.level > .01 || gust.target || gust.level > .01 || wake || coloring;
    let interval = columns < 87 || !interacting ? 31 : 16;
    if (!interacting) {
      // Give scrolling and the browser's paint work room on slower devices.
      if (now < scrollingUntil) interval = 62;
      else if (renderCost > 6) interval = 47;
    }
    if (dirty || (firstFrame && coloring) || gap >= interval) {
      previous = now;
      const delta = Math.min(gap / 1000, .08);
      if (coloring) advanceLens(now, delta);
      if (visible) {
        const started = performance.now();
        advanceScene(delta);
        safeRender();
        renderCost += (performance.now() - started - renderCost) * .2;
      } else {
        elapsed += delta;
        ambientGlint();
      }
    }
    schedule();
  }

  function schedule() {
    if (frame || !atlas || !inView() || document.hidden || events.signal.aborted) return;
    if (dirty || (!holding && !reduced)) frame = requestAnimationFrame(tick);
  }

  function clearInteraction() {
    if (breeze.level || wake) {
      samples = null;
      dirty = true;
    }
    breeze.target = 0;
    breeze.level = 0;
    wake = null;
    touch = null;
    clearLens();
    clearGust();
  }

  function settleForTransition() {
    clearInteraction();
    clearAmbientGlint();
    schedule();
  }

  function update() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    previous = null;
    if (events.signal.aborted) return;
    if (!inView() || document.hidden || reduced) clearAmbientGlint();
    if (!visible || document.hidden || reduced) clearInteraction();
    schedule();
  }

  function updateMotion(event) {
    reduced = event.matches;
    dirty = true;
    update();
  }

  function updateTheme() {
    const next = currentPalette();
    if (palette === next) return;
    palette = next;
    dirty = true;
    // Paint before the browser captures the new theme for the view transition.
    if (atlas && visible && !document.hidden && !canvas.hidden) safeRender();
    else schedule();
  }

  const visibility = new IntersectionObserver((entries) => {
    const wasVisible = visible;
    for (const entry of entries) {
      if (entry.target === figure) visible = entry.isIntersecting;
      else introVisible = entry.isIntersecting;
    }
    if (visible && !wasVisible) resize();
    update();
  });
  const sizeObserver = new ResizeObserver(() => {
    glint.remeasure();
    resize();
  });

  function dispose() {
    if (frame) cancelAnimationFrame(frame);
    glint.clear();
    clearGust();
    events.abort();
    motion.removeEventListener("change", updateMotion);
    forcedColors.removeEventListener("change", resetGust);
    visibility.disconnect();
    sizeObserver.disconnect();
    canvas.hidden = true;
    poster.hidden = false;
  }

  function clearLens() {
    if (lens.level > .01) dirty = true;
    lens.level = 0;
    lens.target = 0;
    lens.release = null;
  }

  function releaseMouseLens() {
    gust.target = 0;
    if (lens.touch) return;
    breeze.target = 0;
    if (!lens.release) releaseLens(270);
  }

  function releaseLens(duration, drift = 0) {
    lens.target = 0;
    if (lens.level <= .01) return;
    lens.release = { start: performance.now(), duration, level: lens.level, x: lens.x, drift };
    schedule();
  }

  function aimAt(event, strength) {
    const finger = event.pointerType === "touch";
    if (holding || reduced || !visible || document.hidden || root.hasAttribute("data-stellar-wave")) return;
    const bounds = canvas.getBoundingClientRect();
    const x = clamp((event.clientX - bounds.left) / bounds.width);
    const y = clamp((event.clientY - bounds.top) / bounds.height);
    lens.aimX = x * width;
    lens.aimY = y * height;
    lens.touch = finger;
    lens.target = finger ? .96 : .88;
    lens.release = null;
    if (finger || lens.level <= .01) {
      lens.x = lens.aimX;
      lens.y = lens.aimY;
      if (finger) lens.level = lens.target;
    }
    if (!finger && !forcedColors.matches) {
      if (!gust.target) gust.impulse = Math.max(gust.impulse, 1 - gust.level * .36);
      gust.target = 1;
    }
    if (strength) {
      breeze.aimX = (x - .5) * 5.8;
      breeze.aimZ = .13 + 1.4 * y;
      if (breeze.level < .008) {
        breeze.x = breeze.aimX;
        breeze.z = breeze.aimZ;
      }
      breeze.target = strength;
    }
    schedule();
  }

  function pointerMove(event) {
    if (!event.isPrimary) return;
    if (event.pointerType !== "touch") {
      aimAt(event, .68);
      return;
    }
    if (touch?.id !== event.pointerId) return;
    const dx = event.clientX - touch.x;
    const dy = event.clientY - touch.y;
    if (Math.abs(dx) > Math.max(12, Math.abs(dy) * 1.25)) touch.swipe = true;
    aimAt(event, touch.swipe ? clamp(Math.abs(dx) / 70, .32) : 0);
  }

  canvas.addEventListener("pointerenter", pointerMove, listener);
  canvas.addEventListener("pointermove", pointerMove, listener);
  canvas.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "touch") releaseMouseLens();
  }, listener);
  canvas.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.pointerType !== "touch") return;
    gust.target = 0;
    touch = { id: event.pointerId, x: event.clientX, y: event.clientY, swipe: false };
    aimAt(event, 0);
  }, listener);
  canvas.addEventListener("pointerup", (event) => {
    if (touch?.id !== event.pointerId) return;
    pointerMove(event);
    const dx = event.clientX - touch.x;
    if (touch.swipe && !reduced && visible && !document.hidden) {
      wake = { x: breeze.aimX * .76, z: breeze.aimZ, direction: Math.sign(dx), start: elapsed };
    }
    releaseLens(touch.swipe ? 480 : 320, touch.swipe ? 29 * Math.sign(dx) : 0);
    touch = null;
    breeze.target = 0;
  }, listener);
  for (const type of ["pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(type, (event) => {
      if (type === "pointercancel" && event.isPrimary && event.pointerType !== "touch") {
        releaseMouseLens();
        return;
      }
      if (touch?.id !== event.pointerId) return;
      touch = null;
      breeze.target = 0;
      releaseLens(145);
    }, listener);
  }
  document.addEventListener("visibilitychange", update, listener);
  document.addEventListener("portfolio-stellar-will-start", settleForTransition, listener);
  document.addEventListener("portfolio-theme-will-change", settleForTransition, listener);
  document.addEventListener("portfolio-theme-change", updateTheme, listener);
  window.addEventListener("scroll", () => {
    if (visible) scrollingUntil = performance.now() + 120;
    releaseMouseLens();
  }, { ...listener, passive: true });
  window.addEventListener("blur", () => {
    clearInteraction();
    schedule();
  }, listener);
  motion.addEventListener("change", updateMotion);
  forcedColors.addEventListener("change", resetGust);
  canvas.addEventListener("contextlost", dispose, listener);
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) dispose();
    else clearInteraction();
  }, listener);

  visibility.observe(figure);
  visibility.observe(intro);
  sizeObserver.observe(figure);
  sizeObserver.observe(intro);
  update();
  return () => {
    holding = false;
    schedule();
  };
}

function mountWithArrival() {
  const entrance = document.querySelector(".arrival-spectrum");
  const sweep = entrance?.querySelector(".arrival-curtain")?.getAnimations?.()
    .find(({ animationName }) => animationName === "arrival-sweep");
  if (!sweep || sweep.playState === "finished" || document.hidden
    || window.scrollY > 0 || document.activeElement?.closest(".rail")) {
    delete document.documentElement.dataset.arrival;
    entrance?.remove();
    mount();
    return;
  }

  const release = mount(true);
  const settleInk = traceArrival(entrance, sweep);
  const events = new AbortController();
  const listener = { signal: events.signal, passive: true, capture: true };
  const { innerWidth: width, innerHeight: height } = window;
  const finish = () => {
    if (events.signal.aborted) return;
    events.abort();
    delete document.documentElement.dataset.arrival;
    entrance.remove();
    settleInk();
    release?.();
  };
  sweep.finished.then(finish, finish);
  for (const type of ["focusin", "keydown", "pointerdown", "pagehide"]) {
    window.addEventListener(type, finish, listener);
  }
  window.addEventListener("scroll", () => {
    if (window.scrollY || window.scrollX) finish();
  }, listener);
  window.addEventListener("resize", () => {
    if (window.innerWidth !== width || window.innerHeight !== height) finish();
  }, listener);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) finish();
  }, listener);
}

mountWithArrival();
