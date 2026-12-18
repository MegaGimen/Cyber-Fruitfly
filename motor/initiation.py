"""Candidate initiation network. Select by anatomy before simulating behaviour.

The LTct experiment is informed by Cheong et al. but uses the MaleCNS
specimen throughout. No behavioural labels or trajectories are used here.
"""

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ecology"))
from map import counts, group, incoming, nodes, outflow, ptr, q, side, sign, typ

ROOT = Path(__file__).resolve().parents[1]

meta = pd.read_feather(
    ROOT / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns=["bodyId", "mancGroup", "rootSide"],
).set_index("bodyId")
meta = meta.loc[[int(x["bodyId"]) for x in nodes]]
g = {}


def load(name, keys):
    data = json.loads((ROOT / "motor" / (name + ".json")).read_text())
    for k in keys:
        g[k] = np.array(data["groups"][k])


load("projections", ["lc", "lh", "long", "ifm", "jump", "steerMN", "tect", "restrict", "raise"])
load("compass", ["steer"])
load("periphery", ["lal", "halt"])
g["upper"] = group("AN19B001")
g["lower"] = group("AN18B001")
g["inhibit"] = group("AN05B006")
g["legIN"] = group("IN07B023", "IN21A026", "IN21A027")
g["oct"] = np.flatnonzero(np.char.startswith(typ, "OA-"))
g["relay"] = group("IN11B013", "IN19B008")
# Positive transmitter prediction and convergent anatomical reach to both
# wing and leg branches. Thresholds are groupwise contact counts. Keep the
# already modelled visual long-mode escape cells as a separate population.
desc = np.array([n["superclass"] == "descending_neuron" for n in nodes])
drive = np.flatnonzero(
    desc & (sign > 0) & (incoming(g["upper"]) > 30) & (incoming(np.r_[g["lower"], g["legIN"]]) > 20)
)
g["drive"] = np.setdiff1d(drive, g["long"])
# No upstream direct concentration or target coordinates. Retain two-hop
# projection candidates from LH, PFL3 and LC10a to the selected DNs.
reach = incoming(g["drive"])
central = np.array([n["superclass"] == "cb_intrinsic" for n in nodes])
for s in ["lc", "lh", "steer"]:
    g[s + "IN"] = np.flatnonzero(central & (outflow(g[s]) > 0) & (reach > 0))


def connect(src, dst):
    dest = {i: j for j, i in enumerate(g[dst])}
    e = []
    for k, i in enumerate(g[src]):
        for z in range(ptr[i], ptr[i + 1]):
            if q[z] in dest:
                e.extend([dest[q[z]], k, int(counts[z])])
    if e:
        edges[src + ">" + dst] = e


edges = {}
for s in ["lc", "lh", "steer"]:
    connect(s, s + "IN")
    connect(s + "IN", "drive")
for s in ["lal", "halt", "oct", "drive", "steer", "lh", "lc"]:
    connect(s, "drive")
for s in ["drive", "long", "inhibit"]:
    for t in ["upper", "lower", "legIN", "inhibit", "jump"]:
        connect(s, t)
connect("lower", "legIN")
connect("legIN", "legIN")
connect("legIN", "jump")
for dst in ["relay", "tect", "restrict", "ifm", "steerMN"]:
    connect("upper", dst)
for s in ["relay", "tect", "restrict", "drive"]:
    for t in ["ifm", "steerMN"]:
        connect(s, t)
cells = {}
for i in np.unique(np.concatenate(list(g.values()))):
    v = meta.mancGroup.iloc[i]
    cells[str(i)] = [
        int(nodes[i]["bodyId"]),
        str(typ[i]),
        int(side[i]),
        round(float(sign[i]), 6),
        int(v) if np.isfinite(v) else None,
    ]
out = {"groups": {k: v.tolist() for k, v in g.items()}, "cells": cells, "edges": edges}
(ROOT / "motor/initiation.json").write_text(json.dumps(out, separators=(",", ":")) + "\n")
print(len(cells), {k: len(v) for k, v in g.items()})
print([(k, len(v) // 3, sum(v[2::3])) for k, v in edges.items()])
