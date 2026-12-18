"""Candidate mechanosensory paths to shared wing and leg premotor cells."""

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ecology"))
from map import counts, incoming, nodes, outflow, ptr, q, side, sign, typ

ROOT = Path(__file__).resolve().parents[1]

base = json.loads((ROOT / "motor/projections.json").read_text())
sensors = json.loads((ROOT / "fly-brain/public/data/bodymap.json").read_text())["sensors"]
antenna = pd.read_feather(
    ROOT / "doomfly/connectome_data/malecns_v1/annotations.feather", columns=["bodyId", "rootSide"]
).set_index("bodyId")
s = np.array([i for x in sensors if x["kind"] == "body_contact" for i in x["idx"]])
root = [int(nodes[i]["bodyId"]) for i in s]
sides = np.array([1 if v == "L" else 2 if v == "R" else 0 for v in antenna.loc[root].rootSide])
assert (sides != 0).all()
vnc = np.array([r["superclass"] == "vnc_intrinsic" for r in nodes])
m = np.array([i for i in base["groups"]["legMN"] if base["cells"][str(i)][5] in (0, 2)])
wing = np.array(base["groups"]["steerMN"])
p = np.flatnonzero(vnc & (outflow(s) > 0) & (incoming(m) > 0) & (incoming(wing) > 0))
g = {"skin": s, "inter": p, "leg": m, "wing": wing}
cells = {
    str(i): [int(nodes[i]["bodyId"]), str(typ[i]), int(side[i]), round(float(sign[i]), 6)]
    for i in np.concatenate(list(g.values()))
}
for i, k in zip(s, sides):
    cells[str(i)][2] = int(k)
edges = {}
for a, b in [("skin", "inter"), ("inter", "leg"), ("inter", "wing")]:
    cols = {i: j for j, i in enumerate(g[b])}
    edge = []
    for k, i in enumerate(g[a]):
        for z in range(ptr[i], ptr[i + 1]):
            if q[z] in cols:
                edge.extend([cols[q[z]], k, int(counts[z])])
    edges[a + ">" + b] = edge
db = {"groups": {k: v.tolist() for k, v in g.items()}, "cells": cells, "edges": edges}
print(len(cells), [(link, len(e) // 3, sum(e[2::3])) for link, e in edges.items()])
(ROOT / "motor/recovery.json").write_text(json.dumps(db, separators=(",", ":")) + "\n")
