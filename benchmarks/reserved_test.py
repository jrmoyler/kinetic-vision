"""Verify frozen annotations and recompute all film results offline."""
import hashlib
import json
from pathlib import Path
import unittest

if __package__:
    from .tracking_score import score
else:
    from tracking_score import score

HERE = Path(__file__).parent
RAW = (HERE / "reserved_labels.json").read_bytes()
LABELS = json.loads(RAW)


class ReservedTest(unittest.TestCase):
    def test_frozen_annotations(self):
        self.assertEqual(hashlib.sha256(RAW).hexdigest(),
                         "d0247d2efd9fa8df58994ca406280cddd4ed296c052371b799adf379d3243bf7")
        for name, start in (("short", 375), ("long", 942)):
            labels = LABELS[name]
            frames = [row[0] for row in labels["samples"]]
            self.assertEqual(frames, list(range(start, start + 60, 6)))
            for row in labels["samples"]:
                self.assertEqual(len(row), 2 + len(labels["players"]))
                for mark in row[1:]:
                    if mark is not None:
                        x, y, *tags = mark
                        self.assertTrue(0 <= x < labels["width"] and 0 <= y < labels["height"])
                        self.assertIn(tags, ([], ["partial"]))
            for prior in ("tracking", "holdout", "unseen"):
                saved = json.loads((HERE / f"{prior}_labels.json").read_text())
                if saved["sha256"] == labels["sha256"]:
                    self.assertTrue(set(frames).isdisjoint(row[0] for row in saved["samples"]))

    def test_raw_reports(self):
        for run in ("baseline", "results"):
            report = json.loads((HERE / f"reserved_{run}.json").read_text())
            for name, labels in LABELS.items():
                with self.subTest(run=run, film=name):
                    raw = report[name]["predictions"]
                    frames = {row[0] for row in labels["samples"]}
                    alignment = report[name]["alignment"]
                    self.assertEqual([row["target"] for row in alignment], sorted(frames))
                    for row in alignment:
                        offset = row["mae"].index(min(row["mae"])) - 1
                        self.assertEqual(row["target"] + offset, row["closest"])
                        if run == "results":
                            self.assertEqual(offset, 0)
                    self.assertEqual(len(raw["players"]), 10)
                    for track in [raw["ball"], *raw["players"]]:
                        for t, *_ in track:
                            self.assertIn(round(t * labels["fps"]), frames)
                    self.assertEqual(score(labels, raw), report[name]["metrics"])
                    primary = []
                    for track in raw["players"]:
                        for row in track:
                            self.assertIn(row[4:], ([], ["partial"]))
                        primary.append([row for row in track if len(row) == 4])
                    self.assertEqual(score(labels, dict(raw, players=primary)), report[name]["primary_only"])


if __name__ == "__main__":
    unittest.main()
