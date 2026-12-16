"""Cross-check the portable tables and the literature controls, no downloads."""

import json, math, csv
from pathlib import Path

r = Path(__file__).resolve().parents[1]


def read(name):
    return json.loads((r / name).read_text())


old = read("ecology/circuits.json")
extra = read("endocrine/extra.json")
feeding = read("endocrine/feeding.json")
g = read("motor/projections.json")
cam = read("motor/retina.json")
cx = read("motor/compass.json")
learn = read("learning/mushroom.json")
tables = [old["cells"], extra["maleCells"], feeding["maleCells"], g["cells"], cx["cells"]]
alignment = {}
for table in tables:
    for i, info in table.items():
        assert alignment.setdefault(int(i), int(info[0])) == int(info[0]), i
assert len(alignment) == len(set(alignment.values()))
assert all(x not in alignment for x in cam["motion"] + cam["inhibitory"])
count = len(set(alignment) | set(cam["motion"]) | set(cam["inhibitory"]))
female = set(feeding["femaleCells"]) | {x[0] for x in extra["femaleCells"]}
assert len(female) == 78 and count == 11173
print("Unique input IDs", count, "male,", len(female), "female")
assert learn["channels"][0] == "DM1" and len(learn["channels"]) == 37
assert len(learn["pk"]) == 1342 and sum(map(len, learn["km"])) == 2725
for db in (g, cx):
    for key, t in db["edges"].items():
        a, b = key.split(">")
        assert len(t) % 3 == 0
        assert all(0 <= i < len(db["groups"][a]) for i in t[1::3])
        assert all(0 <= i < len(db["groups"][b]) for i in t[0::3])
        assert all(math.isfinite(x) for x in t)
assert all(isinstance(x, int) and x > 0 for t in g["edges"].values() for x in t[2::3])
assert len(g["rhythm"]["src"]) == 48
assert len(set(cam["bin"])) == 128 and len(cam["motion"]) == len(cam["bin"])
assert len(cam["lc"]) == 275 and len(cam["loom"]) == 542
assert cam["targets"] == g["groups"]["flow"]
assert sum(g["edges"]["drive>ifm"][2::3]) == 3435
assert sum(map(sum, feeding["contacts"]["in1>cem"])) == 1052
assert sum(map(sum, feeding["contacts"]["stn6>in1"])) == 287
assert len(feeding["male"]["ipc"]) == 16
assert len(cx["groups"]["epg"]) == 46 and len(cx["groups"]["steer"]) == 24
print("Extracted projections", len(g["edges"]), "central complex projections", len(cx["edges"]))
if (r / "native_fly/graph/nodes.csv").is_file():
    ids = [int(x["bodyId"]) for x in csv.DictReader((r / "native_fly/graph/nodes.csv").open())]
    assert all(ids[i] == bid for i, bid in alignment.items())
    seen = {ids[i] for i in [*alignment, *cam["motion"], *cam["inhibitory"]]}
    trained = set(sum(learn["ids"].values(), []))
    assert trained <= set(ids)
    print("With active learning branch", len(seen | trained), "unique male IDs")
