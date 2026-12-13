// A scan awaits both outputs before committing a sample. No frames are skipped
// and detector boxes always precede pose boxes, including after fallback.
const detectorPool = (() => {
  const models = [],
    workers = [];
  let parallel =
    typeof Worker !== "undefined" && navigator.hardwareConcurrency >= 2;
  const threads = globalThis.crossOriginIsolated
    ? Math.min(
        3,
        Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2)),
      )
    : 1;
  function request(worker, data) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(Error("Detector timed out")),
        60000,
      );
      worker.onmessage = ({ data }) => {
        clearTimeout(timeout);
        if (data.error) reject(Error(data.error));
        else resolve(data.boxes || data.ready);
      };
      worker.onerror = (e) => {
        e.preventDefault();
        clearTimeout(timeout);
        reject(Error(e.message));
      };
      worker.postMessage(data);
    });
  }
  function fallback() {
    for (const worker of workers) worker?.terminate();
    workers.length = 0;
    parallel = false;
  }
  async function load(pose) {
    const ids = pose ? [0, 1] : [0];
    if (parallel) {
      try {
        await Promise.all(
          ids.map(async (i) => {
            if (workers[i]) return;
            const w = (workers[i] = new Worker("detector-worker.js"));
            await request(w, { init: true, pose: !!i, threads });
          }),
        );
        return;
      } catch {
        fallback();
      }
    }
    ort.env.wasm.numThreads = 1;
    for (const i of ids) {
      models[i] ??= await ort.InferenceSession.create(
        i ? "pose.onnx" : "yolov8n.onnx",
        { executionProviders: ["wasm"] },
      );
    }
  }
  async function detect(px, pose) {
    const tensor = prepareFrame(px);
    if (parallel) {
      try {
        const results = await Promise.all(
          workers.slice(0, pose ? 2 : 1).map((w) => request(w, tensor)),
        );
        return results.flat();
      } catch {
        fallback();
        await load(pose);
      }
    }
    const boxes = await infer(tensor, models[0], false);
    if (pose) boxes.push(...(await infer(tensor, models[1], true)));
    return boxes;
  }
  return {
    load,
    detect,
    get threads() {
      return parallel ? threads : 1;
    },
    get parallel() {
      return parallel;
    },
  };
})();
