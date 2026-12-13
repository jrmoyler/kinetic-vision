"""Run the reserved second interval with the same browser and scoring protocol."""
import json
from pathlib import Path

if __package__:
    from .holdout import main
else:
    from holdout import main


if __name__ == "__main__":
    main(json.loads(Path(__file__).with_name("unseen_labels.json").read_text()))
