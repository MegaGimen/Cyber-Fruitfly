"""Independent physical input counts for the two sides of the
hygrosensory and pC1 connection. Unmodelled presynaptic contacts are
counted as load only. This file never reads room trajectories.
"""

import csv
import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.feather as pf

root = Path(__file__).resolve().parents[1]
stem = root / "thirst_circuit"
db = root / "native_fly/graph"


def read(name):
    return json.loads((stem / (name + ".json")).read_text())


base = read("circuit")["unified"]
project = read("court_inputs")
types = {"SMP389_b", "SLP330", "AOTU012", "WED125", "WED127"}
hy = [
    (x["idx"], x["bodyId"])
    for x in base["nodes"]
    if x["type"] in types and "hygro" in x["mods"]
]
panels = {"hygro": hy}
for key in ["pc", "pip", "pmp", "engage", "middle"]:
    panels[key] = [(i, project["cells"][str(i)][0]) for i in project["groups"][key]]
ids = dict(j for pairs in panels.values() for j in pairs)
with open(db / "nodes.csv") as stream:
    for idx, r in enumerate(csv.DictReader(stream)):
        if idx in ids:
            assert ids[idx] == int(r["bodyId"])
post, weights = [np.load(db / (f + ".npy"), mmap_mode="r") for f in ("post", "counts")]
assert post.shape == weights.shape
sums = np.zeros(165122, dtype=np.int64)
for start in range(0, len(post), 250000):
    a = slice(start, start + 250000)
    sums += np.bincount(post[a], weights=weights[a], minlength=len(sums)).astype(
        np.int64
    )
obj = {
    "columns": ["globalIndex", "bodyId", "allIncomingContacts"],
    "specimen": project["specimen"],
}
for k, pairs in panels.items():
    obj[k] = [[i, x, int(sums[i])] for i, x in pairs]
    assert all(y[2] > 0 for y in obj[k])
    print(k, len(pairs), sum(v[2] for v in obj[k]))
# SMP389_b was the dominant route identified by the differential recording.
# Include both excitatory and inhibitory partners that have >=20 inputs
# from this sensory subgraph and >=20 outputs to the corresponding pair.
ptr = np.load(db / "ptr.npy", mmap_mode="r")
sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f4")


def forward(i):
    a, b = int(ptr[i]), int(ptr[i + 1])
    return zip(post[a:b].tolist(), weights[a:b].tolist())


all_nodes = (
    base["nodes"] + read("afferents")["nodes"] + read("segmental_taste")["nodes"]
)
loc = {n["idx"]: k for k, n in enumerate(all_nodes)}
sensors = {i for i, j in loc.items() if "hygro" in all_nodes[j]["mods"]}
receivers = {i for i in sensors if all_nodes[loc[i]]["type"] == "SMP389_b"}
assert len(receivers) == 2
incoming = Counter()
for i in sensors:
    for j, n in forward(i):
        incoming[j] += n
threshold = 20
hits = {
    i
    for i, n in incoming.items()
    if n >= threshold and sum(w for j, w in forward(i) if j in receivers) >= threshold
}
external = {}
launch = read("recruitment")
for j, i in enumerate(launch["local"]):
    if i not in loc:
        external[i] = ("launch", j, launch["ids"][j][0])
for j, (i, uid) in enumerate(panels["middle"]):
    assert i not in external and i not in loc
    external[i] = ("court", j, uid)
new = hits - loc.keys() - external.keys()
other = set()
for name in [
    "wing_power",
    "engagement",
    "maintenance",
    "direction",
    "display",
    "axillary",
    "social",
    "../motor/initiation",
    "../motor/projections",
    "../motor/periphery",
    "../motor/grooming",
    "../motor/thoracic-groom",
    "../reproduction/male",
]:
    other.update(*read(name)["groups"].values())
assert not (new & other), new & other
catalog = {}
with open(db / "nodes.csv") as f:
    for idx, r in enumerate(csv.DictReader(f)):
        if idx in new:
            assert r["superclass"] == "cb_intrinsic"
            catalog[idx] = (int(r["bodyId"]), r["type"])
source = pf.read_table(
    root / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns=["bodyId", "rootSide", "somaSide", "flywireType"],
    memory_map=True,
    use_threads=False,
)
rows = source.filter(
    pc.is_in(source["bodyId"], value_set=pa.array([v[0] for v in catalog.values()]))
)
annotations = {r["bodyId"]: r for r in rows.to_pylist()}
nodes = []
for i, (uid, t) in catalog.items():
    tag = annotations[uid]
    nodes.append(
        {
            "idx": i,
            "bodyId": uid,
            "type": t,
            "side": tag["rootSide"] or tag["somaSide"] or "U",
            "fw": tag["flywireType"],
            "sign": float(sign[i]),
            "mods": ["hygro", "humidityInput"],
        }
    )
idx = loc | {a["idx"]: len(loc) + k for k, a in enumerate(nodes)}
edges = []
cross = []
used = set()
for i in sorted(sensors | new | hits):
    for j, n in forward(i):
        if j == i or not (j in new or (j in receivers and i not in loc)):
            continue
        assert (i, j) not in used
        used.add((i, j))
        if i in external:
            cross.append([*external[i], idx[j], float(sign[i]), n])
        else:
            edges.append([idx[i], idx[j], n])
loads = [[idx[i], int(sums[i])] for i in sorted(receivers | new)]
obj["convergence"] = {
    "minimum": threshold,
    "base": len(loc),
    "nodes": nodes,
    "edges": edges,
    "cross": cross,
    "loads": loads,
}
print(
    "registered",
    len(hits),
    "new",
    len(new),
    "internal",
    len(edges),
    "shared",
    len(cross),
    "contacts",
    sum(v[-1] for v in edges + cross),
)
out = stem / "dendrite.json"
txt = json.dumps(obj, separators=(",", ":")) + "\n"
if "--check" in sys.argv:
    assert out.read_text() == txt
else:
    out.write_text(txt)
