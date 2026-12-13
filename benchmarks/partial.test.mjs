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

const peak = { x: .502, y: .55, h: .28, w: .08, score: .11 };
const cluster = [peak, { ...peak, score: .05 }, { ...peak, score: .06 }];
const track = (...times) => ({ f: times.map(t => [t, 50, 55, .9]), k: [], joints: [] });
const frames = (boxes = cluster) => [0, .2, .4].map(t => ({
  t, cand: t === .2 ? app.partialPool(boxes, 0, 1, null) : []
}));

test("retain a measured peak once across two overlapping paths", () => {
  const p = track(0, .4), q = track(0, .4);
  assert.equal(app.recoverPartial([p, q], frames()), 1);
  assert.deepEqual(Array.from(p.f[1]), [.2, peak.x * 100, peak.y * 100, .11, "partial"]);
  assert.deepEqual(q, track(0, .4));
  assert.deepEqual(p.k, []);
  assert.deepEqual(p.joints, []);
});

test("no interpolation, independent track creation, ball leakage or duplicate tag", () => {
  for (const boxes of [[], cluster.slice(1), cluster.map(b => ({...b, ball:true})),
      cluster.map(b => ({...b, x:.8}))]) {
    assert.equal(app.recoverPartial([track(0, .4)], frames(boxes)), 0);
  }
  assert.equal(app.recoverPartial([track(), track(0)], frames()), 0);
  assert.equal(app.recoverPartial([track(0, .4), track(.2)], frames()), 0);
  assert.equal(app.partialPool(cluster, .6, 1, null).length, 0);
});

test("unbounded gaps require a recent pair and close neighbor", () => {
  const images = [-.2, 0, .2, .6].map(t => ({t, cand: [peak]}));
  assert.equal(app.recoverPartial([track(-.2, 0)], images), 0);
  const neighbor = track(.2, .6);
  neighbor.f.forEach(row => row[1] = 54);
  const p = track(-.2, 0);
  assert.equal(app.recoverPartial([p, neighbor], images), 1);
  assert.equal(p.f.at(-1)[0], .2);
});

test("lower proposal floor preserves primary thresholds and ball gate", async () => {
  app.ort = { Tensor: class {} };
  runInContext(readFileSync(new URL("../detector.js", import.meta.url), "utf8"), app);
  const data = new Float32Array(56 * 8400);
  [.035, .08, .18, .25, .02].forEach((score, i) => {
    [320, 320, 40, 90, score].forEach((v,j) => { data[j * 8400 + i] = v; });
  });
  data[36 * 8400 + 4] = .09;
  const model = { inputNames:["x"], outputNames:["out"], run:() => ({out:{data}}) };
  const objects = await app.infer([], model, false);
  assert.deepEqual(Array.from(objects, b => !!b.secondary), [true, true, false, false]);
  assert.equal(objects.at(-1).ball, true);
  const poses = await app.infer([], model, true);
  assert.deepEqual(Array.from(poses, b => !!b.secondary), [true, false, false]);
  assert.equal(poses[0].pose, undefined);
  assert.equal(poses[1].pose.length, 17);
});
