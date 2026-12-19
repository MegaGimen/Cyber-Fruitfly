"""Cross-check the portable tables and the literature controls, no downloads."""

import csv
import gzip
import json
import math
import struct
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
print("Original table union", count, "male,", len(female), "female")
extensions = [
    read("motor/" + k + ".json")
    for k in ("periphery", "grooming", "initiation", "recovery", "jump-map", "oral", "thermal", "traction")
]
for db in extensions:
    for i, info in db["cells"].items():
        assert alignment.setdefault(int(i), int(info[0])) == int(info[0]), i
mapping = read("docs/cns/index.json")
data = gzip.decompress((r / "docs/cns" / mapping["nodes"]["file"]).read_bytes())
n = mapping["n"]
assert struct.unpack_from("<4sII", data) == (b"CFN1", 165122, 25563197)
packed_ids = struct.unpack_from(f"<{n}I", data, 16 + 4 * n)
assert all(packed_ids[i] == bid for i, bid in alignment.items())
assert len(set(packed_ids)) == n
# Independent experimental tables are outside the historical 0.4 union.
for src in ("water", "dp1m"):
    db = read(f"motor/{src}.json")
    assert all(packed_ids[int(i)] == row[0] for i, row in db["cells"].items())
    for name, entries in db["edges"].items():
        a, b = (db["groups"][key] for key in name.split(">"))
        assert len(entries) % 3 == 0
        for i, j, count in zip(entries[::3], entries[1::3], entries[2::3]):
            assert 0 <= i < len(b) and 0 <= j < len(a) and count > 0
local = {packed_ids[i] for i in [*alignment, *cam["motion"], *cam["inhibitory"]]}
learned = {i for group in learn["ids"].values() for i in group}
assert learned <= set(packed_ids)
assert (len(local), len(local | learned)) == (14342, 17688)
print("New table union", len(local), "with learning", len(local | learned), "whole graph", n)
front = read("motor/front.json")
frontal = front["fields"] + front["lamina"]
assert all(packed_ids[item[0]] == item[1] for item in frontal)
front_ids = {item[1] for item in frontal}
assert (len(front_ids), len(local | front_ids), len(local | learned | front_ids)) == (256, 14598, 17944)
assert all(
    0 <= i < len(front["fields"]) and 0 <= k < len(front["lamina"]) and count > 0
    for i, k, count in front["links"]
)
eye_calibration = read("results/world/contrast-reference.json")
assert [v["peakToHalfS"] for v in eye_calibration["steps"]] == [1.5, 1.4, 1.6, 1.5]
assert eye_calibration["medianHalfLifeS"] == 1.5
print(
    "Including the frontal contrast branch",
    len(local | front_ids),
    "with learning",
    len(local | front_ids | learned),
)
assert learn["channels"][0] == "DM1" and len(learn["channels"]) == 37
assert len(learn["pk"]) == 1342 and sum(map(len, learn["km"])) == 2725
for db in (g, cx, *extensions):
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
    if __package__:
        from .duration_report import pools
    else:
        from duration_report import pools
    assert pools() == read("results/world/flight-pools.json")
    with (r / "native_fly/graph/nodes.csv").open() as source:
        assert {int(row["bodyId"]) for row in csv.DictReader(source) if row["type"] == "AVLP476"} == {
            529811,
            10898,
        }
    ids = [int(x["bodyId"]) for x in csv.DictReader((r / "native_fly/graph/nodes.csv").open())]
    assert tuple(ids) == packed_ids
    assert all(ids[i] == bid for i, bid in alignment.items())
    seen = {ids[i] for i in [*alignment, *cam["motion"], *cam["inhibitory"]]}
    trained = {i for group in learn["ids"].values() for i in group}
    assert trained <= set(ids)
    print("With active learning branch", len(seen | trained), "unique male IDs")
