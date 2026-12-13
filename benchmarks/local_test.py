import unittest
import numpy as np
from engine.local import prepare, decode


class NativeTests(unittest.TestCase):
    def test_bgr_to_stage(self):
        frame = np.full((360, 640, 3), [255, 0, 0], dtype=np.uint8)
        tensor = prepare(frame)
        self.assertEqual(tensor.shape, (1, 3, 640, 640))
        np.testing.assert_allclose(tensor[0, :, 140, 0], [0, 0, 1])
        np.testing.assert_allclose(tensor[0, :, 139, 0], [114/255]*3)

    def test_player_pose_and_ball_origins(self):
        d = np.zeros((84, 2), dtype=np.float32)
        d[:4] = np.array([[320], [320], [50], [72]])
        d[4, 0] = .9
        d[36, 1] = .7
        player, ball = decode(d, False)
        self.assertEqual((player["x"], player["y"]), (.5, .6))
        self.assertTrue(ball["ball"])
        self.assertEqual(ball["y"], .5)
        d[5:8, 0] = [320, 320, .7]
        pose, = decode(d[:56], True)
        self.assertEqual(pose["pose"][0], [480, 270, .7])
        self.assertEqual(len(pose["pose"]), 17)
