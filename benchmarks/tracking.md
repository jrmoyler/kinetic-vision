# Sparse film check

The user-supplied 15-second edited basketball clip contains inset graphics, freeze frames, highlights and multiple players crossing. This is a private stress case. See [rights and intended use](LICENSES.md). No audio, video, faces, screen captures or copied names are included.

## Measured results

At 26 selected timestamps spanning 0–6.8 s, Kinetic Vision frequently lost players behind screens. The ball tracker followed unrelated warm-colored features, including the center-court graphic. Every returned ball sample at these timestamps came from the color and context heuristic. Even scores near 1 were unreliable.

| Quantity | Result |
| --- | ---: |
| Player marks matched within 24 source pixels | 79 / 96 |
| Clearer marks matched | 72 / 75 |
| Partially obscured marks matched | 7 / 21 |
| Same slot on successive matches of a player | 73 / 75 |
| Slot changes, including after gaps | 2 |
| Ball candidates at marked times | 16 / 18 |
| Ball within 12 source pixels, missing counted as failures | 1 / 18 |
| Median center error among returned candidates, including misses outside the gate | 148.71 px |

The handler switched from zero-based slot 1 to 2 at frame 102. The screener last matched slot 2 at frame 90 and reappeared in slot 5 at frame 180. These are associations inferred from proximity. A nearby bystander can be falsely matched. Gaps can hide further switches. The retention denominator excludes missing matches, so read it alongside the coverage counts above.

## Reproduce

From the project root, rescore the recorded raw output subset without a browser or film.

```sh
python benchmarks/tracking_score.py benchmarks/tracking_predictions.json
python -m unittest benchmarks.tracking_test
```

To repeat inference, use an authorized local copy of the exact 910 × 512, 30 fps MP4. The scanner checks its SHA-256 against the labels. Use Python Playwright with an H.264-capable Chrome binary. Keep output and media outside the repository.

```sh
npm ci
npm run build
python -m pip install playwright==1.62.0
CHROMIUM_PATH=/path/to/chrome python benchmarks/tracking_scan.py /path/to/clip.mp4 > /tmp/scan.json
python benchmarks/tracking_score.py /tmp/scan.json
```

Recorded on the merged 18afa07 tracker, Linux x86-64, Chrome Headless Shell 148.0.7778.97, single-threaded ONNX Runtime Web. The 10-second cold scan ran for 46.927 s under concurrent load. Chromium 158.0.8127.0 returned the same detections in another run. Timing is descriptive only. The saved JSON retains raw slot rows and ball sources at sampled timestamps only. The runner returns all 50 scan steps where available.

## Measurement choices

- A single AI reviewer visually inspected decoded frames on a pixel grid before running the tracker. Labels are approximate, independent of Kinetic Vision predictions and unaudited by a second annotator. The existing film graphics may influence visual marking. Sample at 5 Hz, skipping redundant portions of tactical pauses. Each sample in `tracking_labels.json` contains the zero-based source frame, ball center, then four player lower-box centers in fixed role order. The optional third player field flags visible overlap or obstruction. Null skips an ambiguous or unseen target. No position is inferred for a hidden player.
- Run production `scan()` with pose and camera following on, full foot range, no calibration and no separate flight pass. Use only raw `f` detections from the ten player slots and the ball slot. Reject flight samples. Undo stage padding and map percentages back to source pixels. No interpolation, synthetic motion, map coordinates or predicted paths enter the comparison.
- Match each frame independently, maximizing the count within the 24 px gate, then minimizing total Euclidean distance with one slot per mark. The gates allow coarse player foot marking and roughly one ball radius of error. Compare each matched slot with the preceding match of the same role, even across a gap. Evaluate the single ball candidate at its exact labeled time.
- Only four players and selected visible ball locations are annotated. This cannot establish whole-game precision, continuous identity, ball performance on raw games, physical depth or a population estimate. The public TrackID3x3 experiment separately tests association with known boxes.

## Public ball check

Use the same [TrackID3x3 checkout](trackid.md) as the association test. Source is Kazuhiro Yamada et al., [Outdoor.gif](https://github.com/open-starlab/TrackID3x3/blob/9822a3dde59fc80fbb5eaacd443e79e8b059d94e/videos/gif/Outdoor.gif) from the TrackID3x3 project. See [publisher terms](LICENSES.md) and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The original remains external. This test adds approximate ball-center annotations from visual inspection of one bounce pass at 800 × 450 px, zero-based frames 31–49. These are new AI-reviewed image marks, independent of the tracker. They are not official annotations or measured physical positions. Each row contains frame index, GIF time in seconds, x and y.

```sh
node benchmarks/tracking_pass.mjs
node --test benchmarks/tracking_pass.test.mjs
# Optional detection rerun after npm run build. Requires FFmpeg with libvpx-vp9.
python -m pip install Pillow playwright==1.62.0
CHROMIUM_PATH=/path/to/chrome python benchmarks/tracking_pass.py ../TrackID3x3/videos/gif/Outdoor.gif
```

[End-to-end detection](tracking_pass_results.json) returned **0 of 12** ball centers at labeled scan times on Chrome Headless Shell 148.0.7778.97. With no returned candidates, median error is undefined. The runner verifies the GIF digest, selects the latest frame at or before each 100 ms tick, and encodes 34 frames locally as VP9 with YUV 4:2:0 chroma subsampling. It runs the production scanner at 10 Hz with pose and pan enabled, no calibration and flight off. The scored source indices are 32, 33, 35, 36, 38, 40, 41, 43, 44, 46, 48 and 49. The colored boxes, small light-colored ball and palette compression limit generalization.

**Prediction with known inputs** uses only the two preceding marked positions as history for production `predictBall` in a fixed camera, then withholds all subsequent points through the scored frame. This isolated experiment measures the motion prior even when the detector fails. A stationary baseline repeats the latest known mark. Horizons are in GIF frames, about 62.5 ms each. Windows overlap.

| Frames ahead | Returned / targets | Median prediction error | Holding last point |
| --- | ---: | ---: | ---: |
| 1 | 17 / 17 | 3.95 px | 10.05 px |
| 3 | 15 / 15 | 21.27 px | 30.89 px |
| 6 | 12 / 12 | 52.86 px | 59.02 px |

## Excluded ball records

The bundled SkillCorner data has zero detected balls among 501 rows. Across the [ten source games](https://github.com/SkillCorner/opendata-basketball/tree/4bbed2e35e8fdd2cf083e8c8b280b3e5381a2c66) all 829,704 nonempty ball records have `isDetected=0.0`. The [data dictionary](https://github.com/SkillCorner/opendata-basketball/blob/4bbed2e35e8fdd2cf083e8c8b280b3e5381a2c66/docs/data_dictionary/tracking_data.md) calls these extrapolations. None enter the reference sets. Recheck with Git LFS installed.

```sh
git clone https://github.com/SkillCorner/opendata-basketball.git ../opendata-basketball
git -C ../opendata-basketball checkout --detach 4bbed2e35e8fdd2cf083e8c8b280b3e5381a2c66
git -C ../opendata-basketball lfs pull -I 'data/matches/*/*.gz'
python benchmarks/tracking_audit.py ../opendata-basketball
```
