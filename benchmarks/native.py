"""Time model startup, extraction and actual browser import in the review build."""
import json
import os
import sys
import tempfile
import threading
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from time import perf_counter
from statistics import median

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from engine.local import extract
from serve import FilmHandler


class Quiet(FilmHandler):
    def log_message(self, *_):
        pass


def run(browser, port, folder):
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("request", lambda req: errors.append(req.url) if ".onnx" in req.url else None)
    page.goto(f"http://127.0.0.1:{port}/")
    page.wait_for_function("!!window.cv?.Mat")
    assert page.is_disabled("#scan") and page.evaluate("typeof detectorPool==='undefined'")
    page.set_input_files("#file", str(ROOT / "sideline.mp4"))
    page.wait_for_function("v.readyState>=2 && !data.real")
    page.uncheck("#arcs")
    page.uncheck("#pan")
    output = folder / "analysis.json"
    runs = []
    for i in range(3):
        page.evaluate("data.auto=false; delete data.camera")
        start = perf_counter()
        result = extract(ROOT / "sideline.mp4", seconds=2)
        output.write_text(json.dumps(result, allow_nan=False))
        split = perf_counter()
        page.set_input_files("#pro", str(output))
        page.wait_for_function("!running && data.auto && data.camera?.length===10", timeout=30000)
        end = perf_counter()
        assert page.is_disabled("#scan") and not errors, errors
        poses = page.evaluate("ps().reduce((n,p)=>n+p.joints.length,0)")
        assert poses > 0
        runs.append(dict(**result["runtime"], import_s=round(end-split, 4),
                         total_s=round(end-start, 4), pose_rows=poses))
    return dict(browser=browser.version, source="sideline.mp4", samples=10, seconds=2,
                runs=runs, median_s=median(r["total_s"] for r in runs))


if __name__ == "__main__":
    handler = partial(Quiet, directory=str(ROOT / "dist-review"))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        try:
            with tempfile.TemporaryDirectory() as tmp:
                print(json.dumps(run(browser, server.server_port, Path(tmp)), indent=2))
        finally:
            browser.close()
            server.shutdown()
