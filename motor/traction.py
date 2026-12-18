"""Extract front and hind leg input to the righting network in MaleCNS v1.0.

All row indices refer to the same Traced CSR as the main simulation.
trumanHl is a lineage label, not an identification of the VT006878 cells.
"""

import json
from pathlib import Path

import numpy as np
from pyarrow import feather

root = Path(__file__).resolve().parents[1]
data = root / "native_fly/graph"
ptr, posts, counts = [np.load(data / (n + ".npy"), mmap_mode="r") for n in ("ptr", "post", "counts")]
pressure = json.loads((root / "motor/recovery.json").read_text())
movement = json.loads((root / "motor/projections.json").read_text())
neurons = movement["cells"]
annotations = feather.read_table(
    root / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns=["bodyId", "trumanHl", "somaNeuromere"],
)
tags = {
    i: (h, s) for i, h, s in zip(*(annotations[n].to_pylist() for n in annotations.column_names), strict=True)
}


def afferents(key):
    return [i for i in movement["groups"][key] if neurons[str(i)][5] in (0, 2)]


groups = {
    "legs": afferents("legCS"),
    "pad": afferents("contact"),
    "inter": pressure["groups"]["inter"],
    "leg": pressure["groups"]["leg"],
}
# The two parent lists serve different pathways in the locomotion model.
# When both project to the same recovery cells, the campaniform unit in
# their intersection must be included only once.
overlap = set(groups["pad"]) & set(groups["legs"])
assert {neurons[str(i)][0] for i in overlap} == {933318}
groups["pad"] = [i for i in groups["pad"] if i not in overlap]
assert sum(len(ids) for ids in groups.values()) == len(set().union(*groups.values()))
cells = {}
for label, ids in groups.items():
    for i in ids:
        if label == "inter":
            cells[str(i)] = pressure["cells"][str(i)]
            continue
        row = neurons[str(i)]
        lineage, segment = tags[row[0]]
        if label == "leg":
            assert segment == ["T1", "T2", "T3"][row[5]]
        assert row[2] in (1, 2)
        cells[str(i)] = row[:7] + [lineage]
edges = {}


def add(src, dst):
    to = {i: j for j, i in enumerate(groups[dst])}
    out = []
    for i, k in enumerate(groups[src]):
        for z in range(int(ptr[k]), int(ptr[k + 1])):
            target = to.get(posts[z])
            if target is not None:
                out.extend([target, i, int(counts[z])])
    edges[src + ">" + dst] = out


for src in ("legs", "pad"):
    for dst in ("inter", "leg"):
        add(src, dst)
add("inter", "inter")
motor = [cells[str(i)] for i in groups["leg"] if cells[str(i)][7] == "15B"]
assert [sum(x[5] == k for x in motor) for k in (0, 2)] == [56, 51]
db = {"groups": groups, "cells": cells, "edges": edges}
(root / "motor/traction.json").write_text(json.dumps(db, separators=(",", ":")) + "\n")
print("15B", len(motor), [(k, len(v) // 3, sum(v[2::3])) for k, v in edges.items()])
