"""Copy only an actually deposited egg and its observed age, never outcomes."""
import os, sys, json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
data = root / "results/unified/radial/life.json"
if "--snapshot" in sys.argv:
    assert "--check" not in sys.argv
    data = Path(os.environ["CYBER_LIFE_PROGRESS"])
v = json.loads(data.read_text())
if "--snapshot" not in sys.argv:
    assert v["complete"] and v["history"][-1]["ms"] == 4500000
assert v["seed"] == 4119
r = v["eggs"][0]
a = r["egg"]
assert (
    a["stage"] == 0
    and a["age"] == a["elapsed"]
    and a["mother"] == 2
    and not a["history"]
)
assert next(t for t in v["history"] if t["ms"] >= 1000 * r["at"])["laid"] > 0
initial = dict(
    brood=[
        dict(
            x=a["x"],
            y=a["y"],
            mother=a["mother"],
            elapsed=a["elapsed"],
            span=a["span"],
            fertilized=True,
        )
    ],
    seed=340171,
    initialMs=round(r["at"] * 1000),
)
p = root / "perception/egg.json"
if "--check" in sys.argv:
    assert initial == json.loads(p.read_text())
else:
    p.write_text(json.dumps(initial, indent=2) + "\n")
