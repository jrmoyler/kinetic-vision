# Local pose inference without YOLO

Run `npm ci` in the repository root. Use Node 20+, Python 3 and a browser with WebAssembly. Each command builds a separate directory. Serve only the chosen directory at http://127.0.0.1:8080.

| Build | Local server | Output and scope |
| --- | --- | --- |
| `npm run build:estimator` | `npm start -- --profile estimator` | dist-estimator contains a local video reader, pose adapter, runtime, model and notices. Exports engine JSON. No Studio, tracking, demo, camera or ball estimation. |
| `npm run build:review` | `npm start -- --profile review` | dist-review opens the same film and imports that JSON from Studio. No bundled detection weights. |
| `npm run build:movenet` | `npm start -- --profile movenet` | dist-movenet runs pose detection inside Studio. Ball candidates rely on image processing without a sports-object model. |
| `npm run build` | `npm start` | dist uses the original YOLO models. This remains the default and the detector used for accuracy measurements. |

The two MoveNet builds fetch [Google MultiPose Lightning TFJS v1](https://www.kaggle.com/models/google/movenet/TfJs/multipose-lightning/1) at build time. [The installer](../engine/movenet.py) checks all four file hashes before caching or writing. For offline rebuilds retain weights/movenet-v1.tar.gz locally. A failed check aborts the build. The model stays out of Git. Local inference uses TensorFlow.js WASM 4.22.0 on two overlapping tiles. Each can return up to six people. Center filtering limits duplicates but a subject crossing the seam can be missed or duplicated. These 17-point predictions have no identity or depth measurement.

Build the first three profiles, install the [benchmark dependencies](README.md) and run `python benchmarks/model_check.py`. Chromium blocked external requests while processing two seconds of rendered film in a 390 px viewport. The [recorded run](model_results.json) produced 95 raw boxes over ten frames. Both Studio paths assigned 91 poses. This tests interoperability and counts. It does not measure position error, device speed or equality of every joint.

## Release review

[Publisher metadata](https://www.kaggle.com/api/v1/models/list?search=movenet) for google/movenet (model 134, instance 1032, version ID 1196) lists Apache 2.0. Preserve MODEL-NOTICES.txt with each build, including the model source, [Apache terms](https://www.apache.org/licenses/LICENSE-2.0), package licenses and attribution. The weights are unchanged. The JS bundle is minified. Audit dependencies and rights again when changing versions.

The estimator is packaged independently of Studio and both original model files. Distribution of new code still needs authorization from its rights holders. This work grants no new license. Studio remains AGPL across all three Studio profiles. For a network deployment, provide the matching complete corresponding source, including modifications and build instructions. Confirm access from the deployed link. A private repository link alone is insufficient for users without access. See the [rights inventory](LICENSES.md) before distribution.
