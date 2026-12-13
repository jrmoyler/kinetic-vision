"""Replay the flight pass on frozen 5 Hz detections. Score exact sample times only."""
import hashlib
import json
import math
import os
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright
from reserved import LABELS, HERE
from model_check import site


def measure(labels, points):
    errors = []
    scale = min(960/labels["width"], 540/labels["height"])
    for frame, xy, *_ in labels["samples"]:
        if not xy:
            continue
        matches = [p for p in points if abs(p[0]*labels["fps"]-frame)<.001]
        assert len(matches) <= 1
        if not matches:
            errors.append(None)
            continue
        _, x, y, *_ = matches[0]
        dx = (x-50)*9.6 / scale + labels["width"]/2 - xy[0]
        dy = (y-50)*5.4 / scale + labels["height"]/2 - xy[1]
        errors.append(math.hypot(dx,dy))
    return dict(marks=len(errors), hits=sum(d is not None and d<=12 for d in errors),
                errors_px=[round(d,3) if d is not None else None for d in errors])


def replay(browser, paths):
    scans = json.loads((HERE / "reserved_results.json").read_text())
    report = {"chromium":browser.version}
    for name, path in zip(LABELS, paths, strict=True):
        labels = LABELS[name]
        assert hashlib.sha256(path.read_bytes()).hexdigest() == labels["sha256"]
        raw = scans[name]["predictions"]
        with site(browser,"review") as page:
            page.wait_for_function("v.readyState>=2 && !data.real")
            page.set_input_files("#file", str(path.resolve()))
            page.wait_for_function("v.readyState>=2 && v.duration>10")
            report[name] = {}
            for priority in [False, True]:
                points, sources = page.evaluate("""async ([t,f,sources,priority])=>{
                  $('shotPriority').checked=priority;
                  const a=document.createElement('video');
                  a.src=v.currentSrc;
                  await new Promise((ok,no)=>{a.onloadeddata=ok; a.onerror=no});
                  const b={f,sources,k:[]};
                  addFlight(b,await airborne(a,t,t+2,data));
                  return [b.f,b.sources];
                }""",[labels["samples"][0][0]/labels["fps"],raw["ball"],raw["sources"],priority])
                report[name]["priority" if priority else "flight"] = dict(measure(labels, points), positions=points, sources=sources)
    return report


if __name__=="__main__":
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        print(json.dumps(replay(browser,map(Path,sys.argv[1:])),indent=2))
        browser.close()
