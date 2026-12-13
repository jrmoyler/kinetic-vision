"""Run the production browser detector locally. Never uploads or writes media."""
import argparse
from functools import partial
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from threading import Thread
from time import perf_counter

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def scan(clip, digest, rate=5, expected=50):
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(ROOT / "dist")))
    with server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                         args=["--enable-unsafe-swiftshader"])
            page = browser.new_page(viewport={"width": 1440, "height": 1050})
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(f"http://127.0.0.1:{server.server_port}/")
            page.wait_for_function("!!window.drawArena && !!window.cv?.Mat", timeout=60000)
            page.set_input_files("#file", str(clip))
            page.wait_for_function("v.readyState>=2 && !data.real")
            page.evaluate("view(4);jump(0)")
            page.select_option("#span", "10")
            page.select_option("#scanRate", str(rate))
            page.fill("#topBound", "0")
            page.fill("#bottomBound", "100")
            page.check("#pose")
            page.check("#pan")
            page.uncheck("#arcs")
            start = perf_counter()
            page.evaluate("scan()")
            elapsed = perf_counter() - start
            if errors or page.evaluate("data.auto && data.camera.length") != expected:
                raise RuntimeError([errors, page.inner_text("#msg")])
            result = page.evaluate("""() => ({
                players:ps().slice(0,10).map(q=>q.f),
                ball:ps().at(-1).f,
                sources:ps().at(-1).sources
            })""")
            result.update(sha256=digest, browser=browser.version, seconds=round(elapsed, 3), frames=expected)
            browser.close()
            return result
        finally:
            server.shutdown()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("clip", type=Path)
    args = parser.parse_args()
    labels = json.loads(Path(__file__).with_name("tracking_labels.json").read_text())
    digest = sha256(args.clip.read_bytes()).hexdigest()
    if digest != labels["sha256"]:
        parser.error("Wrong clip. See tracking.md for provenance.")
    print(json.dumps(scan(args.clip, digest), indent=2))
