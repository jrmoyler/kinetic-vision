# Ball candidate selection

The previous tracker could discard the ball before using context. It retained one warm object per radius and applied a red threshold to detector boxes. This lost small yellow balls and frequently selected a bright graphic. The new browser scan keeps multiple local peaks on nine radii from 3 to 15 pixels at the 640 × 360 processing resolution. It combines orange and yellow circular support, detector agreement, image change, player scale, hand proximity and face exclusion. A second mask rewards a dark, warm interior bounded by a brighter outer ring to distinguish leather from a similarly colored wood court. Its rank is a heuristic. Neither the detector score nor the color response is a calibrated probability.

Each frame contributes up to 12 distinct candidates and an explicit missing state. Dynamic programming ranks sequences using camera-compensated prediction, size consistency and motion. Paths ending at the same candidate collapse to a single hypothesis. Selection happens when the scan finishes, including when a user stops a scan early. The scan retains one prior pixel buffer and numerical path history. It never exports that buffer. A candidate on a future frame can change an earlier choice.

A prediction only affects association. No position is exported for a missing observation. Accepted film samples keep the original detector or color provenance. A mapped candidate is still a floor projection. This process does not measure ball elevation, possession or a made basket. The optional later flight pass remains separate and is disabled in the checks below.

## Evaluation

The [original report](tracking.md) describes source licensing, visual labels, frame selection and thresholds. Both examples informed development. The numbers measure regression behavior on these examples. The [dark ball dribble](holdout.md) informed the added luminance mask after the first tracker followed a distractor. The [reserved interval](unseen.md) played no role in fitting the ball rank. The labels are sparse AI-reviewed points, with no measure of false positives at unmarked times. Median center errors include every returned candidate at marked times, even outside the 12 source pixel hit radius. Missing estimates reduce the hit rate and have no distance.

| Scan | Original hits | Revised hits | Original returns | Revised returns | Median error before / after |
|---|---:|---:|---:|---:|---:|
| [Public TrackID3x3 pass](ball_public.json), 10 Hz | 0/12 | 10/12 | 0 | 10 | undefined / 0.93 px |
| [Private edit](ball_predictions.json), 5 Hz | 1/18 | 13/18 | 16 | 18 | 148.71 / 2.70 px |

Chrome Headless Shell 148.0.7778.97 ran both checks. All returned private-film ball samples at annotated times came from color and context. The same scan matched 79/96 player marks, including 7/21 partially obscured marks. The first revision increased slot switches from two to three. After a continuity adjustment the final scan had one switch over 75 matched transitions. The screener returned in slot 3 after previously occupying slot 2. This example informed the adjustment. Use the player coverage and switch counts together when reviewing the separate [controlled assignment test](occlusion.md).

## Reproduction

From the project root after the [benchmark setup](README.md), run the synthetic checks and rescore both private-film numeric snapshots without footage.

```sh
node --test benchmarks/ball.test.mjs
python benchmarks/tracking_score.py benchmarks/tracking_predictions.json
python benchmarks/tracking_score.py benchmarks/ball_predictions.json
```

For a full browser rerun follow the [public pass](tracking.md#public-ball-check) and [private scan](tracking.md#reproduce) commands. Compare the resulting scores, as raw scan output includes unmarked times omitted from the saved snapshot. The public pass is a single colored, compressed GIF segment. The private clip includes broadcast overlays, editing and freezes. Fast cuts, tiny or covered balls, unusual colors, similar clothing, spectators and graphics can still break candidate selection. A larger untouched evaluation on unedited raw games with verified dense labels is needed for an accuracy claim.
