import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const ctx = createContext({
  initArena: () => new Promise(() => {}),
  $: () => ({}),
  data: { auto: true },
  document: { createElement: () => ({}) },
});
runInContext(read("../auto.js"), ctx);
const html = read("../index.html");
runInContext(
  html.slice(
    html.indexOf("function at(k, t)"),
    html.indexOf("function jump(t)"),
  ),
  ctx,
);

test("correction discards stale projections only inside the marked segment", () => {
  const ball = {
    f: [
      [0, 0, 0],
      [0.2, 10, 9],
      [0.4, 10, 15],
      [0.6, 40, 30],
    ],
    k: [
      [0.2, 80, 40],
      [0.6, 90, 44],
    ],
    sources: [
      [0.2, "flight"],
      [0.6, "detector"],
    ],
  };
  ctx.correctBall(ball, 0.4, 0.4, 0.5);
  ctx.correctBall(ball, 0, 0.2, 0.1);
  assert.deepEqual(ball.k, [[0.6, 90, 44]]);
  assert.deepEqual(Array.from(ctx.at(ball.f, 0.2)), [30, 30, 0]);
  assert.deepEqual(
    ball.sources.map((r) => r[1]),
    ["manual", "manual", "detector"],
  );
  ctx.correctBall(ball, 1.2, 0.1, 0.1);
  assert.equal(ball.f.length, 4);
  assert.equal(ctx.at(ball.f, 0.9), null);
});

test("alternating manual marks leave only intervening times for evaluation", () => {
  const labels = JSON.parse(read("reserved_labels.json"));
  const scans = JSON.parse(read("reserved_results.json"));
  for (const [name, { samples, width, height, fps }] of Object.entries(
    labels,
  )) {
    const { ball: f, sources } = scans[name].predictions;
    const ball = { f, sources };
    const visible = samples.filter((s) => s[1]);
    const evaluation = [];
    let clicks = 0;
    visible.forEach(([frame, [x, y]], i) => {
      if (i % 2 && i < visible.length - 1) evaluation.push([frame / fps, x, y]);
      else {
        ctx.correctBall(ball, frame / fps, x / width, y / height);
        clicks++;
      }
    });
    const errors = evaluation.map(([t, x, y]) => {
      assert.ok(!ball.f.some((r) => Math.abs(t - r[0]) < 0.001));
      const [u, v] = ctx.at(ball.f, t);
      return Math.hypot(x - (u * width) / 100, y - (v * height) / 100);
    });
    console.log(
      name,
      clicks,
      "manual anchors",
      errors,
      "intermediate errors (px)",
    );
    assert.equal(errors.length, name === "short" ? 4 : 2);
    assert.equal(
      errors.filter((e) => e <= 12).length,
      name === "short" ? 2 : 1,
    );
  }
});
