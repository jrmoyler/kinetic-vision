# Reassociation after detection gaps

In the [TrackID3x3 Indoor replay](trackid.md), full-sequence assignments rose from 22,013 to 22,602 out of 22,602 known boxes. Switches fell from 52 in 21,761 matched transitions to 36 in 22,350. This comparison uses externally annotated, unit-confidence rectangles with no pixel, jersey, team, pose or court-position evidence. It measures slot assignment under controlled conditions. An actual camera can miss players, supply inaccurate rectangles and introduce spectators.

Three changes address different sources of lost identity.

- Strong detections (score at least 0.65) can be as small as just over 7% of image height. This lets distant players return below the old 9.5% threshold. Weaker detections retain the old threshold. Run the detector on a new recording before drawing conclusions about false positives.
- A recently observed track with low matching cost gets preference over stale competitors at that particular detection. The global assignment can still choose a returning track. The system never writes positions during missing intervals.

- On footage with an appearance history, a candidate close to the predicted position within 0.32 seconds receives a modest continuity bonus. This reduced unnecessary reassignment in the [private sequence](ball.md). The anonymous-box benchmark lacks appearance inputs and does not exercise this bonus.

## Immediate return to the previous slot

| Missing interval | Hidden players | Original same / eligible | Revised same / eligible | Trials |
| --- | --- | ---: | ---: | ---: |
| 0.5 s | One | 230 / 242 | 250 / 252 | 252 |
| 1.2 s | One | 203 / 242 | 247 / 252 | 252 |
| 2.5 s | One | 198 / 232 | 235 / 240 | 240 |
| 2.5 s | Two | 175 / 232 | 189 / 240 | 240 |
| 4 s | One | 180 / 230 | 233 / 234 | 234 |
| 4 s | Two | 148 / 230 | 170 / 234 | 234 |

For the longer intervals, center the missing block in each 10 Hz clip with at least one frame on both sides. Withhold the target alone or also the nearest player by bottom-center image distance at the pre-gap sample. Score only the target on its first sample back. An assigned slot immediately before the gap determines eligibility. Missing return assignments count as failures. The [counts](occlusion_results.json) include how often another player occupied the target slot during a gap.

One missing player among six known boxes creates a favorable elimination problem. Removing two nearby people for four seconds still yielded **64 wrong returns in 234 trials**. Identity is provisional. Inspect the film after contact, long gaps or camera cuts. Longer masks use a different subset of clips and start times. Windows within a clip are correlated. Development used the Indoor clips and single-player masks. The paired mask is an additional stress test on those same clips.

## Repeat

Follow the [checkout and build instructions](trackid.md) for the pinned CC BY 4.0 data by Kazuhiro Yamada et al. The original comparison is commit 81746e9. Reuse the new mask script with that revision's tracking code to measure the original long gaps.

```sh
node --test benchmarks/trackid.test.mjs benchmarks/occlusion.test.mjs
node benchmarks/trackid.mjs ../TrackID3x3
node benchmarks/occlusion.mjs ../TrackID3x3
prior=$(mktemp -d)
mkdir -p "$prior/benchmarks" "$prior/dist"
git show 81746e9:auto.js > "$prior/auto.js"
cp dist/motion.min.js "$prior/dist/"
cp benchmarks/trackid.mjs benchmarks/occlusion.mjs "$prior/benchmarks/"
node "$prior/benchmarks/trackid.mjs" ../TrackID3x3
node "$prior/benchmarks/occlusion.mjs" ../TrackID3x3
```
