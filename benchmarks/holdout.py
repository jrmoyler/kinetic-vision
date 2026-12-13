"""Private single-view holdout. Input film stays in the browser and local process."""
import argparse
import functools
import hashlib
import http.server
import json
import os
from pathlib import Path
import threading

from playwright.sync_api import sync_playwright

if __package__:
    from .tracking_score import score
else:
    from tracking_score import score

HERE = Path(__file__).resolve().parent
LABELS = json.loads((HERE / "holdout_labels.json").read_text())


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def scan(page, path, port, labels=LABELS):
    start = labels['samples'][0][0] / labels['fps']
    page.goto(f"http://127.0.0.1:{port}/")
    page.wait_for_function("!!window.drawArena && !!window.cv?.Mat", timeout=60000)
    page.set_input_files("#file", str(path.resolve()))
    page.wait_for_function("v.readyState >= 2 && !data.real")
    page.evaluate("""start => {
        view(4); v.pause(); jump(start);
        $('span').value = '2'; $('scanRate').value = '5';
        $('arcs').checked = false; $('pose').checked = true; $('pan').checked = true;
    }""", start)
    page.wait_for_function("s => !v.seeking && Math.abs(v.currentTime - s) < 0.00001", arg=start)
    page.evaluate("() => scan()")
    result = page.evaluate("""() => {
        if (!data.auto) throw Error($('msg').textContent);
        const b = ps().find(p => p.team === 2);
        return {times:data.camera.map(c=>c.t), ball:b.f, sources:b.sources};
    }""")
    frames = [round(t * labels["fps"]) for t in result.pop("times")]
    if frames != [row[0] for row in labels["samples"]]:
        raise ValueError("Unexpected scan sample times")
    return dict(result, players=[], sha256=labels["sha256"])


def main(labels=LABELS):
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("film", type=Path)
    ap.add_argument("--dist", type=Path, default=HERE.parent / "dist")
    args = ap.parse_args()
    if hashlib.sha256(args.film.read_bytes()).hexdigest() != labels["sha256"]:
        raise ValueError("Expected authorized 56 s edit")
    handler = functools.partial(Quiet, directory=str(args.dist.resolve()))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                         args=["--enable-unsafe-swiftshader"])
            page = browser.new_page()
            errors = []
            page.on("pageerror", lambda exc: errors.append(str(exc)))
            predictions = scan(page, args.film, server.server_port, labels)
            if errors:
                raise RuntimeError(errors)
            metrics = score(labels, predictions)
            report = dict(browser=browser.version, predictions=predictions,
                          **{k:v for k,v in metrics.items() if k.startswith("ball_")})
            print(json.dumps(report, indent=2))
            browser.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
