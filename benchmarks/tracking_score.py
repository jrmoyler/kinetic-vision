"""Score sparse reference marks against raw film samples. No interpolation."""
from functools import lru_cache
from math import hypot
from pathlib import Path
from statistics import median
import json
import sys


def match(targets, positions, gate):
    """Maximum cardinality, then minimum total distance, one slot per label."""
    @lru_cache(None)
    def solve(i, used):
        if i == len(targets):
            return (0, 0, ())
        n, cost, slots = solve(i+1, used)
        best = n, cost, (None,) + slots
        if targets[i] is not None:
            x, y = targets[i][:2]
            for slot, (u, v) in sorted(positions.items()):
                distance = hypot(x-u, y-v)
                if used & (1 << slot) or distance > gate:
                    continue
                n, cost, slots = solve(i+1, used | (1 << slot))
                if (n-1, cost+distance) < best[:2]:
                    best = n-1, cost+distance, (slot,) + slots
        return best
    return solve(0, 0)[2]


def score(labels, predictions, player_gate=24, ball_gate=12):
    if labels["sha256"] != predictions["sha256"]:
        raise ValueError("Mismatched footage")
    sources = predictions["sources"]
    if len(sources) != len(predictions["ball"]) or any(
        t != row[0] or source not in {"color + context", "detector"}
        for (t, source), row in zip(sources, predictions["ball"])
    ):
        raise ValueError("Expected raw detector or color candidates only")
    width, height = labels["width"], labels["height"]
    scale = min(960 / width, 540 / height)

    def positions(rows):
        result = {}
        for t, u, v, *_ in rows:
            frame = t * labels["fps"]
            if abs(frame-round(frame)) > .001:
                raise ValueError("Off-grid scan")
            if round(frame) in result:
                raise ValueError("Duplicate detection")
            result[round(frame)] = ((9.6*u-480)/scale + width/2, (5.4*v-270)/scale + height/2)
        return result

    players = [positions(r) for r in predictions["players"]]
    ball = positions(predictions["ball"])
    counts = {key: 0 for key in ("marks", "matched", "partial", "partial_matched",
              "transitions", "switches", "ball_marks", "ball_returned", "ball_hits")}
    ball_errors = []
    prev = {}
    rows = []
    for frame, ref_ball, *targets in labels["samples"]:
        if ref_ball is not None:
            counts["ball_marks"] += 1
            if frame in ball:
                error = hypot(ball[frame][0]-ref_ball[0], ball[frame][1]-ref_ball[1])
                ball_errors.append(error)
                counts["ball_returned"] += 1
                counts["ball_hits"] += error <= ball_gate
        available = {slot: p[frame] for slot, p in enumerate(players) if frame in p}
        slots = match(targets, available, player_gate)
        rows.append([frame, *slots])
        for i, (target, slot) in enumerate(zip(targets, slots)):
            if target is None:
                continue
            counts["marks"] += 1
            partial = target[2:] == ["partial"]
            counts["partial"] += partial
            if slot is not None:
                counts["matched"] += 1
                counts["partial_matched"] += partial
                if i in prev:
                    counts["transitions"] += 1
                    counts["switches"] += prev[i] != slot
                prev[i] = slot
    return dict(counts, ball_median_px=round(median(ball_errors), 2) if ball_errors else None,
                slots_by_frame=rows)


if __name__ == "__main__":
    labels = json.loads(Path(__file__).with_name("tracking_labels.json").read_text())
    predictions = json.loads(Path(sys.argv[1]).read_text())
    print(json.dumps(score(labels, predictions)))
