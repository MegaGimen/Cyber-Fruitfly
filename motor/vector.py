"""Extract PFN and hDeltaB contacts from the same MaleCNS as Compass.

Columns and rooted side are anatomical annotations. No trajectories, goal
locations, preferred angles or trained coefficients are read here.
"""
from pathlib import Path
import sys
import json
import numpy as np
import pyarrow.feather as feather

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "ecology"))
from map import nodes, ptr, q, counts, side, sign, group

compass = json.loads((HERE / "compass.json").read_text())
groups = {k: compass["groups"][k] for k in ("epg", "delta")}
for k in ("PFNd", "PFNv", "hDeltaB", "PFR_a", "PFR_b"):
    groups[k] = group(k).tolist()
members = set(sum(groups.values(), []))
lookup = {int(nodes[i]["bodyId"]): i for i in members}
tbl = feather.read_table(
    HERE.parent / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns=["bodyId", "instance"],
    use_threads=False,
)
cells = {
    lookup[b]: [b, label, int(side[lookup[b]]), round(float(sign[lookup[b]]), 6)]
    for b, label in zip(tbl["bodyId"].to_pylist(), tbl["instance"].to_pylist())
    if b in lookup
}
assert set(cells) == members
edges = {}
for src, destinations in [
    ("epg", ["PFNd", "PFNv"]),
    ("delta", ["PFNd", "PFNv"]),
    ("PFNd", ["hDeltaB"]),
    ("PFNv", ["hDeltaB"]),
    ("hDeltaB", ["PFR_a", "PFR_b"]),
]:
    for dest in destinations:
        col = {j: i for i, j in enumerate(groups[dest])}
        pairs = {}
        for s, pre in enumerate(groups[src]):
            for i in range(ptr[pre], ptr[pre + 1]):
                if q[i] in col:
                    k = (col[q[i]], s)
                    pairs[k] = pairs.get(k, 0) + int(counts[i])
        edges[src + ">" + dest] = [
            v
            for (post, pre), count in sorted(pairs.items())
            for v in (post, pre, count)
        ]
        print(src, dest, len(pairs), sum(pairs.values()))
print(
    len(members),
    sum(len(v) // 3 for v in edges.values()),
    sum(sum(v[2::3]) for v in edges.values()),
)
(HERE / "vector.json").write_text(
    json.dumps(dict(cells=cells, groups=groups, edges=edges), separators=(",", ":"))
    + "\n"
)
