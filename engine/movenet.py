"""Install Google's MoveNet MultiPose Lightning TFJS v1 assets after SHA verification."""
import hashlib
import io
import sys
from pathlib import Path
import tarfile
from urllib.request import urlopen

SOURCE = "https://www.kaggle.com/api/v1/models/google/movenet/tfJs/multipose-lightning/1/download"
FILES = {
    "model.json": "7d1875fc5508a0e094de7f4c6a9ab8037680fde8f1c8780da9b09d966983ae7a",
    "group1-shard1of3.bin": "67b47c89fdec3307e0523e7e9854ea762e7e8f332c71e7a255d94eff96b37f7c",
    "group1-shard2of3.bin": "44e8bcd60443be39f69c53242324bdf1ef7e19a934816097e00f05792c71baa5",
    "group1-shard3of3.bin": "bebbeadc125f787f07948865c88d1a998d9f3fc1f67e1ecaa7e76f8e5fdf8bf0",
}


def verified(raw):
    files = {}
    with tarfile.open(fileobj=io.BytesIO(raw), mode="r:gz") as archive:
        for entry in archive:
            if entry.name not in FILES or not entry.isfile() or entry.size > 5_000_000 or entry.name in files:
                raise ValueError("Unexpected MoveNet package member")
            data = archive.extractfile(entry).read()
            if hashlib.sha256(data).hexdigest() != FILES[entry.name]:
                raise ValueError("MoveNet asset hash mismatch")
            files[entry.name] = data
    if files.keys() != FILES.keys():
        raise ValueError("Incomplete MoveNet package")
    return files


if __name__ == "__main__":
    destination = Path(sys.argv[1] if len(sys.argv)>1 else "dist-movenet")
    cache = Path("weights/movenet-v1.tar.gz")
    if cache.exists():
        raw = cache.read_bytes()
    else:
        with urlopen(SOURCE, timeout=90) as response:
            raw = response.read(12_000_000)
    files = verified(raw)
    if not cache.exists():
        cache.parent.mkdir(exist_ok=True)
        cache.write_bytes(raw)
    for name, data in files.items():
        (destination / name).write_bytes(data)
