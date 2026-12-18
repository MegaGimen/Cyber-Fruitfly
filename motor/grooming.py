"""Extract a candidate anterior grooming circuit from the same MaleCNS graph."""

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ecology"))
from map import counts, group, incoming, nodes, outflow, ptr, q, side, sign, typ

ROOT = Path(__file__).resolve().parents[1]

ann = pd.read_feather(
    ROOT / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns=["bodyId", "rootSide", "entryNerve"],
).set_index("bodyId")
ann = ann.loc[[int(row["bodyId"]) for row in nodes]]
role = np.array([row["superclass"] for row in nodes])
motor = json.loads((ROOT / "motor/projections.json").read_text())
# BM with an antennal entry nerve and JO-C/E/F provide distinct mechanosensory
# inputs. We do not assume that every antennal afferent responds to debris.
sensory = np.flatnonzero(
    (ann.entryNerve.to_numpy() == "AN")
    & (
        (typ == "BM")
        | np.char.startswith(typ, "JO-F")
        | np.char.startswith(typ, "JO-C")
        | np.char.startswith(typ, "JO-E")
    )
)
dn = group("DNg07", "DNg08")
central = np.flatnonzero((role == "cb_intrinsic") & (outflow(sensory) > 0) & (incoming(dn) > 0))
mn = np.array([i for i in motor["groups"]["legMN"] if motor["cells"][str(i)][5] == 0])
in_mn = incoming(mn)
premotor = np.flatnonzero((role == "vnc_intrinsic") & (outflow(dn) > 0) & (in_mn > 0))
hemi = np.char.startswith(typ, "IN13A") | np.char.startswith(typ, "IN13B")
# Keep the directly recruited 13A cells in the premotor group.
inter = np.setdiff1d(np.flatnonzero(hemi & (in_mn > 0) & (outflow(premotor) > 0)), premotor)
groups = {"sensory": sensory, "central": central, "dn": dn, "premotor": premotor, "inter": inter, "motor": mn}
cells = {}
for i in np.concatenate(list(groups.values())):
    assert str(i) not in cells
    s = int(side[i])
    if role[i] == "cb_sensory":
        s = {"L": 1, "R": 2}[ann.rootSide.iloc[i]]
    cells[str(i)] = [int(nodes[i]["bodyId"]), str(typ[i]), s, round(float(sign[i]), 6)]


def contacts(a, b):
    dest = {i: j for j, i in enumerate(groups[b])}
    triples = []
    for k, i in enumerate(groups[a]):
        for z in range(ptr[i], ptr[i + 1]):
            if q[z] in dest:
                triples.extend([dest[q[z]], k, int(counts[z])])
    assert triples
    return triples


links = [
    "sensory>central",
    "sensory>dn",
    "central>dn",
    "dn>premotor",
    "premotor>inter",
    "inter>inter",
    "premotor>motor",
    "inter>motor",
]
edges = {link: contacts(*link.split(">")) for link in links}
db = {"groups": {k: v.tolist() for k, v in groups.items()}, "cells": cells, "edges": edges}
print(len(cells), [(link, len(e) // 3, sum(e[2::3])) for link, e in edges.items()])
(ROOT / "motor/grooming.json").write_text(json.dumps(db, separators=(",", ":")) + "\n")
