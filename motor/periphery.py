"""Thermal and humidity afferents and a separate premotor brake in MaleCNS.
The 2-hop VP projection to DNa02 is a candidate, not a functional assignment.
"""

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ecology"))
from map import counts, group, incoming, nodes, outflow, ptr, q, side, sign, typ

ROOT = Path(__file__).resolve().parents[1]

table = pd.read_feather(
    ROOT / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns=["bodyId", "rootSide", "entryNerve"],
).set_index("bodyId")
roots = table.loc[[int(n["bodyId"]) for n in nodes]].rootSide.to_numpy()
sides = np.where(roots == "L", 1, np.where(roots == "R", 2, side))
groups = {}


def add(k, ids):
    ids = np.asarray(ids, dtype=int)
    groups[k] = ids[np.lexsort((ids, sides[ids], typ[ids]))]
    return groups[k]


channels = ["TRN_VP2", "TRN_VP3a", "HRN_VP4", "HRN_VP5"]
receptors = group(*channels)
receptors = add("receptors", receptors[np.isin(roots[receptors], ["L", "R"])])
vpn = add("pn", np.where(np.char.startswith(typ, "VP") & (outflow(receptors) > 0))[0])
turn = add("dNa02", group("DNa02"))
inter = add("bridge", np.where((outflow(vpn) > 0) & (incoming(turn) > 0))[0])
add("pfl2", group("PFL2"))
add("lal", group("LAL073"))
add("speed", group("DNg100"))
add("dNg13", group("DNg13"))
add("dNa03", group("DNa03"))
add("halt", group("GNG458"))
add("pip", group("pIP10"))
pmp = add("pmp", group("pMP2"))
target = incoming(pmp)
# Preserve the LC order used by the retinotopic receptive fields.
movement = json.loads((ROOT / "motor/projections.json").read_text())["groups"]
groups["lc"] = np.array(movement["lc"])
groups["vertical"] = np.array(movement["vertical"])
groups["bank"] = np.array(movement["bank"])
jo = add(
    "jo",
    np.flatnonzero(
        (np.char.startswith(typ, "JO-C") | np.char.startswith(typ, "JO-E")) & np.isin(roots, ["L", "R"])
    ),
)
bodymap = json.loads((ROOT / "fly-brain/public/data/bodymap.json").read_text())
ant = add("ant", [i for m in bodymap["muscles"] if m["actuator"].startswith("antenna_") for i in m["idx"]])
reach = incoming(np.r_[ant, groups["vertical"], groups["bank"]])
area = np.char.startswith(typ, "AMMC") | np.char.startswith(typ, "WED")
add("windIN", np.where((outflow(jo) > 0) & (reach > 0) & area)[0])
add("songIN", np.flatnonzero((outflow(groups["lc"]) > 0) & (target > 0)))
add("pcSong", np.flatnonzero(np.char.startswith(typ, "pC1_") & (target > 0)))
add("dpr", group("dPR1"))
add("vpr", group("vPR6"))
add("tn", np.flatnonzero(np.char.startswith(typ, "TN1a_")))
add("hg", group("hg1 MN", "hg3 MN", "hg4 MN"))


def project(src, dst):
    inputs = groups[src]
    outputs = groups[dst]
    col = {j: r for r, j in enumerate(outputs)}
    entries = []
    for c, i in enumerate(inputs):
        for k in range(ptr[i], ptr[i + 1]):
            if q[k] in col:
                entries.extend([col[q[k]], c, int(counts[k])])
    assert entries
    return entries


links = [
    "receptors>pn",
    "pn>bridge",
    "bridge>dNa02",
    "pfl2>lal",
    "lal>speed",
    "lal>dNg13",
    "lal>dNa03",
    "halt>speed",
]
links += [
    "pip>tn",
    "pip>dpr",
    "pip>vpr",
    "dpr>vpr",
    "dpr>tn",
    "vpr>vpr",
    "tn>tn",
    "vpr>hg",
    "tn>hg",
    "dpr>hg",
]
links += ["lc>songIN", "songIN>pmp", "pcSong>pmp", "pip>pmp", "pmp>pip", "pmp>dpr", "pmp>tn", "pmp>vpr"]
links += ["jo>windIN", "jo>ant", "jo>vertical", "windIN>ant", "windIN>vertical", "windIN>bank"]
edges = {k: project(*k.split(">")) for k in links}
cells = {
    str(i): [int(nodes[i]["bodyId"]), str(typ[i]), int(sides[i]), round(float(sign[i]), 6)]
    for i in np.unique(np.concatenate(list(groups.values())))
}
data = {
    "channels": channels,
    "cells": cells,
    "groups": {k: v.tolist() for k, v in groups.items()},
    "edges": edges,
}
(ROOT / "motor/periphery.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")
print(len(cells), [(k, len(v)) for k, v in groups.items()])
print([(k, len(v) // 3, sum(v[2::3])) for k, v in edges.items()])
