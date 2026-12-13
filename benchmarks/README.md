# Kinetic Vision accuracy report

December 12, 2026 · Baseline [18afa07](https://github.com/jrmoyler/kinetic-vision/commit/18afa074575d566df5619d664aec0963ee5e2594) with the low-camera correction in this branch. The original run used the merged browser tracker. Follow-up measurements use revised tracking with the same model weights. No single score combines these experiments.

## Current tracking evidence

The comparison starts at [00a803f](https://github.com/jrmoyler/kinetic-vision/tree/00a803f0589f3a588aef9da7041706d0b902798e). We kept the source-pixel gates at 12 for ball centers and 24 for player positions. Each missed return counts as a miss. The AI reviewer read approximate positions from the supplied videos. Numeric annotations and predictions are included without the films.

| Film check | Before this revision | Current development measurement |
|---|---:|---:|
| [Jump shots across two windows](reserved.md#extended-priority-pass) | 10/15 | 15/15 |
| [Overhead pass fake](fresh.md) | 7/9 | 9/9 |
| [Pocket pass](final.md) | 4/9 before fast-pass support | 9/9 |
| [Partially obscured players across three windows](recovery.md) | 19/44 | 29/44 |
| Clear player positions | 115/119 | 115/119 |
| Changes of player slot across matches | 2/124 | 2/133 |

**Blind checks and subsequent tuning.** The original primary tracker missed all 15 shot marks without flight. The first priority implementation recovered ten after disclosure. Extending those paths recovered the other five but regressed on the then-unseen pass fake to 5/9. Stronger evidence for a slow ball brought that window to 9/9. A further unseen pocket pass scored 4/9. Only after inspecting those errors did we add a fast transfer detector. There is no independent whole-game result for this last revision. Early shots contain broadcast outlines, pauses and repeated images. The 15 shot marks use replayed primary detections. The two 9-mark checks use full production scans.

The optional 15 Hz priority pass ranks actual image candidates. It can replace a conflicting primary observation. Motion guides association and does not produce saved observations on its own. Studio can step through missing or weak player tags for manual review. CSV exports now retain film provenance. A correction does not establish 3D accuracy.

**Performance.** On the two-second demo at 5 Hz with camera following disabled, the [primary scan](primary_speed.json) took 2.603 s warm median. The [priority scan](priority_speed.json) took 4.837 s with the additional flight pass. Run `python benchmarks/performance.py` with and without `--priority` to repeat. These timings include decoding and inference on one host.

The [estimator package audit](LICENSES.md) verifies ten delivered files against a separate inventory. It does not grant proprietary rights. The [independent optical benchmark](pose.md) is unchanged.

## Historical measurements through 00a803f

The reference for this revision is [441dab8](https://github.com/jrmoyler/kinetic-vision/tree/441dab858764fc606b5d6f0a15def087250f9669). Source-pixel tolerances remain 12 px for the ball and 24 px for players. A missing candidate counts as a miss. All film marks are approximate visual annotations.

| Test | Previous | Current |
|---|---:|---:|
| [Development dribble](precision.md) | 5/9 | 9/9 |
| [Dark dribble](dark_current.json) | 7/8 | 7/8 |
| [Public pass](pass_current.json) | 10/12 | 10/12 |
| [15 s edit](partial_predictions.json), visible ball marks | 13/18 | 13/18 |
| [Partial player marks](partial.md) | 7/21 | 11/21 |
| Clear player marks on the same sequence | 72/75 | 72/75 |
| Slot changes across matched observations | 1/75 | 1/79 |
| [Two fresh windows](reserved.md), matching source frames | 15/20 | 20/20 |
| Fresh windows, all players (partial subset) | 48/67 (7/23) | 51/67 (8/23) |
| Fresh windows, ball hits without flight | 0/15 | 0/15 |
| [After disclosure](shot_results.json), ordinary flight vs priority shots | 0/15 | 10/15 |
| Rendered demo, correct / wrong / absent at 5 Hz | 5 / 5 / 0 | 4 / 0 / 6 |
| [Browser warm median](current_speed.json), 2 s at 5 Hz | 2.902 s | 2.624 s |

**Scope.** The original dribble informed the detector update. The fresh windows were withheld until the primary detector was frozen. The new flight option was developed afterward and is off by default. Extra player proposals improved the original development sequence. On the fresh windows the gain occurred on corrected seeks, with no measurable benefit from additional proposals. The synthetic improvement in false positives cost one correct return. The current demo residuals were 1.65, 1.10, 0.86 and 5.63 stage px. The smoke test requires at least four returns within tolerance and fails on any wrong return. Timings vary with host load.

Use the [profile guide](models.md) to reproduce standalone MoveNet inference, Studio import and the alternate Studio build. The following historical section records earlier detector and performance results. The optical reconstruction experiment remains unchanged.

## Historical comparison through 441dab8

Compare to [the initial PR revision](https://github.com/jrmoyler/kinetic-vision/tree/81746e9a6d6924a0964443643a715dbfc4612edd). The original results below remain available to reproduce the baseline. The independent 3D reconstruction and angle results are unchanged.

| Measurement | Initial | Revised |
|---|---:|---:|
| [Ball centers within 12 px, public pass](ball.md) | 0/12 | 10/12 |
| [Ball centers within 12 px, 15 s edit](ball.md) | 1/18 | 13/18 |
| [Dribble used to refine dark ball recognition](holdout.md) | 0/8 | 7/8 |
| [Reserved dribble in the same game](unseen.md) | 0/9 | 5/9 |
| [Private player marks, partially obscured](ball.md) | 7/21 | 7/21 |
| [Private slot switches](ball.md) | 2/75 | 1/75 |
| [TrackID3x3 switches with known boxes](occlusion.md) | 52/21,761 | 36/22,350 |
| [Same slot after 1.2 s of missing boxes](occlusion.md) | 203/242 | 247/252 |
| [Same slot after 4 s, one missing player](occlusion.md) | 180/230 | 233/234 |
| [Same slot after 4 s, two missing players](occlusion.md) | 148/230 | 170/234 |
| [Median floor error over 47 marks during one pan](drift.md) | 2.51 ft | 0.10 ft |
| [Browser warm median, 2 s at 5 Hz](speed.md) | 8.740 s | 2.902 s |
| [Desktop extraction and review import median](speed.md) | unavailable | 1.652 s |

**Interpretation.** Only the reserved dribble was kept separate from ball development through the final detector selection. It contains nine visible marks in the same game. These AI visual marks require human verification. The change improves association of available boxes but cannot restore detections behind an obstruction. Same-slot returns are measured among trials with a pre-gap slot. Denominators vary because more distant players now qualify. The revised browser still takes longer than the input duration on this host.

**False positives.** On the rendered sideline smoke test at 5 Hz the original build returned five candidates, all five within 12 stage pixels of the synthetic projection. The revised build returned ten with five within tolerance. The extra five misses include an error of 110.72 px. Review candidates before interpreting trajectories. Reproduce with `python verify.py inference.py` on both revisions. Neither the synthetic film nor the conditional forecasts count as independent ball truth.

## Original measurement scope and results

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
npm run build:review
python benchmarks/native.py
```

The first performance run includes model session creation after page and video load. Each measurement times the production scan, including decoding, inference and association. Median throughput is 10 divided by warm median seconds. Hardware load varies. The [baseline](performance.json) and [new worker timings](performance_workers.json) include hardware, browser, model hashes and individual durations.

For full reruns, use the source hashes and download instructions for [optical capture](pose.md), [indoor basketball](trackid.md), [outdoor ball](tracking.md#public-ball-check) and [checkerboards](camera.md). Browser scores on private film require an authorized local copy. The included numeric samples support offline rescoring of the 15 s edit. The source clips, model inputs from the external datasets and identifying footage are excluded from this PR. See the [commercial licensing review](LICENSES.md).

## Evidence boundaries

- Treat optical markers, known grid geometry and publisher identity annotations as external references. The visual point annotations are approximate AI readings. None of these are Kinetic Vision outputs.
- Separate detector candidates from manual marks, camera projections, interpolated or extrapolated positions, simulated masks and coach annotations. The [SkillCorner audit](tracking.md#excluded-ball-records) excluded 829,704 ball rows flagged as extrapolated.
- Keep the same reference points, confidence thresholds and alignment windows when comparing revisions. Report coverage alongside error. New optimization against these examples needs a separate untouched evaluation before a release claim.
