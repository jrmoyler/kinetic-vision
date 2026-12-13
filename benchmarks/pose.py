"""Score Kinetic Vision stereo against optical markers (Zenodo 19720803)."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys

import cv2
import numpy as np
from scipy.optimize import least_squares

FT = 0.3048
TRIALS = {
    "01/HighKnees": (
        "9916b11f4e6df43f735896fdd1ee357d16367f52778247feb104a4d4c7a691aa",
        "fe741985be505836f19c8b1ec120a29a7a1eabba9b26826f9303663e97bd1a66",
        "367cfbe73a2aa9d6ef3ead725bffe41f77d5419ed9923c3c4dd348b805e37f1e",
    ),
    "01/JumpingJacks": (
        "f03f5d034a949dac40657ad95b893e72f2f4bf26a8160e2fa02606287057b066",
        "320aaf58cbbf870bece1e58be73dde05a68972dd1cd5b379bda8f4285dbc956e",
        "26bd45ba2352e5583283eac7a81e4de6ffa7a813f872777bddc8df2064172800",
    ),
    "02/HighKnees": (
        "ee3a3a7c8c4a28663ce2c900ab0e0b5ad87aa7033b6809f2092280874da54675",
        "c6bd744cf11d6f2ea7a70d52995c2ed877797e0abc7c4562538d0072c7c7b0b1",
        "c6e792ac855fcdc8964bf509a5075d435b6167ad0201723e15d6c9bd16f0475a",
    ),
    "03/JumpingJacks": (
        "beb0d8f606beb7787f1a23d76f6b70601b7ee01279f31fbaebc9d3ac9c6b14d7",
        "cf7b5e7f45a5fdaafd9521f6b0e9a8ee4c186e58ed04686ba7398484adabfed7",
        "ba01e4441dc4a3a2a381aa6e9ee91b0975ff6e8c72e836ba416cc594af7d032a",
    ),
}


def read_trial(root, trial):
    participant, name = trial.split("/")
    trc = root / "02_markerbased_data" / participant / (name + ".trc")
    csv = [root / "03_markerless_data" / participant / view / (name + ".csv")
           for view in ("front", "side")]
    for path, expected in zip([trc, *csv], TRIALS[trial]):
        if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
            raise ValueError(f"Unexpected input hash for {path}")
    names = trc.read_text().splitlines()[3].split()[2:]
    xyz = np.loadtxt(trc, skiprows=5)[:, 2:].reshape(-1, len(names), 3)
    # Right-handed, Z up. Use metres until the production boundary.
    xyz = xyz[:, :, [0, 2, 1]] * [1, -1, 1]
    groups = ["SHO", "ELB", "WRA WRB", "ASI PSI", "KNE", "ANK"]
    truth = np.stack([
        xyz[:, [names.index(side + part) for part in group.split()]].mean(axis=1)
        for group in groups for side in "LR"
    ], axis=1)
    views = []
    for file in csv:
        rows = np.loadtxt(file, skiprows=1, delimiter=",", usecols=range(6))
        poses = np.zeros((int(rows[:, 0].max()) + 1, 17, 3))
        poses[rows[:, 0].astype(int), rows[:, 2].astype(int)] = rows[:, 3:]
        views.append(poses)
    return truth, views


def fit(truth, poses):
    # Fit clock lag on 2–17 s using vertical limb movement alone.
    ticks = np.arange(60, 510)
    pixel = poses[ticks, 5:, 1]
    weight = poses[ticks, 5:, 2] >= 0.55
    pixel = np.where(weight, pixel, np.nan)
    centered = pixel - np.nanmean(pixel, axis=0)

    def cost(lag):
        heights = truth[4 * ticks + lag, :, 2]
        return np.nanmean(centered * (heights - heights.mean(axis=0)))

    lag = min(range(-240, 241), key=cost)
    # Front and side are supplied without lens metadata. Approximate the
    # principal point from portrait dimensions, then estimate focal length.
    height = 3840 if np.max(pixel[weight]) > 1920 else 1920
    scale = 540 / height
    obs = poses.copy()
    obs[:, :, :2] = (obs[:, :, :2] - [height * 9/32, height/2]) * scale + [480, 270]
    idx = ticks[::5]
    ok = weight[::5]
    world = truth[4 * idx + lag][ok]
    image = obs[idx, 5:, :2][ok]

    def intr(f):
        return np.array([[f, 0., 480], [0., f, 270], [0., 0., 1.]])

    success, rot, trans = cv2.solvePnP(world, image, intr(450), None, flags=cv2.SOLVEPNP_EPNP)

    if not success:
        raise ValueError("PnP calibration failed")

    def residual(p):
        projected = cv2.projectPoints(world, p[:3], p[3:6], intr(p[6]), None)[0]
        return (projected[:, 0] - image).ravel()

    fit = least_squares(residual, np.r_[rot.ravel(), trans.ravel(), 450.],
                        bounds=([-np.inf] * 6 + [200], [np.inf] * 6 + [1200]),
                        loss="soft_l1", f_scale=6)
    if not fit.success:
        raise ValueError("Lens fit failed")
    rot = cv2.Rodrigues(fit.x[:3])[0]
    center = -rot.T @ fit.x[3:6] / FT
    P = intr(fit.x[6]) @ rot @ np.column_stack((np.eye(3), -center))
    H = np.linalg.inv(P[:, [0, 1, 3]]) @ np.diag([960, 540, 1])
    H = (H / H[2, 2]).flatten()[:8].tolist()
    return lag, obs, center, H


def track(solution, ticks):
    lag, obs, center, H = solution
    idx = np.rint((ticks - lag) / 4).astype(int)
    stamps = (4 * idx + lag) / 120
    return dict(center=center.tolist(),
                camera=[dict(t=t, H=H) for t in stamps],
                joints=[[t, obs[i].tolist()] for i, t in zip(idx, stamps)])


def reconstruct(views):
    script = """
    import {combineViews} from './stereo.mjs';
    import fs from 'node:fs';
    const views = JSON.parse(fs.readFileSync(0, 'utf8'));
    console.log(JSON.stringify(combineViews(views)));
    """
    out = subprocess.check_output(["node", "--input-type=module", "-e", script],
                                  cwd=Path(__file__).resolve().parents[1],
                                  input=json.dumps(views).encode())
    return {round(t * 120): pose for t, pose in json.loads(out)}


def angles(coords):
    def angle(a, b, c):
        left, right = coords[:, a] - coords[:, b], coords[:, c] - coords[:, b]
        norm = np.linalg.norm
        dot = np.sum(left * right, axis=1)
        sin = norm(np.cross(left, right), axis=1)
        return np.where((sin > 0) | (dot != 0), np.degrees(np.arctan2(sin, dot)), np.nan)

    return {f"{side}_{joint}": angle(i, i+2, i+4)
            for joint, start in (("elbow", 0), ("knee", 6))
            for i, side in enumerate(("left", "right"), start)}


def stats(values):
    samples = values[np.isfinite(values)]
    return dict(count=len(samples), possible=values.size,
                mean=round(float(samples.mean()), 3) if len(samples) else None,
                p90=round(float(np.percentile(samples, 90)), 3) if len(samples) else None)


def score(truth, stamps, estimates):
    pred = np.full((len(stamps), 12, 3), np.nan)
    for i, t in enumerate(stamps):
        if t in estimates:
            for j, joint in enumerate(estimates[t][5:]):
                if joint is not None:
                    pred[i, j] = np.asarray(joint[:3]) * FT
    target = truth[stamps]
    distance = np.linalg.norm(pred - target, axis=-1) * 1000
    reference = angles(target)
    return dict(frames=len(stamps), poses=sum(t in estimates for t in stamps),
                joint_error_mm=stats(distance), angle_error_deg={
                    k: stats(np.abs(v - reference[k])) for k, v in angles(pred).items()
                })


def evaluate(root, trial):
    truth, poses = read_trial(root, trial)
    solutions = [fit(truth[:2400], p) for p in poses]
    ticks = np.arange(21 * 120, 57 * 120, 12)
    views = [track(solution, ticks) for solution in solutions]
    stamps = np.rint(np.array([t for t, _ in views[0]["joints"]]) * 120).astype(int)
    result = dict(lags_120Hz=[s[0] for s in solutions],
                  baseline=score(truth, stamps, reconstruct(views)))
    start, stop = 120, 240
    for _, pose in views[0]["joints"][start:stop]:
        pose[9] = None
    result["left_wrist_masked"] = score(truth, stamps[start:stop], reconstruct(views))
    del views[0]["joints"][start:stop]
    result["primary_masked"] = score(truth, stamps[start:stop], reconstruct(views))
    return result


if __name__ == "__main__":
    print(json.dumps({t: evaluate(Path(sys.argv[1]), t) for t in TRIALS}, indent=2))
