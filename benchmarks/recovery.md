# Crowded-frame recovery

The [earlier partial pass](partial.md) missed people behind other players. In one crowded window the ten initial slots also included spectators while the ball handler had visible detector support. When image detections exceed capacity, the revised initialization favors foreground box scale and position and reduces the weight of provisional jersey brightness. This can hurt distant subjects. The change applies to empty slots. The same tracker still uses appearance for continued association.

Recovery accepts a weaker cluster between anchors when a nearby detection in an adjacent sample corroborates its position and height. A separate check reconsiders an abrupt low-confidence jump when an alternative observed peak is substantially closer to the last position. It preserves mapped points and discards joints belonging to a displaced detection. An optional fifth film field `partial` identifies the method. These are image detections with uncertain assignments. No interpolated locations were scored.

## Development results

Each pair compares commit 00a803f with revised Chromium scans at 5 Hz using unchanged 24 px player gates. The original [15-second film](tracking.md) contributed 26 labeled timestamps from 50 scan samples. The [additional windows](reserved.md) each contributed ten. The same AI-marked references informed the changes. None of these comparisons measures unseen accuracy.

| Window | Clear | Partial | Matched | Slot changes |
| --- | --- | --- | --- | --- |
| Original | 72 → 72 / 75 | 11 → 13 / 21 | 83 → 85 / 96 | 1/79 → 1/81 |
| Additional short | 20 → 20 / 20 | 3 → 7 / 7 | 23 → 27 / 27 | 1/20 → 1/24 |
| Additional long | 23 → 23 / 24 | 5 → 9 / 16 | 28 → 32 / 40 | 0/25 → 0/28 |

The remaining long-window errors include an airborne player where the box edge differs from the reference. Proximity to a label does not verify the person’s identity, and sparse labels do not measure precision on all returned players.

Run the following from the repository root. The first two checks rescore [stored film rows](recovery_results.json) and exercise the replacement and gap rules. The final two commands require the original authorized videos and the [benchmark environment](README.md). The saved browser runs used the player changes in isolation with the ball pipeline at 00a803f. Use only the player fields for comparison.

```sh
npm run build
python benchmarks/recovery_test.py
node --test benchmarks/recovery.test.mjs
python benchmarks/tracking_scan.py /private/short.mp4 > /tmp/predictions.json
python benchmarks/tracking_score.py /tmp/predictions.json
python benchmarks/reserved.py /private/short.mp4 /private/long.mp4
```
