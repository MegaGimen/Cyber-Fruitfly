"""Export only verified body/index pairs required by the display."""
import csv, json, sys
from pathlib import Path

base = Path(__file__).resolve().parents[1]
labels = [
    "LgLG2",
    "WG1",
    "AN05B102d",
    "ANXXX151",
    "LHAV4a4",
    "DA1_lPN",
    "v2LN36",
    "VA1v_adPN",
]
items = {k: [] for k in labels}
for i, r in enumerate(csv.DictReader((base / "native_fly/graph/nodes.csv").open())):
    if r["type"] in items:
        items[r["type"]].append([i, int(r["bodyId"])])
print({k: len(v) for k, v in items.items()})
assert [len(v) for v in items.values()] == [130, 96, 2, 2, 17, 13, 2, 8]
meta = json.loads((base / "unified/ir52_ids.json").read_text())
for name in labels[:2]:
    ids = sorted(x for v in meta["regions"] if v["type"] == name for x in v["ids"])
    assert ids == sorted(q[1] for q in items[name])
p = base / "perception/panel.json"
data = json.dumps(items, separators=(",", ":")) + "\n"
if "--check" in sys.argv:
    assert p.read_text() == data
else:
    p.write_text(data)
