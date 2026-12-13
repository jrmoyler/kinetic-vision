import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

function motion() {
  const ctx = {
    initArena: () => new Promise(() => {}),
    document: { createElement: () => ({}) },
    $: () => ({}),
  };
  runInNewContext(readFileSync(new URL("../auto.js", import.meta.url), "utf8"), ctx);
  return ctx;
}
const grid = Array.from({length: 64}, (_, i) => [((i % 8) + .5) / 8, (Math.floor(i / 8) + .5) / 8]);

test("locked captions are discarded during pan and retained for stationary film", () => {
  const ctx = motion();
  // Inspect the input to RANSAC. Browser checks exercise OpenCV itself.
  ctx.fit = (src, dst) => ({src, dst});
  const mixed = grid.map(([x, y]) => [y > .75 ? x : x + .01, y]);
  const matches = ctx.fitMotion(grid, mixed);
  assert.equal(matches.src.length, 48);
  assert.ok(matches.dst.every(([x], i) => x === matches.src[i][0] + .01));
  assert.equal(ctx.fitMotion(grid, grid).src.length, 64);
});

test("similarity preserves physical pixel rotation, scale and translation", () => {
  const ctx = motion();
  const warp = [1.02, -.05 * 360/640, .02, .05 * 640/360, 1.02, -.01, 0, 0];
  const dst = grid.map(p => ctx.project(warp, ...p));
  const mask = grid.map(() => 1);
  dst[0] = [.9, .9]; mask[0] = 0;
  const result = ctx.stabilizeMotion(grid, dst, mask, [1,0,0,0,1,0,0,0]);
  result.forEach((v, i) => assert.ok(Math.abs(v - warp[i]) < 1e-8));
});

test("perspective motion retains the projective model", () => {
  const ctx = motion();
  const warp = [1, .07, .02, -.06, 1, .04, .1, -.13];
  const dst = grid.map(p => ctx.project(warp, ...p));
  assert.strictEqual(ctx.stabilizeMotion(grid, dst, grid.map(() => 1), warp), warp);
});
