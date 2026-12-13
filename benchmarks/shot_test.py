"""Recompute shot accuracy without the private film or browser."""
import json
import math
from pathlib import Path
import unittest

HERE = Path(__file__).parent


class ShotRegression(unittest.TestCase):
    def test_positions_and_evidence(self):
        report = json.loads((HERE / "shot_extended.json").read_text())
        labels = json.loads((HERE / "reserved_labels.json").read_text())
        for name, window in labels.items():
            for key in ("flight","priority"):
                scan = report[name][key]
                points = scan["positions"]
                self.assertEqual([q[0] for q in points], sorted({q[0] for q in points}))
                self.assertEqual([q[0] for q in points], [s[0] for s in scan["sources"]])
                self.assertTrue(all(s[1] in ("flight","detector","color + context") for s in scan["sources"]))
                # Both sources are 910 x 512 in a centered 16:9 stage.
                errors = []
                for frame, target, *_ in window["samples"]:
                    if target is None:
                        continue
                    rows = [(x,y) for t,x,y,*_ in points if abs(30*t-frame)<.001]
                    self.assertLessEqual(len(rows),1)
                    if not rows:
                        errors.append(None)
                        continue
                    u,v = rows[0]
                    measured = (455+(u-50)*512*16/900, v*5.12)
                    errors.append(round(math.dist(target,measured),3))
                self.assertEqual(errors,scan["errors_px"])
                self.assertEqual(sum(e is not None and e<=12 for e in errors),scan["hits"])
                if key=="priority":
                    self.assertEqual(scan["hits"],len(errors))
