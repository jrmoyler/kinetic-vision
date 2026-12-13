# Two-second ball handling check

This window covers a player raising the ball overhead and bringing it down. An AI reviewer inspected the [authorized film](LICENSES.md), selected a continuous single-view action and read approximate centers from the source image against a pixel grid. The [numeric marks](fresh_labels.json) were frozen before running the benchmark. The implementation team received their digest while the marks and baseline outputs stayed outside the repository until the candidate freeze.

The 56-second edit contributes frames 174–228 at six-frame intervals. They do not overlap [earlier](unseen.md) [dribble](holdout.md) or [shot](reserved.md) marks. This is another moment in the same game. Nine visible centers and an excluded obstruction at frame 222 cannot establish transfer to other games. No second reviewer checked the points.

The runner starts a new 5 Hz production scan with pose, pan, 15 Hz flight and jump-shot priority enabled. No camera calibration, manual input, prior motion state or identity information is supplied. A hit requires a color, detector or flight candidate at the requested time within 12 source pixels. Missing candidates miss. Median error is conditional on returns. Every recorded point and method remains available. Only nine target timestamps contribute to the metrics, so additional spurious tracks between targets can escape scoring.

| Build | Hits / marks | Returns / marks | Median error |
|---|---:|---:|---:|
| [00a803f](fresh_baseline.json) | 7/9 | 9/9 | 2.992 px |
| [Frozen extension candidate](fresh_results.json) | 5/9 | 9/9 | 2.992 px |

**Regression.** The candidate lost two hits despite unchanged return count and median. It followed a nearby player feature before the ball rose. Priority flight replaced ordinary candidates at frames 174, 180 and 186, giving errors of 43.402, 51.123 and 51.980 px. A repeat traced 25 priority samples on the 15 Hz timeline. The candidate file includes those zero-based indices. Its scores and detections were identical to the uninstrumented scan. This sequence contains player highlights and title graphics. No ball halo was apparent. The ball follows an overhead pass fake, so the rising path alone cannot establish a release.

The [decode audit](precision.py) checks the primary 5 Hz input against sequential OpenCV frames. The first baseline run matched nine requested frames most closely. At frame 210 even the closest neighbor had 11.836 levels of mean absolute channel error, leaving the actual image uncertain. A [repeat](fresh_baseline_repeat.json) matched all ten. The ball detections and scores were identical. This audit does not capture the separate 15 Hz images.


## Reproduction

From the repository root, install the [benchmark dependencies](README.md). The first command rechecks the numeric outputs offline. The scan requires an authorized copy of the film with the frozen digest. Set CHROMIUM_PATH to select a browser binary. To reproduce the older run use the current runner and pass `--dist` pointing to the production build of [00a803f](https://github.com/jrmoyler/kinetic-vision/tree/00a803f0589f3a588aef9da7041706d0b902798e).

```sh
python benchmarks/fresh_test.py
npm run build
python benchmarks/fresh.py /private/long.mp4
```

## After disclosure

The [revised detector](fresh_gated.json) requires vertical progress when extending an arc unless a compact warm interior has strong contrast against a brighter surround. A bounded search keeps competing positions and can skip unsupported images. This raised the pass fake to 9/9 with 2.088 px median error. The visible marks informed this change. The original 5/9 result remains the blind comparison. The initial experimental code is represented by its output and hashes. Use the current runner for the revised implementation.
