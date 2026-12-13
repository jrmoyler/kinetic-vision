# Data provenance and commercial use

Reviewed December 12, 2026. This is an engineering inventory for release review. It does not certify legal compliance or clear any individual's likeness for advertising.

**Keep the benchmark inputs out of the deployed app.** The rights to use a reference dataset, ship model weights, distribute a modified application, and publish footage are separate. A successful test supplies no additional rights. Keep each upstream version, license, attribution, modifications and acquisition record with the corresponding result.

## Benchmark references

| Source and credit | Basis for use | Scope and limitations |
| --- | --- | --- |
| Capital University of Physical Education and Sports, [A Synchronized Dual-System Marker-based and Markerless Motion Capture Dataset for Gait and Fundamental Fitness Activities, v3](https://doi.org/10.5281/zenodo.19720803) | [Zenodo record metadata](https://zenodo.org/api/records/19720803) lists CC BY 4.0. | The benchmark selects participant 01's HighKnees and JumpingJacks trials, remaps and synchronizes points, estimates camera parameters, and simulates wrist and camera dropout. Retain this attribution and indicate further changes. The optical markers provide independent reference measurements. Markerless keypoints are estimates. Do not imply that the university endorses this benchmark. |
| Kazuhiro Yamada et al., [TrackID3x3, 2025](https://arxiv.org/abs/2503.18282), [publisher repository and terms](https://github.com/open-starlab/TrackID3x3/tree/9822a3dde59fc80fbb5eaacd443e79e8b059d94e#dataset) | The publisher designates the dataset, including annotations, CC BY 4.0 unless otherwise stated. Check exceptions for the particular files. | The [association test](trackid.md) subsamples the Indoor MOT annotations, normalizes boxes and simulates missing detections. Retain this attribution and indicate further changes. The separate jersey-number pipeline is **CC BY-NC 3.0**. Exclude that pipeline from commercial evaluation unless separately cleared. |
| OpenCV contributors, [checkerboard photographs](https://github.com/opencv/opencv/tree/e35ad60e4e1db55be854df5770f706af65803690/samples/data), [fixture provenance](https://github.com/flavvesresearch/opencv-calibration-audit/blob/a461cb6c6b7b778952c113af7261be154f74d64d/tests/fixtures/opencv-real/MANIFEST.md) | Fixture identifies Apache-2.0 consistent with the [upstream license](https://opencv.org/license/). | Numeric corner measurements only. Preserve the [license](../OpenCV.txt), relevant notices and change records if redistributing covered material. The physical grid scale is unspecified. |
| User-supplied basketball clips | Local analysis requested by the uploader. No grant for distributing video, audio, branding, screenshots or player likenesses was established. | Keep source files private. Sparse visual annotations and aggregate scores have measurement uncertainty. Anyone rerunning the film checks needs independent permission to process the same film. Obtain applicable rights and review consent, privacy, retention and deletion before commercial reuse or training. |

[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) permits commercial sharing and adaptation with attribution. When sharing licensed material retain supplied notices, identify the source and license, indicate changes and preserve previous modification notices. Do not restrict recipients' licensed uses. Privacy, publicity and other third-party rights may still apply. The software license does not relicense any reference data.

## Existing fixtures and exclusions

- [SkillCorner Open Data, game 188630](https://github.com/SkillCorner/opendata-basketball/tree/4bbed2e35e8fdd2cf083e8c8b280b3e5381a2c66) is the source of the browser demo. Retain [SkillCorner's MIT notice](../SkillCorner.txt) and credit. The feed contains computer-vision observations and extrapolations. Errors against its own rendered replay measure a controlled pipeline, not independent live-game accuracy.
- The [Pose2Sim demo](https://github.com/perfanalytics/pose2sim/tree/fd47f417963776e15b28e7a9d08613feae7ae5bb/Pose2Sim/Demo_SinglePerson) remains a local cross-view consistency check. Verify media and subject permissions separately before using the demo commercially.
- [TotalCapture](https://cvssp.org/data/totalcapture/) requires registration, restricts use to research and bars commercial use and redistribution. Do not substitute it into a product evaluation under those terms.
- The optional [Basketball-App weights](https://github.com/Basketball-App/basketball_analysis/tree/bd79efd75609f3fc1e768e28d4e692358e6e541c#license) have a placeholder license. Keep them excluded until an explicit grant covers the proposed use. A checksum verifies bytes, not permission.

## Product release review

1. The [project credits](../README.md#dependencies-and-credits) identify the UI and tracker as AGPL-3.0. For a covered distribution, preserve license and change notices, provide corresponding source for the shipped version including build scripts, and respect recipients' rights. Section 13 requires a prominent, free source offer to users interacting remotely with a modified networked program. Check that the in-app source link is accessible to recipients and resolves to the deployed revision. See [AGPL §§4–6 and 13](../AGPL.txt).
2. The browser distributes both YOLOv8n ONNX models. [Ultralytics describes its AGPL and Enterprise options](https://www.ultralytics.com/license). Converting to ONNX or serving weights in parts does not resolve licensing. Before a closed-source release obtain appropriate rights from Ultralytics and confirm the provenance and scope of both model grants, or replace the models with independently cleared alternatives. Separately verify rights to relicense the application and contributions. A model agreement alone cannot grant them.
3. Preserve the Three.js, ONNX Runtime, OpenCV, matrix dependencies, font and SkillCorner notices collected by [the build](../build.mjs). Verify provenance of the athlete mesh, texture and other branding against the intended channels before launch. Have counsel review the specific deployment and rights chain before proprietary use.

## Review distribution without weights

Run `npm run build:review` and serve only `dist-review/` to omit both ONNX weight files, the inference runtime and the detector scripts from that artifact. The release still contains the application, renderer, demonstration data and their notices. The dedicated output path avoids picking up models from a previous normal build. The default production build still includes the models.

The review build supports local film, manual annotation and authorized engine JSON. The optional CPU extractor uses the original models outside the review build and requires its own rights assessment. Removing the weights from a web directory does not relicense the application or establish commercial clearance for an integrated service. No paid license has been purchased.

## Alternative inference builds

The [MoveNet profiles and release checks](models.md) separate the pose estimator from the Studio package and provide an integrated Studio build without either Ultralytics model or ONNX Runtime. Record which profile is actually deployed. The application license, model terms and footage rights remain separate decisions.

## Standalone distribution check

Use `npm ci` and `npm run build:estimator` from the reviewed revision. Before serving, check the exact staging directory from a trusted checkout of that revision.

```sh
node benchmarks/license-check.mjs dist-estimator
node --test benchmarks/license-check.test.mjs
```

The build and standalone check compare all ten files against the [SHA-256 inventory](license-estimator.json) outside the served directory. The check fails for missing or modified files, symlinks, subdirectories and extra assets, including accidentally copied Studio code or weights. In the local test only dist-estimator matched. Each of dist, dist-review and dist-movenet failed this check as intended. Changing packaging, line endings, dependencies or source files can affect the hashes. Rebuild from a clean checkout, compare changed assets and provenance, and update the inventory in review only after investigating the differences.

The generated MODEL-NOTICES.txt records [Google MoveNet](models.md), the [Apache 2.0 terms](https://www.apache.org/licenses/LICENSE-2.0), package tarball URLs and integrity values from the lockfile, and applicable package notices. The six packages observed by esbuild were TensorFlow.js core, converter, CPU and WASM at 4.22.0, long at 4.0.0 (Apache-2.0), and seedrandom at 3.0.5 (MIT). The build compares names derived from package paths, versions and licenses against the lockfile. The package integrity values identify npm archives. The separate SHA-256 inventory covers delivered files.

The [TensorFlow.js 4.22.0 build definition](https://github.com/tensorflow/tfjs/blob/tfjs-v4.22.0/WORKSPACE#L100-L198) also identifies native dependencies that the JS bundler cannot enumerate. The [included notices](license-wasm.txt) preserve the pinned XNNPACK, FP16, FXdiv, pthreadpool, clog/cpuinfo, psimd, Emscripten and musl license texts with upstream links. This is a conservative source inventory. Confirm the actual linked components and any additional third-party terms with the binary supplier before release.

Passing confirms package identity only. It cannot establish legal ownership, give permission to distribute the estimator under new terms, clear film or likeness rights, or cover other code served alongside this directory. Keep the modified Studio application's AGPL obligations separate. A proprietary release still needs verified rights to all included code and assets.
