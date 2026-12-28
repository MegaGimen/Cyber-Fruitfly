"""Disynaptic afferents and premotor contacts on third axillary motor neurons.
Record both signs regardless of whether the resulting activation fits the
hypothesis. Retain the owner of any cell already used by an active pathway.
"""

import argparse
import csv
import json
from collections import Counter
from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.feather as pf

root = Path(__file__).resolve().parents[1]
p = argparse.ArgumentParser()
p.add_argument("--check", action="store_true")
check = p.parse_args().check


def read(name):
    return json.loads((root / name).read_text())


ids = []
labels = []
db = root / "native_fly/graph"
with (db / "nodes.csv").open() as fi:
    for row in csv.DictReader(fi):
        ids.append(int(row["bodyId"]))
        labels.append(row["type"])
sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f4")
ptr, post, count = [
    np.load(db / (s + ".npy"), mmap_mode="r") for s in ["ptr", "post", "counts"]
]


def forward(i):
    a, b = int(ptr[i]), int(ptr[i + 1])
    return zip(post[a:b].tolist(), count[a:b].tolist())


wing = read("thirst_circuit/wing_power.json")
flight = read("motor/projections.json")["groups"]
maps = {}
groups = {k: list(v) for k, v in wing["groups"].items()}
for k in (
    "haltere",
    "legCS",
    "wingsIN",
    "dvmIN",
    "steerIN",
    "contactIN",
    "psi",
    "gfc",
    "chin",
):
    # One tarsal load afferent also has an address in the leg solver.
    covered = set().union(*groups.values())
    maps[k] = [i for i, j in enumerate(flight[k]) if j not in covered]
    groups[k] = [flight[k][i] for i in maps[k]]
for k in ["inhibit", "lower", "legIN"]:
    v = read("motor/initiation.json")["groups"][k]
    covered = set().union(*groups.values())
    maps[k] = [i for i, j in enumerate(v) if j not in covered]
    groups[k] = [v[z] for z in maps[k]]
owned = set().union(*flight.values()) | set().union(*groups.values())
for k in ["display", "social", "direction", "engagement", "maintenance", "recruitment"]:
    f = read("thirst_circuit/" + k + ".json")
    owned.update(*f.get("groups", {}).values())
    owned.update(f.get("local", []))
owned.update(n["idx"] for n in read("thirst_circuit/circuit.json")["unified"]["nodes"])
targets = {j for j, t in enumerate(labels) if t in ["iii1 MN", "iii3 MN"]}
side = {}
tab = pf.read_table(
    root / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns=["bodyId", "type", "somaSide"],
    memory_map=True,
    use_threads=False,
)
for row in tab.filter(
    pc.is_in(tab["bodyId"], value_set=pa.array([ids[j] for j in targets]))
).to_pylist():
    side[ids.index(row["bodyId"])] = ["L", "R"].index(row["somaSide"])
del tab
for k in ["iii1", "iii3"]:
    groups[k] = sorted([j for j in targets if labels[j] == k + " MN"], key=side.get)
    assert [side[j] for j in groups[k]] == [0, 1]
assert not owned & targets
selected = set()
for src in (
    "moon",
    "contact",
    "wingCS",
    "haltere",
    "legCS",
    "drive",
    "boost",
    "raise",
    "start",
    "land",
    "vertical",
    "swerve",
):
    counts = Counter()
    for i in groups[src]:
        for j, n in forward(i):
            if i != j:
                counts[j] += n
    for i, n in counts.items():
        if n < 20 or i in owned or not labels[i].startswith(("IN", "AN", "DN")):
            continue
        if sum(w for j, w in forward(i) if j in targets) >= 20:
            selected.add(labels[i])
groups["pre"] = [j for j, t in enumerate(labels) if t in selected and j not in owned]
owner = {i: (k, z) for k, v in groups.items() for z, i in enumerate(v)}
assert len(owner) == sum(map(len, groups.values()))
edges = {}
for i, (k, z) in owner.items():
    if i in targets:
        continue
    for j, n in forward(i):
        if i == j or j not in owner:
            continue
        dst, y = owner[j]
        if j in targets or (dst == "pre" and k != "pre"):
            edges.setdefault(k + ">" + dst, []).extend([y, z, n])
assert "IN06B019" in selected
# State of the prior receivers remains in their original preparations.
used = {name.split(">")[0] for name in edges} | {"pre", "iii1", "iii3"}
groups = {k: v for k, v in groups.items() if k in used}
cells = {
    i: [ids[i], labels[i], side.get(i, -1), float(sign[i])]
    for group in groups.values()
    for i in group
}
raw = {
    "specimen": "MaleCNS v1.0",
    "threshold": 20,
    "groups": groups,
    "cells": cells,
    "edges": edges,
    "maps": {k: v for k, v in maps.items() if k in used},
}
data = json.dumps(raw, allow_nan=False, separators=(",", ":")) + "\n"
file = root / "thirst_circuit/axillary.json"
if check:
    assert data == file.read_text()
else:
    file.write_text(data)
print(
    "pre",
    len(groups["pre"]),
    "groups",
    list(groups),
    "edges",
    sum(len(r) // 3 for r in edges.values()),
    "contacts",
    sum(sum(r[2::3]) for r in edges.values()),
)
for name in ("moon>pre", "pre>iii1", "pre>iii3"):
    u, v = name.split(">")
    r = edges[name]
    print(
        name,
        [
            (ids[groups[u][i]], ids[groups[v][j]], n)
            for j, i, n in zip(r[::3], r[1::3], r[2::3])
            if "IN06B019" in [labels[groups[u][i]], labels[groups[v][j]]]
        ],
    )
