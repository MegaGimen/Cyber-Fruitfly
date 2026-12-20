"""Retain every MaleCNS v1 L3→Tm9 contact, using column-independent light."""
from pathlib import Path
import csv, hashlib, sys, json, collections
import numpy as np

here = Path(__file__).resolve().parent
repo = here.parent
graph = repo / "native_fly/graph"
data = repo / "fly-brain/public/data"
g = {"L3": [], "Tm9": []}
cells = {}
nt = np.memmap(data / "ntsign.bin", dtype="<f4", mode="r")
sd = np.memmap(
    data / "neurons.bin",
    dtype="u1",
    offset=8 + len(nt) * 32,
    shape=(len(nt),),
    mode="r",
)
with (graph / "nodes.csv").open() as h:
    for i, n in enumerate(csv.DictReader(h)):
        k = n["type"]
        if k in g:
            g[k].append(i)
            cells[i] = [int(n["bodyId"]), k, int(sd[i]), float(nt[i])]
ptr, post, counts = [
    np.load(graph / (key + ".npy"), mmap_mode="r") for key in ["ptr", "post", "counts"]
]
targets = {t: i for i, t in enumerate(g["Tm9"])}
e = []
for j, u in enumerate(g["L3"]):
    for k in range(ptr[u], ptr[u + 1]):
        if (t := targets.get(post[k])) is not None:
            e.extend([t, j, int(counts[k])])
print(
    "Types",
    [
        (k, len(v), collections.Counter(round(cells[i][3]) for i in v))
        for k, v in g.items()
    ],
)
print(
    "Pairs",
    len(e) // 3,
    "contacts",
    sum(e[2::3]),
    "L3 with output",
    len(set(e[1::3])),
    "Tm9 with input",
    len(set(e[0::3])),
)
assert len(set((i, j) for i, j in zip(e[::3], e[1::3]))) == len(e) // 3
x = {
    "source": "MaleCNS v1 traced",
    "nodesSHA": hashlib.sha256((graph / "nodes.csv").read_bytes()).hexdigest(),
    "groups": g,
    "cells": cells,
    "edges": {"L3>Tm9": e},
}
path = here / "columns.json"
value = json.dumps(x, separators=(",", ":")) + "\n"
if "--check" in sys.argv:
    assert path.read_text() == value
else:
    path.write_text(value)
