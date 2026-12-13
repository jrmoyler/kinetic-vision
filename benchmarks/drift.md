# Camera motion follow-up

The optical flow pipeline previously accepted stationary scoreboards and captions as background matches. On a moving camera these features pull the transform toward the screen graphics. The eight-parameter homography can also amplify a small local bias at poorly constrained corners.

The new motion fit drops nearly stationary points in the outer vertical quarters when a majority of tracked features moves. It retains the existing RANSAC, spatial spread and geometry checks. A second fit estimates translation, roll and uniform scale in stage pixels using three iterations of Cauchy weighting over the inliers. This simpler transform is selected if its median residual is within 25% plus 0.06 pixels of the homography residual. Otherwise the projective fit remains active. This choice applies to inter-frame tracking only. Initial floor calibration still uses the full projective model.

## Measured changes

[Baseline at 81746e9](camera_results.json) and [new results](drift_results.json) use the same browser, timestamps, calibration anchor and reference points from the [camera protocol](camera.md).

| Measurement | Baseline | Revised |
|---|---:|---:|
| Held-out checkerboard median, grid squares | 0.06114 | 0.06114 |
| Subsequent private clip marks scored | 47/47 | 47/47 |
| Median planar error, ft | 2.51132 | 0.10345 |
| 90th percentile planar error, ft | 3.96565 | 0.23872 |
| Final sample median, ft | 4.21546 | 0.17583 |

The private clip is a **development case**. Its correspondences were inspected while selecting the estimator. Approximate image marks and a four-second pan do not establish this level of precision in new games.

The separate [synthetic browser regression](drift_test.py) exercises the production optical flow pipeline using a seeded texture with known translation, rotation and zoom over 24 steps. Each row measures 216 projections of nine known points back to their starting positions on a 640 × 360 stage. The stationary graphic occupies a strip along the top of the view. Results below use Chrome Headless Shell 148.0.7778.97.

| Fixture | Baseline median / worst, px | Revised median / worst, px |
|---|---:|---:|
| Moving texture | 0.049 / 0.134 | 0.023 / 0.078 |
| Same motion with a fixed graphic | 8.714 / 45.772 | 0.212 / 0.482 |

## Reproduce

Run from the project root with the [benchmark dependencies](README.md) and a Chromium browser. The first two checks use no source recordings. The final command requires permission to use the original clip.

```sh
npm ci && npm run build
node --test benchmarks/drift.test.mjs
python -m unittest benchmarks.drift_test
python benchmarks/camera.py --film /path/to/authorized-clip.mp4
```

Large graphic panels, moving overlays, camera cuts, foreground parallax and sparse floor texture can still defeat registration. Check the court overlay during camera changes and add fresh landmarks where necessary.
