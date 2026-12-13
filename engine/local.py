"""Offline CPU extractor for Studio. Uses only the two pinned browser weights."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import math
from pathlib import Path
import time

import cv2
import numpy as np
import onnxruntime as ort


MODELS = {
    "yolov8n.onnx": "505648ada344cd9f3f31e51d49c489c070819bc96cc758258a8fd51488e00579",
    "pose.onnx": "67eac09a096453b385673f6fb12d74524122ed7652bc158f57ea4ee9b26a530f",
}


def load(name, threads):
    path = Path(__file__).resolve().parents[1] / "dist" / name
    if hashlib.sha256(path.read_bytes()).hexdigest() != MODELS[name]:
        raise ValueError(f"Unexpected model {name}. Rebuild from verified sources.")
    options = ort.SessionOptions()
    options.intra_op_num_threads = threads
    options.add_session_config_entry("session.intra_op.allow_spinning", "0")
    return ort.InferenceSession(str(path), sess_options=options, providers=["CPUExecutionProvider"])


def prepare(frame):
    h, w = frame.shape[:2]
    scale = min(640 / w, 360 / h)
    width, height = max(1, round(w * scale)), max(1, round(h * scale))
    x, y = (640 - width) // 2, (640 - height) // 2
    canvas = np.full((640, 640, 3), 114, np.uint8)
    canvas[y:y+height, x:x+width] = cv2.resize(frame, (width, height))
    return cv2.dnn.blobFromImage(canvas, 1 / 255, swapRB=True)


def decode(matrix, pose):
    # Same normalized bottom-centres and stage landmarks as detector.js.
    scores = matrix[4]
    balls = (matrix[36] > .066) & (matrix[36] > scores) if not pose else np.zeros(scores.shape, bool)
    boxes = []
    for i in np.flatnonzero(balls | (scores >= (.14 if pose else .24))):
        ball = bool(balls[i])
        x, y, w, h = map(float, matrix[:4, i])
        u, v = x / 640, (y + (0 if ball else h / 2) - 140) / 360
        if not (0 <= u <= 1 and 0 <= v <= 1):
            continue
        if not ball and h < (.07 if scores[i] >= .65 else .095) * 360:
            continue
        box = dict(x=u, y=v, w=w/640, h=h/360, ball=ball,
                   score=float(matrix[36 if ball else 4, i]))
        if pose:
            box["pose"] = [[math.floor(float(a)*1.5 + .5), math.floor((float(b)-140)*1.5 + .5),
                            round(float(c), 3)] for a, b, c in matrix[5:, i].reshape(17, 3)]
        boxes.append(box)
    return boxes


def detect(model, tensor, pose):
    return decode(model.run(None, {model.get_inputs()[0].name: tensor})[0][0], pose)


def extract(path, rate=5, threads=2, seconds=None):
    start = time.perf_counter()
    cv2.setNumThreads(1)
    cap = cv2.VideoCapture(str(path))
    try:
        fps, count = cap.get(cv2.CAP_PROP_FPS), int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        if not math.isfinite(fps) or fps < rate or count < 1:
            raise ValueError("Use constant-frame-rate film at least as fast as the analysis rate")
        duration = count / fps
        frames = []
        with ThreadPoolExecutor(max_workers=2) as pool:
            models = list(pool.map(lambda name: load(name, threads), MODELS))
            ready = time.perf_counter()
            index = -1
            while True:
                t = len(frames) / rate
                if t >= duration or (seconds is not None and t >= seconds):
                    break
                target = min(count-1, math.floor(t*fps))
                while index < target:
                    if not cap.grab():
                        raise ValueError(f"Video decode failed before {t:.3f}s")
                    index += 1
                ok, frame = cap.retrieve()
                if not ok:
                    raise ValueError(f"No frame at {t:.3f}s")
                tensor = prepare(frame)
                jobs = [pool.submit(detect, m, tensor, i == 1) for i, m in enumerate(models)]
                frames.append(dict(t=t, boxes=jobs[0].result()+jobs[1].result()))
        end = time.perf_counter()
        return dict(extraction=2, duration=duration, fps=fps, hz=rate, frames=frames,
                    runtime=dict(onnx=ort.__version__, threads_per_model=threads,
                                 init_s=round(ready-start, 4), inference_s=round(end-ready, 4)))
    finally:
        cap.release()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("film", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--rate", type=int, choices=(5, 10), default=5)
    parser.add_argument("--threads", type=int, choices=(1, 2, 3, 4), default=2)
    parser.add_argument("--seconds", type=float, help="Only process this initial interval")
    args = parser.parse_args()
    if args.seconds is not None and not (0 < args.seconds < math.inf):
        parser.error("Seconds must be positive")
    result = extract(args.film, args.rate, args.threads, args.seconds)
    with args.output.open("x") as output:
        json.dump(result, output, allow_nan=False, separators=(",", ":"))
    print(len(result["frames"]), "samples", result["runtime"])
