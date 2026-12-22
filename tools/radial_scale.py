"""One scalar per reference condition. No trajectories in this file."""
import sys, json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
data = json.loads((root / "results/unified/radial/sweep.json").read_text())
x = data[0]
assert x["task"] == dict(az=-35, el=0, rv=40, kind="dark")
z = x["records"][0]
assert z["name"] == "product" and z["gain"] == 1
path = root / "radial/unit.json"
out = json.dumps(dict(peak=z["cell"], population=z["meanPeak"])) + "\n"
if "--check" in sys.argv:
    assert path.read_text() == out
else:
    path.write_text(out)
