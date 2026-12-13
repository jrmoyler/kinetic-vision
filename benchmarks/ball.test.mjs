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
function frame(...dots) {
  const bytes = new Uint8ClampedArray(640 * 360 * 4);
  for (const [x, y, radius, color] of dots) {
    for (let a = -radius; a <= radius; a++)
      for (let b = -radius; b <= radius; b++)
        if (a * a + b * b <= radius * radius)
          bytes.set(color, 4 * ((y + b) * 640 + x + a));
  }
  return bytes;
}
const orange = [196, 80, 24],
  yellow = [190, 201, 146];
const player = { x: 0.5, y: 0.64, h: 0.22, w: 0.07 };
const blank = () => ({ f: [], k: [], sources: [] });

test("preserve multiple competing objects at the same scale", () => {
  const shapes = app.ballShapes(
    frame([100, 90, 4, orange], [500, 260, 4, yellow]),
  );
  for (const [x, y] of [
    [100, 90],
    [500, 260],
  ])
    assert.ok(shapes.some((s) => Math.hypot(s.x * 640 - x, s.y * 360 - y) < 2));
});

test("a dropped measurement stays absent across a smooth dribble", () => {
  const ball = blank();
  for (let i = 0; i < 5; i++) {
    const image = i === 2 ? frame() : frame([292 + 14 * i, 200, 6, orange]);
    app.chooseBall(ball, [player], i / 10, image, null);
  }
  assert.equal(ball.f.length, 0);
  app.finishBall(ball);
  assert.deepEqual(
    ball.f.map((row) => row[0]),
    [0, 0.1, 0.3, 0.4],
  );
  assert.deepEqual(
    ball.sources.map((row) => row[1]),
    Array(4).fill("color + context"),
  );
  assert.deepEqual(ball.k, []);
  app.finishBall(ball);
  assert.equal(ball.f.length, 4);
  assert.deepEqual(Object.keys(ball), ["f", "k", "sources"]);
});

test("detector rows maintain provenance, independent scans stay isolated", () => {
  const a = blank(),
    b = blank();
  for (const t of [0, 0.2]) {
    app.chooseBall(
      a,
      [
        player,
        { x: 0.51, y: 0.55, h: 0.03, w: 0.016, score: 0.98, ball: true },
      ],
      t,
      frame(),
      null,
    );
    app.chooseBall(b, [player], t, frame(), null);
  }
  app.finishBall(b);
  app.finishBall(a);
  assert.deepEqual(b, blank());
  assert.deepEqual(
    a.sources.map((row) => row[1]),
    ["detector", "detector"],
  );
  assert.equal(a.f[0][3], 0.98);
});

test("separate dark leather from warm wood under the same hue mask",()=>{
  const px=frame();
  for(let y=0;y<360;y++)for(let x=0;x<640;x++){
    px.set(Math.hypot(x-250,y-190)<9?[110,70,44]:[235,207,185],4*(640*y+x));
  }
  const candidates=app.ballShapes(px);
  assert.ok(candidates.some(q=>q.disc>.8 && Math.hypot(q.x*640-250,q.y*360-190)<2));
});
