"""Run the same production scan protocol on a disjoint pocket pass window."""
import hashlib
import json
from pathlib import Path
from unittest.mock import patch

if __package__:
    from . import fresh
else:
    import fresh

DIGEST = "84368164f7c5f40261ae0722decf0bd1a8844fe17af0315c3e6d72ff3b6124f1"


def reference():
    raw = Path(__file__).with_name("final_labels.json").read_bytes()
    if hashlib.sha256(raw).hexdigest() != DIGEST:
        raise ValueError("Pocket pass annotations have changed")
    return json.loads(raw)


def evaluate(detections):
    with patch.object(fresh, "labels", reference):
        return fresh.evaluate(detections)


if __name__ == "__main__":
    with patch.object(fresh, "labels", reference):
        fresh.main()
