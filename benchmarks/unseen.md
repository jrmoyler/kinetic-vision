# Reserved ball interval

A second interval was set aside after the original dribble at 27.8 s became a development case. The reviewer selected a single-camera close-up of a different dribble in the same 56 s edit. The ball is much larger here. The reviewer kept the interval and its labels out of the shared working tree until the revised detector was locked. This is a new temporal sample within a familiar recording, not an unseen game or an independent human labeling study.

[Numeric labels](unseen_labels.json) contain zero-based frames and approximate AI visual center marks in the original 910 × 512 image. They were recorded before either scan. The two-second interval starts at 10.2 s, with no track history, 5 Hz scans, pose and pan enabled, no calibration, and the additional flight pass off. The ball disappears below the visible play area at frame 336, which was excluded regardless of output. The scorer counts hits within 12 source pixels across all nine visible marks. This gate is about half the radius of the ball in the close-up. Median pixel error includes all returned candidates at labeled times, even those outside the gate. Each position comes from the same dribble, so independent-sample statistics would be misleading.

Use an [authorized local copy](LICENSES.md) of the film. The runner and [scoring implementation](tracking_score.py) are shared with the original private interval. After building the project and setting up the [benchmark environment](README.md), run the following commands from the repository root.

```sh
python benchmarks/unseen.py /path/to/film.mp4
# Optional comparison with a separate build of revision 81746e9
python benchmarks/unseen.py /path/to/film.mp4 --dist /path/to/original/dist
# Verify saved reports without the film
python -m unittest benchmarks.unseen_test
```

| Build | Hits / marked frames | Returns on marked frames | Median error on returns |
| --- | ---: | ---: | ---: |
| [Original](unseen_baseline.json) | 0 / 9 | 4 / 9 | 291.29 px |
| [Revised](unseen_revised.json) | 5 / 9 | 9 / 9 | 10.89 px |

Five of the nine marks were localized within tolerance. Four returned candidates were still outside tolerance. The medians describe different sets of returned candidates, so the hit counts are the more direct comparison. Neither result establishes whole-game performance. If this interval is subsequently used to tune the algorithm, reserve another independent test.
