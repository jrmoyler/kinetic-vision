import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

const app = createContext({
  initArena: () => new Promise(() => {}),
  document: { createElement: () => ({}) },
  $: () => ({}),
  Math,
});
for (const file of ["dist/motion.min.js", "auto.js"]) {
  runInContext(
    readFileSync(new URL("../" + file, import.meta.url), "utf8"),
    app,
  );
}

test("crowded frame requires a distinctive ball before recording a candidate", () => {
  const image = new Uint8ClampedArray(640 * 360 * 4);
  const player = { x: 0.5, y: 0.64, h: 0.22, w: 0.07 };
  function scan() {
    const p = { f: [], k: [], sources: [] };
    app.chooseBall(p, [player], 0, image, null);
    app.finishBall(p);
    return p.f;
  }
  function dot(x, rgb) {
    for (let a = -5; a <= 5; a++)
      for (let b = -5; b <= 5; b++)
        if (a*a + b*b <= 25) image.set(rgb, 4*((200 + b)*640 + x + a));
  }
  for (let x = 250; x <= 390; x += 20) dot(x, [122,81,60]);
  assert.deepEqual(scan(), []);
  dot(330, [196,80,24]);
  const result = scan();
  assert.equal(result.length, 1);
  assert.ok(Math.abs(result[0][1] * 6.4 - 330) < 2);
});
