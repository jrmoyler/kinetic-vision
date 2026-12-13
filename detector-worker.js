// The worker receives normalized frame tensors only. No film URLs or filenames.
importScripts("ort.wasm.min.js", "detector.js");
let model, pose;
self.onmessage = async ({ data }) => {
  try {
    if (data.init) {
      pose = data.pose;
      ort.env.wasm.numThreads = data.threads;
      model = await ort.InferenceSession.create(
        pose ? "pose.onnx" : "yolov8n.onnx",
        { executionProviders: ["wasm"] },
      );
      self.postMessage({ ready: true });
    } else {
      self.postMessage({ boxes: await infer(data, model, pose) });
    }
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
