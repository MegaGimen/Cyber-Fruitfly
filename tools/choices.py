"""Keep the compact condition table in sync with learning/verify.mjs."""

import csv, json
from pathlib import Path

base = Path(__file__).resolve().parents[1] / "results" / "learning"
rows = json.loads((base / "tests.json").read_text())["conditions"]
with (base / "choices.csv").open("w") as f:
    table = csv.DictWriter(
        f, "label sign a b delta A B noChoice index changed".split(), lineterminator="\n"
    )
    table.writeheader()
    for row in rows:
        table.writerow(row)
