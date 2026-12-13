# Scan execution and local review

The browser now prepares one RGB tensor per frame and sends it to separate object and pose workers. The frame enters assignment only after the requested models finish, in a fixed order. No frames are skipped to improve throughput. A worker error retries that frame on the main thread. A single-core client uses the serial path. With a secure, cross-origin-isolated origin the runtime can use up to three WASM threads per worker. Other hosts fall back to a single thread per worker. The bundled localhost server and Vercel configuration set the isolation headers. Check embedding and cross-origin resources before integrating into third-party frames.

## Repeat

Use the [benchmark environment](README.md). The Python version for this test is 3.12. Start from a clean checkout.

```sh
npm ci
npm run build
npm run build:review
python -m pip install -r benchmarks/requirements.txt
python -m playwright install chromium
python benchmarks/performance.py
python benchmarks/native.py
```

The browser test uses the same 2 s, 10-sample clip, pose on, camera following and flight off as the [original run](performance.json). Both tests start after page and video loading. [Worker timings](performance_workers.json) report session creation in the first scan and the median of five subsequent scans. Both models are unchanged. These are shared-host observations, without a mobile performance claim. The other browser benchmarks intentionally remain compatible with non-isolated servers.

## Optional desktop path

```sh
python engine/local.py /path/to/film.mp4 /path/to/new-analysis.json --rate 5 --threads 2
```

Open the same local recording in Studio, then choose **Analyze engine JSON**. The native path uses OpenCV decoding, two hash-verified CPU ONNX sessions and the same stage conventions as the browser. Use constant-frame-rate input. The selected rate must not exceed the source rate. Use `--seconds 2` for a short initial scan or `--rate 10` for higher sampling. The output path must be new. Keep this file private. Long recordings increase memory use and JSON size. The browser can still run the camera, assignment, ball, appearance and trajectory passes on imported boxes.

[Desktop measurements](native_results.json) include opening the recording, initializing both models on every run, decoding, inference, JSON serialization and a real Studio import through the review build. They exclude Python startup, loading the browser and film, user interaction, calibration and flight search. Native and browser decoding, resizing and float arithmetic can yield different detections. The short throughput sample does not imply sustained live capture, equal accuracy or full-game speed.

The separate review build ships no model weights. See [license boundaries](LICENSES.md#review-distribution-without-weights).
