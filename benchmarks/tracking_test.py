"""Run with python benchmarks/tracking_test.py. No browser required."""
import json
from pathlib import Path
import unittest

if __package__:
    from .tracking_score import match, score
else:
    from tracking_score import match, score


class TrackingTest(unittest.TestCase):
    def test_exclusive_and_maximum_cardinality(self):
        self.assertEqual(match([[0, 0], [2, 0]], {0: (2, 0)}, 3), (None, 0))
        self.assertEqual(match([[0, 0], [2, 0]], {0: (1, 0), 1: (-2, 0)}, 2), (1, 0))

    def test_unavailable_targets_and_gaps(self):
        labels = dict(width=960, height=540, fps=5, sha256="x",
                      samples=[[0, [0, 0], [480, 270]], [1, None, None],
                               [2, [480, 270], [480, 270, "partial"]]])
        predictions = dict(sha256="x", players=[[[0, 50, 50]], [[.4, 50, 50]]],
                           ball=[[.2, 50, 50], [.4, 50, 50]],
                           sources=[[.2, "detector"], [.4, "detector"]])
        report = score(labels, predictions)
        self.assertEqual(report["switches"], 1)
        self.assertEqual(report["ball_marks"], 2)
        self.assertEqual(report["ball_hits"], 1)
        self.assertEqual(report["ball_returned"], 1)
        self.assertEqual(report["partial_matched"], 1)
        predictions["sources"][1][1] = "flight"
        with self.assertRaises(ValueError):
            score(labels, predictions)
        predictions["sources"][1][1] = "detector"
        predictions["sha256"] = "y"
        with self.assertRaises(ValueError):
            score(labels, predictions)

    def test_revised_scan(self):
        base = Path(__file__).parent
        labels = json.loads((base / "tracking_labels.json").read_text())
        outputs = json.loads((base / "ball_predictions.json").read_text())
        report = score(labels, outputs)
        self.assertEqual(report["matched"], 79)
        self.assertEqual(report["partial_matched"], 7)
        self.assertEqual(report["switches"], 1)
        self.assertEqual(report["ball_hits"], 13)
        self.assertEqual(report["ball_median_px"], 2.7)

    def test_recorded_run(self):
        base = Path(__file__).parent
        labels = json.loads((base / "tracking_labels.json").read_text())
        outputs = json.loads((base / "tracking_predictions.json").read_text())
        report = score(labels, outputs)
        del report["slots_by_frame"]
        self.assertEqual(report, dict(marks=96, matched=79, partial=21, partial_matched=7,
                                     transitions=75, switches=2, ball_marks=18, ball_returned=16,
                                     ball_hits=1, ball_median_px=148.71))


if __name__ == "__main__":
    unittest.main()
