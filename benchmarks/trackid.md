# Basketball identity association with oracle boxes

This test isolates the production `associate` function in `auto.js`. It uses the [TrackID3x3 Indoor](https://github.com/open-starlab/TrackID3x3/tree/9822a3dde59fc80fbb5eaacd443e79e8b059d94e/ground_truth/Indoor/MOT) annotations by Kazuhiro Yamada et al. under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [licensing and credits](LICENSES.md). The dataset stays outside this repository. No third-party tracking or jersey pipeline runs.

From the application root with Node 20 or later, use an unused external checkout directory.

```sh
git clone https://github.com/open-starlab/TrackID3x3.git ../TrackID3x3
git -C ../TrackID3x3 checkout --detach 9822a3dde59fc80fbb5eaacd443e79e8b059d94e
npm ci
npm run build
node --test benchmarks/trackid.test.mjs
node benchmarks/trackid.mjs ../TrackID3x3
```

The runner checks a SHA-256 digest over the sorted Indoor MOT filenames, each followed by a zero byte and its LF-normalized contents. The pinned files contain 7,534 frames across 42 clips, three more frames than [Table 2](https://arxiv.org/html/2503.18282v2). The analysis uses the files as published. Every other frame starting with frame one is replayed at 10 Hz, assuming 20 Hz throughout from the published Indoor pose file metadata.

The scorer transforms 1280 × 720 rectangles into normalized bottom centers and extents, sorts by geometry and supplies six neutral identical slots, constant luminance and unit confidence. IDs never enter the tracker. The benchmark uses no camera, pose, team or appearance evidence. Each assigned rectangle is matched back to the label by its exact geometry. The production height filter and unmatched options remain active. Slots reset at clip boundaries.

## Results

[Machine-readable measured results](trackid_results.json)

There were **52 slot switches over 21,761 matched transitions**. Of 22,602 supplied rectangles, 22,013 received an assignment. A transition compares successive assignments for the same labeled player, including across periods with no assignment. A swap of two players counts twice.

For each clip and each of its six players separately, withhold that player's boxes for a centered interval and leave every other player's boxes available. The table shows whether the same slot was assigned on the very first sample after the interval. Missing post-gap assignments count as failures. Ten trials per condition lacked a pre-gap assignment and are excluded from the rate.

| Hidden samples | Trials | Assigned immediately before | Assigned on return among eligible | Same slot among eligible |
| --- | ---: | ---: | ---: | ---: |
| 5 (0.5 s) | 252 | 242 | 235 | 230 / 242 (95.0%) |
| 12 (1.2 s) | 252 | 242 | 232 | 203 / 242 (83.9%) |

These simulated detection gaps test assignment on annotated basketball motion. They do not measure actual occlusion visibility, full-game identity accuracy, ten-player roster behavior, ball tracking or detector recall. A return to the same slot can preserve a previous mistake. The repeated trials share clips and are correlated.
