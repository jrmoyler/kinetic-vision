"""Score exact-time local ball observations with both flight options enabled."""
import argparse
import functools
import hashlib
import http.server
import json
import math
import os
from pathlib import Path
from statistics import median
import threading

HERE = Path(__file__).resolve().parent
DIGEST = "d09356a0e8b268b9e3df0967c68f10460e3f43ead17c0c38c4540f273e55ebbd"


def labels():
    raw = (HERE / "fresh_labels.json").read_bytes()
    if hashlib.sha256(raw).hexdigest() != DIGEST:
        raise ValueError("Annotations have changed")
    return json.loads(raw)


def evaluate(detections):
    ref = labels()
    if ref["sha256"] != detections["sha256"]:
        raise ValueError("Mismatched film")
    scale = min(960/ref["width"], 540/ref["height"])
    by_frame = {}
    for point, (time, method) in zip(detections["ball"], detections["sources"], strict=True):
        t, u, v, *_ = point
        if t != time or method not in {"color + context", "flight", "detector"}:
            raise ValueError("Expected a frame-supported observation")
        frame = t*ref["fps"]
        if not all(map(math.isfinite, (frame, u, v))) or abs(round(frame)-frame) > .001:
            raise ValueError("Unaligned observation")
        if round(frame) in by_frame:
            raise ValueError("Duplicate timestamp")
        by_frame[round(frame)] = ((u-50)*9.6/scale + ref["width"]/2,
                                  (v-50)*5.4/scale + ref["height"]/2)
    errors = [math.dist(by_frame[n], xy) if n in by_frame else None
              for n, xy in ref["samples"] if xy is not None]
    returned = [error for error in errors if error is not None]
    return dict(marks=len(errors), returned=len(returned), hits=sum(e <= 12 for e in returned),
                median_px=round(median(returned), 3) if returned else None,
                errors_px=[round(e, 3) if e is not None else None for e in errors])


def scan(page, film, port):
    ref = labels()
    start = ref["samples"][0][0]/ref["fps"]
    page.goto(f"http://127.0.0.1:{port}/")
    page.wait_for_function("!!window.drawArena && !!window.cv?.Mat", timeout=60000)
    page.set_input_files("#file", str(film.resolve()))
    page.wait_for_function("v.readyState >= 2 && !data.real")
    page.evaluate("""start => {
        view(4); v.pause(); jump(start);
        $('span').value = '2'; $('scanRate').value = '5';
        for (const id of ['arcs','shotPriority','pose','pan']) $(id).checked = true;
    }""", start)
    page.wait_for_function("s => !v.seeking && Math.abs(v.currentTime-s)<.00001", arg=start)
    page.evaluate("""() => {
        const trace = Flight.shotPaths;
        Flight.shotPaths = (...args) => {
            const path = trace(...args);
            window.priorityFrames = path.map(row => row[0]);
            return path;
        };
        return scan();
    }""")
    result = page.evaluate("""() => {
        if (!data.auto) throw Error($('msg').textContent);
        const b = ps().find(p => p.team === 2);
        return {times:data.camera.map(c=>c.t), ball:b.f, sources:b.sources,
                priorityFrames:window.priorityFrames};
    }""")
    if "priorityFrames" not in result:
        raise RuntimeError("Missing priority flight pass")
    frames = [round(t*ref["fps"]) for t in result.pop("times")]
    if frames != [row[0] for row in ref["samples"]]:
        raise ValueError("Unexpected scan sample times")
    return dict(result, sha256=ref["sha256"])


def main():
    from playwright.sync_api import sync_playwright
    if __package__:
        from .holdout import Quiet
        from .precision import CAPTURE, audit
    else:
        from holdout import Quiet
        from precision import CAPTURE, audit

    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("film", type=Path)
    ap.add_argument("--dist", type=Path, default=HERE.parent / "dist")
    args = ap.parse_args()
    if hashlib.sha256(args.film.read_bytes()).hexdigest() != labels()["sha256"]:
        raise ValueError("Expected authorized 56 s edit")
    handler = functools.partial(Quiet, directory=str(args.dist.resolve()))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                         args=["--enable-unsafe-swiftshader"])
            page = browser.new_page()
            page.add_init_script(CAPTURE)
            errors = []
            page.on("pageerror", lambda exc: errors.append(str(exc)))
            detections = scan(page, args.film, server.server_port)
            alignment = audit(args.film, page.evaluate("samplesForAudit"), labels())
            if errors:
                raise RuntimeError(errors)
            hashes = {f: hashlib.sha256((args.dist/f).read_bytes()).hexdigest()
                      for f in ("auto.js", "flight.js", "detector.js", "pose.onnx", "yolov8n.onnx")}
            print(json.dumps(dict(browser=browser.version, hashes=hashes, detections=detections,
                                  metrics=evaluate(detections), alignment=alignment), indent=2))
            browser.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
