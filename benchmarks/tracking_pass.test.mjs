import test from "node:test";
import assert from "node:assert/strict";
import {prediction} from "./tracking_pass.mjs";

test("held-out labels stay out of predictor history", () => {
  const result = prediction(3, (history, t) => {
    assert.equal(history.length, 2);
    assert.ok(history[0].t < history[1].t && t - history[1].t >= .17);
    return null;
  });
  assert.equal(result.returned, 0);
  assert.equal(result.medianPx, null);
});

test("production prior matches measured public pass", () => {
  assert.deepEqual(prediction(1), {horizon: 1, targets: 17, returned: 17,
                                    medianPx: 3.95, lastPointMedianPx: 10.05});
});
