"""Run both frozen, disjoint film windows against a local production build."""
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
    from .holdout import Quiet, scan
    from .precision import CAPTURE, audit
    from .tracking_score import score
else:
    from holdout import Quiet, scan
    from precision import CAPTURE, audit
    from tracking_score import score

HERE = Path(__file__).resolve().parent
LABELS = json.loads((HERE / "reserved_labels.json").read_text())


def measure(browser, path, port, labels):
    if hashlib.sha256(path.read_bytes()).hexdigest() != labels["sha256"]:
        raise ValueError("Wrong film or edit")
    page = browser.new_page()
    page.add_init_script(CAPTURE)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    predictions = scan(page, path, port, labels)
    predictions["players"] = page.evaluate("ps().slice(0,10).map(p=>p.f)")
    alignment = audit(path, page.evaluate("samplesForAudit"), labels)
    page.close()
    if errors:
        raise RuntimeError(errors)
    primary = [[row for row in track if row[4:] != ["partial"]] for track in predictions["players"]]
    return dict(predictions=predictions, metrics=score(labels, predictions), alignment=alignment,
                primary_only=score(labels, dict(predictions, players=primary)))


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    for film in LABELS:
        ap.add_argument(film, type=Path)
    ap.add_argument("--dist", type=Path, default=HERE.parent / "dist")
    args = ap.parse_args()
    handler = functools.partial(Quiet, directory=str(args.dist.resolve()))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                         args=["--enable-unsafe-swiftshader"])
            report = {"browser": browser.version}
            for name, labels in LABELS.items():
                report[name] = measure(browser, getattr(args, name), server.server_port, labels)
            print(json.dumps(report, separators=(",", ":")))
            browser.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
