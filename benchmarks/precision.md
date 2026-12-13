# Dribble localization and frame alignment

The [10.2 s dribble](unseen.md) became development data when we inspected its errors. We retained all original marks, the 12 source-pixel gate and the exclusion of frame 336. These measurements describe one two-second sequence. Nine related marks cannot estimate whole-game accuracy or 3D ball position.

| Browser scan | Hits / visible marks | Returns on visible marks | Median error on returns | Closest image was the target |
|---|---:|---:|---:|---:|
| [Previous detector](unseen_revised.json) | 5 / 9 | 9 | 10.89 px | unchecked |
| [Updated detector with previous seeks](precision_legacy.json) | 8 / 9 | 9 | 3.74 px | 6 / 10 |
| [Updated detector with corrected seeks](precision_aligned.json) | 9 / 9 | 9 | 3.74 px | 10 / 10 |

The new association score penalizes large position and color jumps, accounts for time since the last actual observation, and raises the acceptance threshold when several competing candidates look plausible. Saturated orange receives additional weight. Each recorded point comes from an image candidate. The tracker uses predicted motion to choose candidates and can leave gaps.

## Timing check

Floating-point seeks on frame boundaries returned the preceding image for targets 312, 324, 342 and 354 in the legacy run. The only miss at frame 342 used an image closer to 341. Seeking 0.1 ms inside the frame while retaining the original sample timestamp fixed this case. The two updated runs differ only in seek behavior.

For each detector input, the audit compares the actual 640 × 360 image against sequentially decoded OpenCV images resized to the same dimensions. Each `mae` array reports mean absolute 8-bit channel differences for the previous, requested and next frames in that order. At frame 342 the requested frame's error fell from 12.457 to 1.290. This comparison can be ambiguous for static scenes or repeated frames. The timing result applies to this 30 fps file and recorded Chromium build.

Build the project and install the [benchmark dependencies](README.md). The two browser commands require an [authorized local copy](LICENSES.md) of the film. Only numeric results are published. The tests run without the film.

```sh
python benchmarks/precision.py /path/to/film.mp4 --legacy-seek
python benchmarks/precision.py /path/to/film.mp4
python -m unittest benchmarks.precision_test
node --test benchmarks/precision.test.mjs
```
