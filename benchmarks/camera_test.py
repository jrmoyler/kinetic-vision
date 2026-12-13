"""Run from the project root with python -m unittest benchmarks.camera_test."""
import json
import subprocess
import sys
import unittest

if __package__:
    from . import camera
else:
    import camera


class CameraTests(unittest.TestCase):
    def test_missing_does_not_count_as_zero(self):
        result = camera.summary([None, float("nan"), float("inf"), 2, 4])
        self.assertEqual(result, {"total": 5, "scored": 2, "median": 3, "p90": 4})
        self.assertIsNone(camera.summary([None])["median"])

    def test_letterbox(self):
        self.assertEqual(camera.stage([455, 256]), [0.5, 0.5])
        self.assertGreater(camera.stage([0, 0])[0], 0)
        self.assertEqual(camera.stage([910, 512])[1], 1)

    def test_anchors_are_never_scored(self):
        board = [[i % 9, i // 9] for i in range(54)]

        class Projector:
            def evaluate(self, script, args):
                calibration, held = args
                assert len(calibration) == 4
                assert all(xy not in held for xy, _ in calibration)
                return [[x*640+1, y*480] for x, y in held]

        self.assertEqual(camera.board_score(Projector(), board), [1] * 50)

    def test_browser_reference(self):
        output = subprocess.check_output([sys.executable, str(camera.ROOT / "benchmarks/camera.py")],
                                         text=True, timeout=120)
        report = json.loads(output)
        baseline = json.loads(camera.BOARDS.with_name("camera_results.json").read_text())
        for name in ("held_out_grid_squares", "per_board_squares"):
            self.assertEqual(report[name], baseline[name])


if __name__ == "__main__":
    unittest.main()
