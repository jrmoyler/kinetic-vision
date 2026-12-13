"""Time full browser scans of the bundled replay. Run after npm run build."""
import argparse
import functools
import hashlib
import http.server
import json
import os
import platform
import statistics
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        super().end_headers()

    def log_message(self, *args):
        pass


def benchmark(browser, port, priority=False):
    page = browser.new_page(viewport={"width": 1440, "height": 1050})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(f"http://127.0.0.1:{port}/")
    page.wait_for_function("!!window.cv?.Mat", timeout=90000)
    page.set_input_files("#file", "sideline.mp4")
    page.wait_for_function("v.readyState>=2 && !data.real")
    page.check("#pose")
    page.uncheck("#pan")
    page.set_checked("#arcs", priority)
    page.set_checked("#shotPriority", priority)
    page.select_option("#scanRate", "5")
    page.select_option("#span", "2")
    runs = []
    for _ in range(6):
        result = page.evaluate("""async () => {
            v.pause()
            jump(0)
            data.auto = false
            delete data.camera
            const start = performance.now()
            await scan()
            return {ms: performance.now() - start, count: data.camera?.length,
                joints: ps().reduce((n,p)=>n+p.joints.length,0), msg:$('msg').textContent}
        }""")
        if errors or result.get("count") != 10 or not result["joints"]:
            raise RuntimeError((result, errors))
        runs.append(round(result["ms"], 1))
    median = statistics.median(runs[1:])
    return dict(
        chromium=browser.version, platform=platform.platform(),
        cpu=next((line.split(":")[1].strip() for line in
                  Path("/proc/cpuinfo").read_text().splitlines() if line.startswith("model name")),
                 "unknown") if Path("/proc/cpuinfo").exists() else platform.processor(),
        threads_per_model=page.evaluate("detectorPool.threads"),
        parallel_models=page.evaluate("detectorPool.parallel"),
        isolated=page.evaluate("crossOriginIsolated"), source="sideline.mp4", seconds=2, samples=10,
        pose=True, flight=priority, priority=priority, pan=False,
        sha256={name: hashlib.sha256(Path("dist", name).read_bytes()).hexdigest()
                for name in ("sideline.mp4", "pose.onnx", "yolov8n.onnx")},
        cold_ms=runs[0], warm_ms=runs[1:], median_warm_ms=median,
        warm_samples_per_second=round(10000 / median, 3),
        warm_video_seconds_per_second=round(2000 / median, 3))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--priority", action="store_true", help="Enable 15 Hz priority shots")
    args = parser.parse_args()
    handler = functools.partial(Quiet, directory="dist")
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                     args=["--enable-unsafe-swiftshader"])
        print(json.dumps(benchmark(browser, server.server_port, args.priority), indent=2))
        browser.close()
        server.shutdown()
