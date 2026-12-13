"""Count actual published ball flags before considering data for scoring."""
import gzip
import json
import sys
from collections import Counter
from pathlib import Path


def audit(directory):
    files = sorted((directory / "data/matches").glob("*/*_tracking_data.jsonl.gz"))
    if not files:
        raise ValueError("Expected a SkillCorner opendata-basketball checkout with LFS data")
    counts = Counter()
    for path in files:
        with gzip.open(path) as stream:
            for line in stream:
                ball = json.loads(line)["ball"]
                if ball:
                    counts["detected" if ball.get("isDetected") == 1 else "excluded"] += 1
    return dict(games=len(files), detected=counts["detected"], excluded=counts["excluded"])


if __name__ == "__main__":
    print(json.dumps(audit(Path(sys.argv[1]))))
