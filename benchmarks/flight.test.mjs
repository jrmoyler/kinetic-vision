import test from "node:test";
import assert from "node:assert/strict";
import Flight from "../flight.js";

test("a vertical shot needs an observed ascent, with no invented samples", () => {
  const frame = (y) => {
    const image = new Uint8ClampedArray(512 * 288 * 4);
    for (let dx = -7; dx <= 7; dx++)
      for (let dy = -7; dy <= 7; dy++)
        if (dx * dx + dy * dy <= 49)
          image.set([150, 84, 42, 255], 4 * ((y + dy) * 512 + 300 + dx));
    return Flight.shotCandidates(image);
  };
  const centers = [140, 124, 110, 98, 88, 80, 74, 70, 68, 68, 70, 74];
  const frames = centers.map(frame);
  assert.deepEqual(Flight.shotPaths(Array(12).fill(frames[9])), []);
  const path = Flight.shotPaths([...frames, [], frames[11]]);
  assert.equal(path.length, centers.length);
  for (const [i, x, y] of path)
    assert.ok(Math.hypot(x - 300, y - centers[i]) < 3);
});

test("extensions need image support and a confirmed descent", () => {
  const arc = [
    120, 104, 90, 78, 68, 60, 54, 50, 48, 48, 50, 54, 60, 68, 78, 90, 104, 120,
  ];
  const core = arc.map((y) => [[225, y, 6, 0.9]]);
  const edge = (x, y, dark = 0) =>
    Object.assign([], { edges: [[x, y, 0.95, dark]] });
  const frames = [edge(225, 168), [], edge(225, 136), ...core, edge(225, 136)];
  const path = Flight.shotPaths(frames);
  assert.deepEqual(path[0], [0, 225, 168]);
  assert.ok(!path.some(([i]) => i === 1));
  assert.deepEqual(path.at(-1), [frames.length - 1, 225, 136]);
  const cut = Flight.shotPaths(frames.slice(0, 13));
  assert.ok(cut.every(([i]) => i >= 3));
  const flat = Flight.shotPaths([edge(225, 120), ...core]);
  assert.ok(flat.every(([i]) => i > 0));
});

test("a lateral transfer needs consistent foreground motion in either direction", () => {
  const track = (xs) =>
    Flight.shotPaths(
      xs.map((x) =>
        Object.assign([], {
          discs: x === null ? [] : [[x, 155, 12, 0.88]],
        }),
      ),
    );
  for (const d of [-1, 1]) {
    const xs = [0, 0, 30, 61, 90, 121].map((x) => 240 + d * x);
    assert.deepEqual(
      track(xs).map((row) => row[1]),
      xs,
    );
  }
  assert.deepEqual(track([140, 170, 200, null, 260, 290, 320]), []);
  assert.deepEqual(track([140, 170, 140, 170, 140]), []);
  assert.deepEqual(track([140, 141, 142, 143, 144]), []);
});
