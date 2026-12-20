"""Candidate {FB5H,6H,7B} to R23E10 territories from Hulse et al., figures 48–50.
MaleCNS rows are matched by type; do not transfer hemibrain numeric IDs.
"""
from pathlib import Path
import csv, json, numpy as np

here = Path(__file__).resolve().parent
data = here.parent / "native_fly/graph"
out = [
    "FB6A_a",
    "FB6A_c",
    "FB6C_a",
    "FB6C_b",
    "FB6E",
    "FB6G",
    "FB6I",
    "FB6Z",
    "FB7A",
    "FB7K",
]
source = ["FB5H", "FB6H", "FB7B"]
cells = {}
groups = {"ppl": [], "fan": []}
for i, n in enumerate(csv.DictReader(open(data / "nodes.csv"))):
    if n["type"] not in out + source:
        continue
    cells[i] = [int(n["bodyId"]), n["type"]]
    groups["ppl" if n["type"] in source else "fan"].append(i)
ptr, q, w = [
    np.load(data / (f + ".npy"), mmap_mode="r") for f in ("ptr", "post", "counts")
]
edges = {}
for a, b in [("ppl", "fan"), ("fan", "ppl")]:
    ids = {int(j): k for k, j in enumerate(groups[b])}
    items = []
    for i, u in enumerate(groups[a]):
        hits = 0
        for k in range(ptr[u], ptr[u + 1]):
            if q[k] in ids:
                items.extend([ids[q[k]], i, int(w[k])])
                hits += int(w[k])
        if a == "ppl":
            print(cells[u], hits)
    edges[a + ">" + b] = items
    print(a, b, len(groups[a]), len(groups[b]), len(items) // 3, sum(items[2::3]))
(here / "ppl.json").write_text(
    json.dumps(dict(cells=cells, groups=groups, edges=edges), separators=(",", ":"))
    + "\n"
)
