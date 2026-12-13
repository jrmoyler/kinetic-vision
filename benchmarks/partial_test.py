"""Ablate only the recovered player samples from a single browser run."""
import json
from pathlib import Path
import unittest

if __package__:
    from .tracking_score import score
else:
    from tracking_score import score

HERE = Path(__file__).resolve().parent


class PartialRecovery(unittest.TestCase):
    def test_same_scan_ablation(self):
        labels = json.loads((HERE / "tracking_labels.json").read_text())
        scan = json.loads((HERE / "partial_predictions.json").read_text())
        primary = [[r for r in rows if len(r) == 4] for rows in scan["players"]]
        recovered = [r for rows in scan["players"] for r in rows if len(r) > 4]
        self.assertEqual(len(recovered), 7)
        self.assertTrue(all(r[4] == "partial" for r in recovered))
        for rows, partial, transitions in [(primary, 7, 75), (scan["players"], 11, 79)]:
            s = score(labels, dict(scan, players=rows))
            self.assertEqual(s["partial_matched"], partial)
            self.assertEqual(s["matched"] - partial, 72)
            self.assertEqual((s["switches"], s["transitions"]), (1, transitions))


if __name__ == "__main__":
    unittest.main()
