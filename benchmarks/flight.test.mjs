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
