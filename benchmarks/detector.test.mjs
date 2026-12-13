import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
import test from "node:test";
const code = (name) =>
  readFileSync(new URL("../" + name + ".js", import.meta.url), "utf8");

test("one prepared tensor preserves normalization and gray borders", () => {
  const ctx = {};
  runInNewContext(code("detector"), ctx);
  const image = new Uint8Array(640 * 360 * 4);
  image.set([0, 127, 255, 255]);
  image.set([3, 4, 5, 255], image.length - 4);
  const input = ctx.prepareFrame(image);
  assert.equal(input.length, 3 * 640 * 640);
  for (const [i, values] of [
    [0, [114, 114, 114]],
    [140 * 640, [0, 127, 255]],
    [500 * 640 - 1, [3, 4, 5]],
    [500 * 640, [114, 114, 114]],
  ]) {
    for (let c = 0; c < 3; c++)
      assert.equal(input[i + c * 640 * 640], Math.fround(values[c] / 255));
  }
});
function makePool(fail = false) {
  const ctx = {
    Worker: class {
      postMessage(message) {
        if (message.init) {
          this.pose = message.pose;
          this.onmessage({ data: { ready: true } });
        } else if (fail && this.pose)
          this.onmessage({ data: { error: "worker failed" } });
        else
          this.onmessage({ data: { boxes: [this.pose ? "pose" : "object"] } });
      }
      terminate() {}
    },
    navigator: { hardwareConcurrency: 8 },
    crossOriginIsolated: true,
    setTimeout,
    clearTimeout,
    prepareFrame: (x) => x,
    ort: {
      env: { wasm: {} },
      InferenceSession: { create: async (name) => name },
    },
    infer: async (frame, model) => [model, frame],
  };
  return runInNewContext(code("detector-pool") + ";detectorPool", ctx);
}
test("object boxes retain precedence and pose can be toggled on and off", async () => {
  const pool = makePool();
  assert.equal(pool.threads, 3);
  for (const pose of [false, true, false]) {
    await pool.load(pose);
    assert.deepEqual(
      [...(await pool.detect(42, pose))],
      pose ? ["object", "pose"] : ["object"],
    );
  }
});
test("a failed worker retries the entire frame serially exactly once", async () => {
  const pool = makePool(true);
  await pool.load(true);
  assert.deepEqual(
    [...(await pool.detect(42, true))],
    ["yolov8n.onnx", 42, "pose.onnx", 42],
  );
  assert.equal(pool.parallel, false);
  assert.equal(pool.threads, 1);
});
