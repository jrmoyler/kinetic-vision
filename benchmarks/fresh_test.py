"""Rescore the two-second pass fake without a browser or film."""
import json
import unittest

if __package__:
    from .fresh import HERE, labels, evaluate
else:
    from fresh import HERE, labels, evaluate


class FreshWindow(unittest.TestCase):
    def test_saved_runs(self):
        ref = labels()
        for version in ("baseline", "baseline_repeat", "results", "gated"):
            run = json.loads((HERE / f"fresh_{version}.json").read_text())
            self.assertEqual(evaluate(run["detections"]), run["metrics"])
            self.assertEqual([row["target"] for row in run["alignment"]],
                             [n for n, _ in ref["samples"]])
            self.assertEqual(run["metrics"]["marks"], 9)

    def test_no_filling_or_reference_leak(self):
        ref = labels()
        n, (x, y) = ref["samples"][0]
        t = n/ref["fps"]
        scale = min(960/ref["width"], 540/ref["height"])
        u = (x-ref["width"]/2)*scale/9.6+50
        v = (y-ref["height"]/2)*scale/5.4+50
        detections = dict(sha256=ref["sha256"], ball=[[t, u, v]], sources=[[t, "flight"]])
        self.assertEqual(evaluate(detections)["hits"], 1)
        self.assertEqual(evaluate(detections)["returned"], 1)
        detections["ball"][0][0] = detections["sources"][0][0] = t + 1/ref["fps"]
        self.assertEqual(evaluate(detections)["returned"], 0)
        for method in ("manual", "estimated", "interpolated"):
            detections["sources"][0][1] = method
            with self.assertRaises(ValueError):
                evaluate(detections)


if __name__ == "__main__":
    unittest.main()
