"""Check the dribble alignment evidence and rescore both saved scans offline."""
import json
from pathlib import Path
import unittest

if __package__:
    from .tracking_score import score
else:
    from tracking_score import score

HERE = Path(__file__).parent


class PrecisionTest(unittest.TestCase):
    def test_alignment_and_raw_hits(self):
        labels = json.loads((HERE / 'unseen_labels.json').read_text())
        for mode, expected_offsets, expected_hits in (
            ("legacy", [312, 324, 342, 354], 8),
            ("aligned", [], 9),
        ):
            with self.subTest(mode=mode):
                run = json.loads((HERE / f"precision_{mode}.json").read_text())
                self.assertEqual(run["legacy_seek"], mode == "legacy")
                rows = run["alignment"]
                self.assertEqual([r["target"] for r in rows], [n for n, _ in labels["samples"]])
                for row in rows:
                    mae = row["mae"]
                    self.assertEqual(len(mae), 3)
                    self.assertEqual(row["closest"], row["target"]-1+mae.index(min(mae)))
                self.assertEqual([r["target"] for r in rows if r["closest"] != r["target"]],
                                 expected_offsets)
                metrics = score(labels, run["predictions"])
                self.assertEqual(metrics["ball_hits"], expected_hits)
                self.assertEqual(metrics["ball_returned"], 9)
                for key in ("ball_hits", "ball_returned", "ball_marks", "ball_median_px"):
                    self.assertEqual(metrics[key], run[key])


if __name__ == "__main__":
    unittest.main()
