"""Audit the actual images presented to chooseBall on the private dribble."""
import argparse
import base64
import functools
import hashlib
import http.server
import json
import os
from pathlib import Path
import threading

import cv2
import numpy as np
from playwright.sync_api import sync_playwright

if __package__:
    from .holdout import Quiet, scan
    from .tracking_score import score
else:
    from holdout import Quiet, scan
    from tracking_score import score

HERE = Path(__file__).resolve().parent
LABELS = json.loads((HERE / "unseen_labels.json").read_text())

# Capture a lossless copy of the actual detector input, never a second seek.
CAPTURE = """
document.addEventListener("DOMContentLoaded", () => {
  const detect = chooseBall, canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 360;
  window.samplesForAudit = [];
  window.chooseBall = (p, boxes, t, px, M) => {
    canvas.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(px),640,360),0,0);
    samplesForAudit.push(canvas.toDataURL().split(",")[1]);
    return detect(p, boxes, t, px, M);
  };
});
"""


def audit(path, samples, labels=LABELS):
    """Compare each input with its target frame and both immediate neighbors."""
    film = cv2.VideoCapture(str(path))
    try:
        frames = {}
        for n in range(labels["samples"][-1][0]+2):
            ok, frame = film.read()
            if not ok:
                raise ValueError(f"Failed to decode frame {n}")
            if any(abs(n - target) <= 1 for target, *_ in labels["samples"]):
                frames[n] = cv2.resize(frame, (640, 360))
    finally:
        film.release()
    rows = []
    for (n, *_), raw in zip(labels["samples"], samples, strict=True):
        image = cv2.imdecode(np.frombuffer(base64.b64decode(raw), np.uint8), cv2.IMREAD_COLOR)
        errors = [float(cv2.absdiff(frames[i], image).mean()) for i in range(n-1, n+2)]
        rows.append(dict(target=n, closest=n-1+int(np.argmin(errors)),
                         mae=[round(x, 3) for x in errors]))
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("film", type=Path)
    parser.add_argument("--legacy-seek", action="store_true", help="Disable the seek offset for comparison")
    parser.add_argument("--dist", type=Path, default=HERE.parent / "dist")
    args = parser.parse_args()
    if hashlib.sha256(args.film.read_bytes()).hexdigest() != LABELS["sha256"]:
        raise ValueError("Expected authorized 56 s edit")
    handler = functools.partial(Quiet, directory=str(args.dist.resolve()))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                         args=["--enable-unsafe-swiftshader"])
            page = browser.new_page()
            page.add_init_script(CAPTURE)
            if args.legacy_seek:
                page.add_init_script("document.addEventListener('DOMContentLoaded', () => { decodeTime = t => t; });")
            predictions = scan(page, args.film, server.server_port, LABELS)
            rows = audit(args.film, page.evaluate("samplesForAudit"))
            metrics = score(LABELS, predictions)
            print(json.dumps(dict(browser=browser.version, legacy_seek=args.legacy_seek, alignment=rows, predictions=predictions,
                                  **{k:v for k,v in metrics.items() if k.startswith("ball_")}), indent=2))
            browser.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
