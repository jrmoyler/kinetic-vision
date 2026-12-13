# Kinetic Vision accuracy report

December 12, 2026 · Baseline [18afa07](https://github.com/jrmoyler/kinetic-vision/commit/18afa074575d566df5619d664aec0963ee5e2594) with the low-camera correction in this branch. The browser tracker and models are unchanged. No single score combines these experiments.

## What the measurements support

| Test | Reference and input | Measured result | Scope |
|---|---|---|---|
| [3D position](pose.md) | Optical marker proxies, two preprocessed phone keypoint streams | 78.43 mm pooled mean Euclidean error over 15,717 / 17,280 positions. 1,422 / 1,440 poses accepted, up from zero. | Four exercise trials, three people. Subject-specific prefix calibration, no per-frame alignment. Tests reconstruction only. |
| [3D angles](pose.md) | Included angles of optical marker triples | Left / right elbow MAE 16.44° / 13.65° over 1,365 / 677 estimates. Knees 11.84° / 11.80° over 1,397 / 1,373. Each side has 1,440 possible samples. | Conditional on all three joints being available. Marker placement and clock fit contribute to error. |
| [Missing joints and views](pose.md) | Artificially mask one wrist or one of two views | 475 / 480 poses retained with wrist absent, zero affected elbow angles. Zero triangulations with just one view. | No generated poses credited. |
| [Identity](trackid.md) | TrackID3x3 Indoor, 42 clips with annotated boxes | 22,013 / 22,602 boxes assigned, 52 switches in 21,761 matched transitions. Same-slot return 230 / 242 after 0.5 s and 203 / 242 after 1.2 s. | Assignment with perfect input boxes and controlled gaps. |
| [Visible players](tracking.md) | Sparse AI visual marks on the private 15 s edit | 72 / 75 clearer and 7 / 21 partially obscured player marks within 24 px. Two slot changes over 75 matched transitions. | Selected roles and moments, including graphics. No human adjudication. |
| [Ball detection](tracking.md) | New visual marks on a TrackID3x3 pass and the 15 s edit | Public pass 0 / 12 candidates. Private edit 1 / 18 within 12 px, 148.71 px median error over 16 returns. | The detector is unreliable in these examples. A missing candidate has no pixel error. |
| [Ball prediction](tracking.md) | Two previous labeled centers supplied directly | Next-frame median 3.95 px versus 10.05 px for holding the last center. At six frames 52.86 px versus 59.02 px. | Conditional motion prediction on a single pass, independent of detector success. |
| [Court registration](camera.md) | Apache-licensed checkerboard images and visual floor marks in the 56 s edit | Median 0.06114 grid squares on 150 held-out points. Median 2.51 ft, p90 3.97 ft on 47 subsequent marks during a four-second pan. | Planar mapping. No independently measured camera intrinsics, extrinsics or physical square size. |
| [Scan throughput](performance.json) | Built-in rendered two-second clip, 10 samples at 5 Hz | Cold 9.748 s. Five warm runs with median 8.740 s, 1.144 samples/s. | Single WASM thread, pose on, pan and flight off, Chrome Headless Shell 148 on shared Linux CPU. No claim of real-time or phone speed. |

The original 7.9 px dropout number in [validate_views.py](../validate_views.py) is cross-view detector consistency. Its reference uses the same model. Reprojection error cannot be converted into absolute anatomical accuracy. The new marker test measures distances in a shared laboratory frame. These small, correlated samples do not justify whole-game, medical or population claims.

## Repeat the checks

Use Node 20+ and Python 3.12. Run from the repository root. Use an H.264-capable browser. If needed set CHROMIUM_PATH to a Chrome executable. Use FFmpeg with VP9 support for the public pass scan.

```sh
npm ci
npm run build
python -m pip install -r benchmarks/requirements.txt
python -m playwright install chromium
node --test *.test.mjs benchmarks/*.test.mjs
python -m unittest discover -s benchmarks -p '*_test.py'
python benchmarks/camera.py
python benchmarks/tracking_score.py benchmarks/tracking_predictions.json
node benchmarks/tracking_pass.mjs
python verify.py checks.py
python verify.py director_check.py
python verify.py inference.py
python benchmarks/performance.py
```

The first performance run includes model session creation after page and video load. Each measurement times the production scan, including decoding, inference and association. Median throughput is 10 divided by warm median seconds. Hardware load varies. The [raw observations](performance.json) include hardware, browser, model hashes and individual durations.

For full reruns, use the source hashes and download instructions for [optical capture](pose.md), [indoor basketball](trackid.md), [outdoor ball](tracking.md#public-ball-check) and [checkerboards](camera.md). Browser scores on private film require an authorized local copy. The included numeric samples support offline rescoring of the 15 s edit. The source clips, model inputs from the external datasets and identifying footage are excluded from this PR. See the [commercial licensing review](LICENSES.md).

## Evidence boundaries

- Treat optical markers, known grid geometry and publisher identity annotations as external references. The visual point annotations are approximate AI readings. None of these are Kinetic Vision outputs.
- Separate detector candidates from manual marks, camera projections, interpolated or extrapolated positions, simulated masks and coach annotations. The [SkillCorner audit](tracking.md#excluded-ball-records) excluded 829,704 ball rows flagged as extrapolated.
- Keep the same reference points, confidence thresholds and alignment windows when comparing revisions. Report coverage alongside error. New optimization against these examples needs a separate untouched evaluation before a release claim.
