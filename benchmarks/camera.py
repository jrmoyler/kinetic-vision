"""Evaluate the production four-point floor transform and optional pan tracking."""
import argparse
import base64
import functools
import hashlib
import http.server
import json
import math
import os
import statistics
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BOARDS = Path(__file__).with_name("camera_boards.json")
SHA = [
    "9621899098adffa1440c8264606bb7be535ccfd9ad126ae8e0bd9b0c5a5b8676",
    "052e700bbcc865c112958ec2ea105cb1bce4deca50ac8d6efae13adca9df7a2c",
    "c85b9426c3d8fcf161e1e727356105091009c3fd0b1b1a65bc2da91fea2724d2",
]
CLIP = "31617236d4a3a1fb0253ad9e20a335d112303f7f9536673238dad1a39fca8b76"
# Manual image marks in source pixels. Columns: lane baseline L/R,
# free throw line L/R and both intersections with the free throw circle.
# Times in seconds. The first four points at 43 s are inputs only.
MARKS = {
    43:    [[174,269],[405,268],[145,342],[435,340],[182,342],[398,340]],
    43.5:  [[173,269],[403,268],[144,342],[433,339],[180,342],[397,339]],
    44:    [[204,269],[434,268],[175,342],[463,340],[211,342],[427,340]],
    44.5:  [[244,269],[472,268],[216,341],[501,339],[252,341],[465,339]],
    45:    [[279,269],[506,268],[251,340],[535,338],[287,340],[499,338]],
    45.5:  [[303,270],[528,269],[275,341],[557,338],[310,341],[521,338]],
    46:    [[311,270],[535,269],[284,340],[564,338],[319,340],[529,338]],
    46.5:  [[323,269],[545,268],[295,339],[574,338],[330,339],[539,338]],
    47:    [[337,270],None,[309,339],[586,337],[343,339],[551,337]],
}
COURT = [[0,17],[0,33],[19,17],[19,33],[19,19],[19,31]]


def extract(folder):
    """Rebuild numeric references without executing any dataset code."""
    import cv2
    import numpy as np
    boards = []
    for i, digest in enumerate(SHA, 1):
        raw = base64.b64decode((folder / f"left{i:02}.jpg.base64").read_bytes())
        if hashlib.sha256(raw).hexdigest() != digest:
            raise ValueError(f"wrong checkerboard image {i}")
        image = cv2.imdecode(np.frombuffer(raw, dtype=np.uint8), cv2.IMREAD_GRAYSCALE)
        ok, points = cv2.findChessboardCornersSB(image, (9, 6))
        if not ok:
            raise ValueError(f"checkerboard detection failed for {i}")
        boards.append(points.reshape(54, 2).astype(float).round(4).tolist())
    return boards


def summary(errors):
    values = sorted(x for x in errors if x is not None and math.isfinite(x))
    return dict(total=len(errors), scored=len(values),
                median=round(statistics.median(values), 5) if values else None,
                p90=round(values[math.ceil(.9 * len(values))-1], 5) if values else None)


def board_score(page, board):
    if len(board) != 54:
        raise ValueError("expected 9 by 6 points")
    # The four outermost inner corners are calibration inputs.
    marks = [[[x / 640, y / 480], [i % 9, i // 9]] for i, (x, y) in enumerate(board)]
    fit = [0, 8, 45, 53]
    calibration = [marks[i] for i in fit]
    held = [pair for i, pair in enumerate(marks) if i not in fit]
    estimates = page.evaluate("""([pairs, test]) => {
        const H = solve(pairs.flat());
        return test.map(point => project(H, ...point));
    }""", [calibration, [point for point, _ in held]])
    return [math.dist(value, truth) if value and None not in value else None
            for value, (_, truth) in zip(estimates, held, strict=True)]


def stage(point):
    # Mirror the 16:9 letterbox of a 910x512 recording.
    return [.5 + (point[0] - 455) / (512 * 16 / 9), point[1] / 512]


def pan_score(page, path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != CLIP:
        raise ValueError("incorrect private recording (see camera.md)")
    page.set_input_files("#file", str(path.resolve()))
    page.wait_for_function("v.readyState>=2 && !data.real")
    page.evaluate("""() => {
        view(4); v.pause(); jump(43);
        $('span').add(new Option('4.1 seconds', '4.1', true, true));
        $('pan').checked = true; $('arcs').checked = false;
        $('scanRate').value = '10'; $('pose').checked = false;
    }""")
    page.wait_for_function("!v.seeking && Math.abs(time()-43)<.001")
    page.evaluate("""pairs => {
        cal = [];
        for (const [film, floor] of pairs) {
            calibrate(film, true);
            calibrate(floor, false);
        }
        if(!data.anchors?.length) throw Error('Missing camera anchor');
    }""", [[stage(p), q] for p, q in zip(MARKS[43][:4], COURT[:4])])
    page.evaluate("() => scan()")
    samples = [(t, stage(p), COURT[i]) for t, points in MARKS.items()
               for i, p in enumerate(points) if p and (t != 43 or i >= 4)]
    estimates = page.evaluate("""samples => {
        if (!data.auto || data.camera.length !== 41) throw Error($('msg').textContent);
        return samples.map(([t, xy]) => {
            const frame = data.camera.find(c => Math.abs(c.t-t)<.001);
            return frame?.H ? project(frame.H,...xy) : null;
        });
    }""", [[t, p] for t, p, _ in samples])
    errors = [math.dist(value, truth) if value and None not in value else None
              for value, (_, _, truth) in zip(estimates, samples, strict=True)]
    return {"anchor_holdout_ft": summary(errors[:2]),
            "propagated_ft": summary(errors[2:]),
            "by_second_ft": {str(t): summary([v for v, sample in zip(errors, samples)
                                               if sample[0] == t])
                             for t in MARKS if t != 43}}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    from playwright.sync_api import sync_playwright
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--film", type=Path, help="optional original 56-second reference clip")
    parser.add_argument("--boards", type=Path, help="re-extract from opencv-real fixture directory")
    args = parser.parse_args()
    boards = extract(args.boards) if args.boards else json.loads(BOARDS.read_text())
    if len(boards) != 3:
        raise ValueError("expected three boards")
    if not (ROOT / "dist/index.html").is_file():
        raise RuntimeError("Run npm ci and npm run build first")
    handler = functools.partial(Quiet, directory=str(ROOT / "dist"))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                         args=["--enable-unsafe-swiftshader"])
            page = browser.new_page()
            page.goto(f"http://127.0.0.1:{server.server_port}")
            page.wait_for_function("!!window.cv?.Mat && !!window.solve", timeout=60000)
            rows = [board_score(page, board) for board in boards]
            report = {"browser": browser.version,
                      "held_out_grid_squares": summary([e for row in rows for e in row]),
                      "per_board_squares": list(map(summary, rows))}
            if args.film:
                report["private_film"] = pan_score(page, args.film)
            print(json.dumps(report, indent=2))
            browser.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
