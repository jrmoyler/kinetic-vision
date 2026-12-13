# Pocket pass after detector freeze

The [final scan](final_results.json) returned a ball candidate at eight of nine visible marks. **Four of nine were within 12 source pixels.** The median error over eight returns was 111.735 px. The first four visible marks missed by 218–424 px after rounding. At frame 432 the tracker returned nothing. The remaining four errors were under six pixels. All returns were color and context detections. Jump-shot priority produced no path. The image audit matched all ten primary samples most closely to the intended frames.

A reviewer selected a pocket pass from the [private 56-second edit](LICENSES.md) after the production build was frozen. One AI reviewer marked approximate source centers on a pixel grid before inference. No detector output informed the [reference file](final_labels.json). The scan spans frames 396 through 450 at 5 Hz and shares no timestamps with previous labeled ball scans. It continues a previously sampled possession in the same game. The opening pause repeats substantially the same image at frames 396 and 402, with a drawn pass cue. Frame 426 is excluded because the defender blocks the ball. Temporal correlation, broadcast overlays and a single reviewer limit interpretation.

The [runner](final.py) reuses the [pass fake protocol](fresh.md), changing only the reference and start time. Scores use candidate positions exactly at requested timestamps, never interpolated estimates. The benchmark stays separate from development scores. The saved report includes build hashes. Install the [benchmark dependencies](README.md) first. The offline tests require no footage. The browser rerun requires authorized access to the matching edit.

```sh
python benchmarks/final_test.py
npm run build
python benchmarks/final.py /private/long.mp4
```

## Development follow-up

After disclosure the optional priority pass gained a separate test for fast transfers. A large foreground disc must have a sufficiently warm interior, a contrasting surround and at least four consecutive observations moving coherently across the frame. A short reverse search follows the ball back toward a stationary holder. No generated points enter this path. Frame 426 remains excluded.

The [revised production scan](final_revised.json) matched 9/9 at a median of 2.923 px. The earlier 4/9 score above records the blind outcome. The same footage informed the implementation. This check cannot validate possession, release, assist or scoring events. The current browser command reruns the development version. Both saved runs can be rescored offline.
