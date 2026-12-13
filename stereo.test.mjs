import assert from "node:assert/strict";
import { reconstruct, triangulate } from "./stereo.mjs";
import { worldPoint, pointBone } from "./lift.mjs";
import { Bone, Vector3, Quaternion } from "three";

const H = [94, 0, 0, 0, 50, 0, 0, 0],
  a = [10, 0, 20],
  b = [80, 5, 22];
const xyz = [
  [45, 24, 6],
  [45, 24, 6],
  [45, 24, 6],
  [45, 24, 6],
  [45, 24, 6],
  [44.4, 24, 5],
  [45.6, 24, 5],
  [44, 24.3, 4],
  [46, 24.3, 4],
  [44, 25, 4],
  [46, 25, 4],
  [44.6, 24, 3],
  [45.4, 24, 3],
  [44.5, 24.1, 1.5],
  [45.5, 24.1, 1.5],
  [44.5, 24, 0.2],
  [45.5, 24, 0.2],
];
function project(c, [x, y, z]) {
  const s = c[2] / (c[2] - z);
  return [
    ((c[0] + (x - c[0]) * s) * 960) / 94,
    ((c[1] + (y - c[1]) * s) * 540) / 50,
    0.95,
  ];
}
const view = (c, t) => ({
  camera: [{ t, H }],
  joints: [[t, xyz.map((q) => project(c, q))]],
});
const first = view(a, 1),
  second = view(b, 1.3);
const pair = () => reconstruct(first, second, first, second, a, b, 0.3);
const points = pair()[0][1];
assert.equal(points.length, 17);
points.forEach((p, i) =>
  assert.ok(Math.hypot(...xyz[i].map((x, k) => x - p[k])) < 1e-8),
);
assert.equal(reconstruct(first, second, first, second, a, b, 0).length, 0);
assert.equal(
  triangulate(a, a, H, H, project(a, xyz[0]), project(a, xyz[0])),
  null,
);
second.joints[0][1][9][2] = 0.1;
assert.equal(pair()[0][1][9], null);
second.camera[0].H = null;
assert.equal(pair().length, 0);
const bone = new Bone(),
  parent = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.8);
const rest = new Vector3(0, -1, 0);
const start = worldPoint(points[5]),
  end = worldPoint(points[7]);
pointBone(bone, rest, parent, start, end);
assert.ok(
  rest
    .applyQuaternion(bone.quaternion)
    .applyQuaternion(parent)
    .distanceTo(end.sub(start).normalize()) < 1e-8,
);

import { combineViews } from "./stereo.mjs";
const c = [44, 46, 20];
const track = (center, times) => ({
  center,
  joints: times.map((t) => [t, xyz.map((q) => project(center, q))]),
  camera: times.map((t) => ({ t, H })),
});
const multi = combineViews([
  track(a, [0, 5]),
  track(b, [0, 2, 5]),
  track(c, [0, 2, 5]),
]);
assert.deepEqual(
  multi.map((q) => q[0]),
  [0, 2, 5],
);
assert.equal(multi[1][1][5][4], 1);
assert.equal(multi[0][1][5][4], 3);
assert.equal(
  combineViews([track(a, [0]), track(b, [2]), track(c, [5])]).length,
  0,
);

// Two upright cameras at 4 ft face perpendicular directions. With a horizon
// at mid-frame, a point on or above that line still has a forward viewing ray.
const lowA = [0, 0, 4], lowB = [10, -10, 4];
const lowH = [0, 0, -8, -8, 0, 4, 0, -2];
const lowG = [8, -20, 6, 0, 20, -18, 0, -2];
for (const z of [2, 4, 6]) {
  const sample = [480, 540 * (0.5 + (4 - z) / 10), 0.9];
  const point = triangulate(lowA, lowB, lowH, lowG, sample, sample);
  assert.ok(point && Math.hypot(point[0] - 10, point[1], point[2] - z) < 1e-8);
}
