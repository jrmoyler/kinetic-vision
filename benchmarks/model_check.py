"""Verify both alternative builds and import the standalone output without model weights."""
from contextlib import contextmanager
from functools import partial
from http.server import ThreadingHTTPServer
import hashlib
import json
import os
from pathlib import Path
import sys
from threading import Thread
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from engine.movenet import FILES
from serve import FilmHandler


class Quiet(FilmHandler):
    def log_message(self, *_):
        pass


@contextmanager
def site(browser, name):
    directory = ROOT / ("dist-" + name)
    assert not any("onnx" in f.name.lower() or f.name.startswith(("ort.", "ort-"))
                   for f in directory.rglob("*"))
    if name != "review":
        for file, expected in FILES.items():
            assert hashlib.sha256((directory / file).read_bytes()).hexdigest() == expected
        assert "Permission is hereby granted" in (directory / "MODEL-NOTICES.txt").read_text()
    handler = partial(Quiet, directory=str(directory))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        page = browser.new_page(viewport={"width": 390, "height": 844})
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        def local(route):
            url = urlparse(route.request.url)
            if url.hostname == "127.0.0.1" and url.port == server.server_port:
                return route.continue_()
            errors.append(route.request.url)
            route.abort()
        page.route("**/*", local)
        try:
            page.goto(f"http://127.0.0.1:{server.server_port}/")
            page.set_input_files("#file", str(ROOT / "sideline.mp4"))
            yield page
            assert not errors, errors
        finally:
            page.close()
            server.shutdown()


def check(browser):
    with site(browser, "estimator") as page:
        assert page.evaluate("document.body.scrollWidth<=390")
        page.click("#start")
        page.wait_for_function("!busy", timeout=90000)
        assert not page.is_disabled("#export"), page.inner_text("#status")
        with page.expect_download() as download:
            page.click("#export")
        raw = download.value.path().read_bytes()
        frames = json.loads(raw)["frames"]
        assert [f["t"] for f in frames] == [k/5 for k in range(10)]
        counts = [len(f["boxes"]) for f in frames]
        assert all(0 < n <= 12 for n in counts), counts
        assert all(len(b["pose"]) == 17 for f in frames for b in f["boxes"])
    report = dict(chromium=browser.version, frames=len(frames), raw_poses=sum(counts))
    for profile in ("review", "movenet"):
        with site(browser, profile) as page:
            page.wait_for_function("v.readyState>=2 && !data.real && !!window.cv?.Mat")
            page.uncheck("#arcs")
            page.uncheck("#pan")
            if profile == "review":
                assert page.is_disabled("#scan")
                page.set_input_files("#pro",dict(name="poses.json",mimeType="application/json",buffer=raw))
            else:
                page.evaluate("scan()")
            page.wait_for_function("!running && data.auto", timeout=60000)
            assert page.evaluate("data.camera.length===10")
            n = page.evaluate("ps().reduce((n,p)=>n+p.joints.length,0)")
            assert n > 0
            report[profile+"_assigned_poses"] = n
    assert report["review_assigned_poses"] == report["movenet_assigned_poses"]
    return report


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        print(json.dumps(check(browser), indent=2))
        browser.close()
