"""NPFL1-I and downstream routes implicated in water valuation.

Read only indexed rows of the same male specimen. The original counts
say nothing about peptide receptor expression or peptide release timing.
"""
from pathlib import Path
import sys, json
import numpy as np

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent / "ecology"))
from map import nodes, typ, group, sign, side, ptr, q, counts

groups = {
    "itp": group("ITP").tolist(),
    "npf": group("NPFL1-I").tolist(),
    "smp": group("SMP108").tolist(),
    "mbon": group("MBON35").tolist(),
    "beta": group("PAM02", "PAM05", "PAM06").tolist(),
    "gamma": group("PAM08").tolist(),
}
cells = {
    int(i): [int(nodes[i]["bodyId"]), typ[i], int(side[i]), float(sign[i])]
    for ids in groups.values()
    for i in ids
}
edges = {}
for src, dst in [
    ("npf", "smp"),
    ("npf", "mbon"),
    ("mbon", "npf"),
    ("smp", "beta"),
    ("smp", "gamma"),
    ("npf", "beta"),
]:
    h = {i: j for j, i in enumerate(groups[dst])}
    values = []
    for j, i in enumerate(groups[src]):
        for k in range(ptr[i], ptr[i + 1]):
            if q[k] in h:
                values.extend([h[q[k]], j, int(counts[k])])
    print(src, dst, len(values) // 3, sum(values[2::3]))
    edges[src + ">" + dst] = values
(here / "thirst.json").write_text(
    json.dumps(dict(cells=cells, groups=groups, edges=edges), separators=(",", ":"))
    + "\n"
)
