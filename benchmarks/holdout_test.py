"""Validate sampling and rescore the private benchmark without video."""
import json
from pathlib import Path
import unittest

if __package__:
    from .tracking_score import score
else:
    from tracking_score import score

HERE = Path(__file__).parent
LABELS = json.loads((HERE / "holdout_labels.json").read_text())


class HoldoutTest(unittest.TestCase):
    def test_grid_and_visibility(self):
        frames = [n for n, _ in LABELS["samples"]]
        self.assertEqual(frames, list(range(834, 894, 6)))
        self.assertEqual([n for n, mark in LABELS["samples"] if mark is None], [870, 888])

    def test_numeric_reports(self):
        for run in ("baseline", "revised", "final"):
            with self.subTest(run=run):
                result = json.loads((HERE / f"holdout_{run}.json").read_text())
                checks = score(LABELS, result["predictions"])
                for key in ("ball_hits", "ball_returned", "ball_marks", "ball_median_px"):
                    self.assertEqual(checks[key], result[key])


if __name__ == "__main__":
    unittest.main()
