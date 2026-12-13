// Browser adapter for Google MoveNet MultiPose Lightning v1.
// Two overlapping 384 x 360 windows allow six detections per side.
import * as tf from "@tensorflow/tfjs-core";
import { loadGraphModel } from "@tensorflow/tfjs-converter";
import { setWasmPaths, setThreadsCount } from "@tensorflow/tfjs-backend-wasm";

let model;
const threads = globalThis.crossOriginIsolated
  ? Math.min(3, navigator.hardwareConcurrency || 1)
  : 1;

async function load() {
  if (model) return;
  setWasmPaths(new URL(".", document.baseURI).href);
  setThreadsCount(threads);
  if (!(await tf.setBackend("wasm")))
    throw Error("TensorFlow WebAssembly unavailable");
  await tf.ready();
  model = await loadGraphModel(new URL("model.json", document.baseURI).href);
}

async function detect(pixels, pose) {
  const boxes = [];
  for (const start of [0, 256]) {
    const rgb = new Int32Array(384 * 384 * 3);
    for (let y = 0; y < 360; y++) {
      let j = 3 * (y + 12) * 384,
        i = 4 * (640 * y + start);
      for (let x = 0; x < 384; x++, i += 4) {
        rgb[j++] = pixels[i];
        rgb[j++] = pixels[i + 1];
        rgb[j++] = pixels[i + 2];
      }
    }
    const input = tf.tensor4d(rgb, [1, 384, 384, 3], "int32");
    let output;
    try {
      output = await model.executeAsync(input);
      const rows = await output.data();
      if (rows.length !== 336) throw Error("Unexpected MoveNet signature");
      for (let i = 0; i < rows.length; i += 56) {
        const [top, left, bottom, right, score] = rows.slice(i + 51, i + 56);
        if (score < 0.14 || bottom <= top || right <= left) continue;
        const x = (start + (left + right) * 192) / 640;
        const y = (bottom * 384 - 12) / 360;
        if (y < 0 || y > 1 || x < 0 || x > 1) continue;
        // Avoid clipped limbs from a window edge when the other tile owns the torso.
        if (start === 0 ? x >= 0.5 : x < 0.5) continue;
        const box = {
          x,
          y,
          w: ((right - left) * 384) / 640,
          h: ((bottom - top) * 384) / 360,
          ball: false,
          score,
        };
        if (pose)
          box.pose = Array.from({ length: 17 }, (_, j) => {
            const k = i + 3 * j;
            return [
              Math.round((start + rows[k + 1] * 384) * 1.5),
              Math.round((rows[k] * 384 - 12) * 1.5),
              +rows[k + 2].toFixed(3),
            ];
          });
        boxes.push(box);
      }
    } finally {
      input.dispose();
      if (output) tf.dispose(output);
    }
  }
  return boxes;
}
globalThis.detectorPool = {
  load,
  detect,
  threads,
  parallel: false,
  name: "MoveNet MultiPose",
};
