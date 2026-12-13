"""Rescore the pocket pass and guard disjointness from the previous film marks."""
import json
from pathlib import Path
import unittest

if __package__:
    from .final import evaluate, reference
else:
    from final import evaluate, reference

HERE = Path(__file__).parent


class PocketPass(unittest.TestCase):
    def test_final_report(self):
        report = json.loads((HERE / "final_results.json").read_text())
        self.assertEqual(evaluate(report["detections"]), report["metrics"])
        self.assertEqual(report["metrics"]["marks"], 9)
        self.assertEqual([r["target"] for r in report["alignment"]],
                         [n for n, _ in reference()["samples"]])

    def test_revised_transfer(self):
        report = json.loads((HERE / "final_revised.json").read_text())
        self.assertEqual(evaluate(report["detections"]), report["metrics"])
        self.assertEqual(report["metrics"]["hits"], 9)
        self.assertTrue(report["detections"]["priorityFrames"])

    def test_separate_windows(self):
        ref = reference()
        samples = ref["samples"]
        self.assertEqual([n for n, _ in samples], list(range(396, 456, 6)))
        for name in ("fresh", "unseen", "holdout", "reserved"):
            older = json.loads((HERE / f"{name}_labels.json").read_text())
            if name == "reserved":
                older = older["long"]
            self.assertEqual(ref["sha256"], older["sha256"])
            start = older["samples"][0][0]
            self.assertGreaterEqual(abs(start - samples[0][0]), 2*ref["fps"])


if __name__ == "__main__":
    unittest.main()
