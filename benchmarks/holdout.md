# Second edited-film ball check

The independent reviewer selected a two-second dribble in the 56 s edit. Its continuous full-width view avoids the preceding split-screen, in which the same ball appears twice. This interval differs from the pan evaluated for court calibration. The team used the 15 s edit and the public pass for ball detection development. The reviewer marked the new interval without looking at the revised detector or either scan output. These are approximate AI visual labels, not publisher measurements. No human verification was performed.

Each [sample](holdout_labels.json) is a zero-based frame index and a ball center in 910 × 512 source pixels. The clip is 30 Hz. Frames 870 and 888 have no unambiguous center and are excluded, even if the tracker returned a candidate. The scan starts at 27.8 s with no prior tracker history and takes ten samples at 5 Hz. Pose and camera following are on, flight is off, and there is no court calibration. The [shared scorer](tracking_score.py) uses raw film candidate centers, a 12 px hit radius and median Euclidean error conditional on a return. A missed candidate counts as a failed hit. All ten samples are from the same sequence and are strongly correlated.

Use a local, authorized copy of the matching film. See [usage limitations](LICENSES.md). No media ships with this test.

```sh
# From the application root, after installing benchmark dependencies and an H.264-capable browser
npm ci && npm run build
python benchmarks/holdout.py /path/to/film.mp4
# Optional comparison using a separate build of the original PR #2 revision 81746e9
python benchmarks/holdout.py /path/to/film.mp4 --dist /path/to/original/dist
# Rescore the saved numeric reports without the recording
python -m unittest benchmarks.holdout_test
```

| Build | Hits / marked frames | Returns on marked frames | Median error on returns |
| --- | ---: | ---: | ---: |
| [Original](holdout_baseline.json) | 0 / 8 | 7 / 8 | 193.77 px |
| [First revision](holdout_revised.json) | 0 / 8 | 8 / 8 | 214.91 px |
| [Final](holdout_final.json) | 7 / 8 | 7 / 8 | 0.84 px |

**Development case.** The first revision followed a moving distractor. Inspection showed that the dark brown ball and light wood shared a warm hue. We added a second circular contrast test using a darker interior and multiple bright outer samples. That change used this interval, so its final score no longer represents unseen data. The previously unsuccessful result is retained above. See the [separate evaluation](unseen.md).
