"""No recordings required. Run python -m unittest benchmarks.pose_test."""
import unittest
import numpy as np

if __package__:
    from . import pose
else:
    import pose


class PoseTest(unittest.TestCase):
    def test_world_translation_and_missing_frames(self):
        truth = np.zeros((2, 12, 3))
        measured = [None] * 5 + [[1, 0, 0, 0, 1]] * 12
        result = pose.score(truth, [0, 1], {0: measured})
        self.assertEqual(result["poses"], 1)
        self.assertEqual(result["joint_error_mm"],
                         dict(mean=304.8, p90=304.8, count=12, possible=24))
        self.assertIsNone(result["angle_error_deg"]["left_knee"]["mean"])

    def test_joint_angle_and_confidence_gap(self):
        truth = np.zeros((1, 12, 3))
        truth[0, 0] = [1, 0, 0]
        truth[0, 4] = [0, 0, 1]
        points = [None] * 17
        points[5], points[7], points[9] = [1, 0, 0], [0, 0, 0], [-1, 0, 0]
        result = pose.score(truth, [0], {0: points})
        self.assertEqual(result["angle_error_deg"]["left_elbow"]["mean"], 90)
        points[9] = None
        result = pose.score(truth, [0], {0: points})
        self.assertIsNone(result["angle_error_deg"]["left_elbow"]["mean"])

    def test_calibration_prefix_only(self):
        # A full evaluation cannot read marker labels at or after 20 s in fit.
        from unittest.mock import patch

        truth = np.zeros((7000, 12, 3))
        truth[2400:] = 1
        poses = np.zeros((1800, 17, 3))

        def fake_fit(prefix, obs):
            self.assertEqual(len(prefix), 2400)
            self.assertFalse(prefix.any())
            return 0, obs, np.ones(3), [1, 0, 0, 0, 1, 0, 0, 0]

        with (patch.object(pose, "read_trial", return_value=(truth, [poses, poses])),
              patch.object(pose, "fit", side_effect=fake_fit),
              patch.object(pose, "reconstruct", return_value={})):
            result = pose.evaluate(None, None)
        self.assertEqual(result["baseline"]["frames"], 360)
        self.assertEqual(result["primary_masked"]["frames"], 120)


if __name__ == "__main__":
    unittest.main()
