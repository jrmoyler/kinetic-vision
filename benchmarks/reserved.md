# Two additional film windows

A single AI reviewer selected one crowded possession and one jump shot by viewing the private films, then marked source frames on a pixel grid before running either tracker on these windows. The labels were withheld from the implementation team until the candidate was frozen. See [rights](LICENSES.md). Only sparse numeric marks and detector outputs are included.

The 15-second edit contributes frames 375–429 and the 56-second edit contributes 942–996. Each window supplies ten consecutive 5 Hz samples from a fresh two-second scan. They do not overlap the earlier [tracking](tracking.md), [holdout](holdout.md) or [unseen](unseen.md) labels. These are new times in the same edited games. Repeated images during a freeze count as distinct timestamps and are correlated. After disclosure these samples become regression cases.

Each row in [reserved_labels.json](reserved_labels.json) contains the zero-based frame, ball center, and approximate lower-box centers of players in the specified jersey order. Partial marks denote visible obstruction by players or graphics. Null excludes ambiguous locations, including the first five long-clip ball positions and feet lost behind the lower banner. Broadcast highlights can help localization by a reviewer and confuse detection. No second reviewer verified the marks.

## Measured results

| Scan | Players ≤24 px | Partial subset ≤24 px | Slot changes / transitions | Ball returns / labels | Ball ≤12 px / labels | Median ball error on returns |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Short baseline | 23/27 | 3/7 | 1/20 | 10/10 | 0/10 | 153.78 px |
| Short candidate | 23/27 | 3/7 | 1/20 | 8/10 | 0/10 | 53.01 px |
| Long baseline | 25/40 | 4/16 | 0/22 | 4/5 | 0/5 | 195.90 px |
| Long candidate | 28/40 | 5/16 | 0/25 | 4/5 | 0/5 | 200.20 px |

**All 15 ball marks were missed in both runs.** The lower median on the jump shot compares different sets of returns. The long-clip median worsened. Removing supplementary detections tagged `partial` from candidate outputs leaves all scores unchanged. This tag describes detector evidence, independently of the reviewer's obstruction marks.

The [frame audit](precision.py) compares actual detector inputs with the intended source frame and its two immediate neighbors using mean absolute pixel error. All 10 short baseline frames and 5 of 10 long baseline frames matched their intended index most closely. At 948, 954, 966, 984 and 996 the baseline was closest to the previous image. All 20 candidate inputs were closest to the intended image. Scores use requested timestamps throughout. The extra three player matches occurred at 948 and 996, both affected by the seek correction, so this comparison cannot isolate association quality.

The harness uses [the existing browser protocol](holdout.py) with pose and pan enabled, flight disabled and no calibration. Only raw detections enter the [scorer](tracking_score.py). Each player label gets at most one distinct nearby slot. Transitions compare successive matched slots for the same jersey, even across gaps. For example, the long baseline missed red 5 at every timestamp, so its zero slot changes give no evidence of retention for the ball handler. An unrelated nearby player can also count as a match. Neither physical 3D accuracy nor whole-game performance follows from these counts.

## Reproduce

Use the project root and [benchmark environment](README.md). The first command verifies the frozen digest and recomputes both reports without media. For a fresh scan, build the site and provide the original, hash-matched private edits in order. To repeat the baseline use the same runner with `--dist` pointing at a separate production build of `441dab8`.

```sh
python benchmarks/reserved_test.py
npm run build
python benchmarks/reserved.py /private/short.mp4 /private/long.mp4 > /tmp/replay.json
```

The saved [baseline](reserved_baseline.json) and [candidate](reserved_results.json) include browser versions, all sampled raw positions, ball provenance, assignments and summary counts. Optional `CHROMIUM_PATH` selects the browser executable.

## After disclosure

These windows became development examples. The optional Studio control **Prioritize jump shots and fast passes** checks circular color contrast at several radii, then requires a sustained rise and coherent image velocity. It uses the scan start as its time origin to align 15 Hz observations with 5 Hz samples. Compatible disc observations take precedence over simultaneous ordinary candidates. No inferred apex or intervening position enters the detection list. A highlighted ball, cuts, repeated frames, changes of scale and camera motion can affect the result.

The [Chromium replay](shot_results.json) starts with the same saved raw candidates and adds the 15 Hz flight pass. Ordinary flight yielded 0/10 and 0/5 hits. Priority yielded 5/10 and 5/5. All comparisons require the exact labeled time and the same 12 px source-image tolerance. Four wrong returns and one absence remain in the first window. This replay isolates the additional pass. Keep it separate from the blind test. Rerun with the original authorized clips.

```sh
npm run build:review
python benchmarks/shot_check.py /private/short.mp4 /private/long.mp4
```

The separate **Correct ball** mode replaces bad automatic tags between manual anchors up to 0.45 seconds apart. The [offline test](corrections.test.mjs) simulates perfect clicks on alternating visible marks plus the last mark, without the shot pass. Six short-clip and three long-clip marks serve as inputs. The interpolated display meets tolerance on 2/4 and 1/2 remaining timestamps. No anchor contributes to that score. Only clicked positions are saved as manual observations.

## Extended priority pass

The [new replay](shot_extended.json) retains all coordinates and methods, including the earlier primary detections supplied to the flight pass where they survive. It scored 10/10 and 5/5 on the two development windows, with a maximum labeled error of 9.899 px. The 15 Hz pass extends supported arcs in both directions using circular color and contrast observations. A descending section must be visible. Unobserved frames remain absent. Bright broadcast outlines provide a strong cue in the short window. Neither performance on unedited footage nor a general success rate can be inferred. The [offline test](shot_test.py) recalculates every distance. Use the same browser command above for a fresh run.
