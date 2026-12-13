"""Rescore observed film positions after crowded-frame recovery."""
import json
from pathlib import Path
import unittest

if __package__:
    from .tracking_score import score
else:
    from tracking_score import score

HERE = Path(__file__).resolve().parent


class Recovery(unittest.TestCase):
    def test_film_positions(self):
        evidence = json.loads((HERE / "recovery_results.json").read_text())
        labels = json.loads((HERE / "reserved_labels.json").read_text())
        labels["first"] = json.loads((HERE / "tracking_labels.json").read_text())
        for name, expected in (("first", (85, 13, 81, 1)),
                               ("short", (27, 7, 24, 1)),
                               ("long", (32, 9, 28, 0))):
            with self.subTest(name=name):
                shots = evidence[name]
                for rows in shots["players"]:
                    self.assertEqual(len(rows), len({r[0] for r in rows}))
                    self.assertTrue(all(len(r) == 4 or r[4:] == ["partial"] for r in rows))
                result = score(labels[name], shots)
                self.assertEqual((result["matched"], result["partial_matched"],
                                  result["transitions"], result["switches"]), expected)


if __name__ == "__main__":
    unittest.main()
