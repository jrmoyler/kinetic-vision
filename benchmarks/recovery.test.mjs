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

test("a weak image peak requires a matching neighbor inside the gap", () => {
  const run = (drop) => {
    const track = {
      f: [
        [0, 50, 60, 0.9],
        [0.6, 53, 60, 0.9],
      ],
      k: [],
      joints: [],
    };
    const frames = [0, 0.2, 0.4, 0.6].map((t, i) => ({
      t,
      cand:
        i === drop
          ? []
          : [{ x: 0.5 + 0.01 * i, y: 0.6, h: 0.22, votes: 2, score: 0.055 }],
    }));
    return app.recoverPartial([track], frames);
  };
  assert.equal(run(2), 0);
  assert.equal(run(-1), 2);
});

test("a weak jump can be replaced without leaving stale joints or moving a mapped mark", () => {
  for (const mapped of [true, false]) {
    const track = {
      f: [
        [0, 50, 60, 0.9],
        [0.2, 54, 60, 0.3],
      ],
      k: mapped ? [[0.2, 10, 20]] : [],
      joints: [[0.2, []]],
    };
    const frames = [
      { t: 0, cand: [] },
      { t: 0.2, cand: [{ x: 0.51, y: 0.6, h: 0.2, votes: 3, score: 0.21 }] },
    ];
    app.recoverPartial([track], frames);
    assert.equal(track.f[1][1], mapped ? 54 : 51);
    assert.equal(track.joints.length, mapped ? 1 : 0);
  }
});
