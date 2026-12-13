"""TrackID3x3 public GIF. Test production scan."""
from hashlib import sha256
from pathlib import Path
from statistics import median
from tempfile import TemporaryDirectory
import argparse
import json
import subprocess

if __package__:
    from .tracking_scan import scan
    from .tracking_score import score
else:
    from tracking_scan import scan
    from tracking_score import score

HERE = Path(__file__).parent
LABELS = json.loads((HERE / "tracking_pass.json").read_text())


def measure(path):
    if sha256(path.read_bytes()).hexdigest() != LABELS["sha256"]:
        raise ValueError("Expected TrackID3x3/videos/gif/Outdoor.gif")
    # Each 10 Hz output frame copies one GIF image. Match the latest PTS <= t.
    from PIL import Image
    with Image.open(path) as src, TemporaryDirectory() as directory:
        frames = []
        elapsed = 0
        for i in range(src.n_frames):
            src.seek(i)
            frames.append((elapsed, src.convert("RGB")))
            elapsed += src.info["duration"]
        if any(frames[i][0] != round(t*1000) for i, t, _, _ in LABELS["samples"]):
            raise ValueError("Mismatched GIF timeline")
        selected = [max(i for i, (pts, _) in enumerate(frames) if pts <= t)
                    for t in range(0, elapsed, 100)]
        clip = Path(directory) / "pass.webm"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                        "-s", "800x450", "-r", "10", "-i", "-", "-pix_fmt", "yuv420p",
                        "-c:v", "libvpx-vp9", "-lossless", "1", str(clip)],
                       input=b"".join(frames[i][1].tobytes() for i in selected), check=True)
        predictions = scan(clip, LABELS["sha256"], rate=10, expected=len(selected))
    marks = {i: [x, y] for i, _, x, y in LABELS["samples"]}
    labels = dict(LABELS, fps=10, samples=[[j, marks[i]] for j, i in enumerate(selected) if i in marks])
    result = score(labels, predictions)
    return dict(browser=predictions["browser"], frames=len(selected),
                source_indices=[i for i in selected if i in marks],
                **{k: v for k, v in result.items() if k.startswith("ball_")})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("gif", type=Path)
    print(json.dumps(measure(parser.parse_args().gif), indent=2))
