"""Bounded-memory extraction of the compound-eye luminance preparation.

Retain all direct contacts between each specified population pair. No
reference to movement outcomes or prespecified currents is used to select
the cells. The four photometric channels act before T4/T5.
"""
from pathlib import Path
import csv, sys, json, mmap
import numpy as np

root = Path(__file__).resolve().parents[1]
d = root / "native_fly/graph"
aux = root / "fly-brain/public/data"
ptr, to, counts = [
    np.load(d / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
]
n = len(ptr) - 1
sign = np.memmap(aux / "ntsign.bin", mode="r", dtype="<f4")
side = np.memmap(aux / "neurons.bin", mode="r", offset=8 + 32 * n, dtype="u1", shape=n)
labels = ["Mi1", "Tm3", "Tm1", "Tm2"]
directions = [s + t for s in ("T4", "T5") for t in "abcd"]
classes = ["visual_projection", "descending_neuron", "vnc_intrinsic"]
codes = {k: i + 1 for i, k in enumerate(classes)}
kind = np.zeros(n, dtype="u1")
first = []
second = []
with (d / "nodes.csv").open() as stream:
    for i, row in enumerate(csv.DictReader(stream)):
        kind[i] = codes.get(row["superclass"], 0)
        if row["type"] in labels:
            first.append(i)
        if row["type"] in directions:
            second.append(i)


def drop():
    for a in (to, counts):
        a._mmap.madvise(mmap.MADV_DONTNEED)


def out(inputs):
    mask = np.zeros(n, dtype=bool)
    for j, k in enumerate(inputs):
        mask[to[ptr[k] : ptr[k + 1]]] = True
        if j % 500 == 499:
            drop()
    drop()
    return mask


def select(mask, k):
    return np.flatnonzero(mask & (kind == codes[k])).tolist()


def reaches(group, dst):
    membership = np.zeros(n, dtype=bool)
    membership[dst] = True
    a = []
    for j, i in enumerate(group):
        if np.any(membership[to[ptr[i] : ptr[i + 1]]]):
            a.append(i)
        if j % 500 == 499:
            drop()
    drop()
    return a


motors = json.loads((root / "motor/projections.json").read_bytes())
last = motors["groups"]["steerMN"]
projected = out(second)
third = select(projected, "visual_projection")
dn = select(projected | out(third), "descending_neuron")
mid = reaches(select(out(dn), "vnc_intrinsic"), last)
dn = reaches(dn, last + mid)
third = reaches(third, dn)
groups = {
    "medulla": first,
    "detectors": second,
    "visual": third,
    "dn": dn,
    "vnc": mid,
    "steerMN": last,
}
keys = set(k for a in groups.values() for k in a)
cells = {}
with (d / "nodes.csv").open() as stream:
    for i, row in enumerate(csv.DictReader(stream)):
        if i in keys:
            cells[i] = [int(row["bodyId"]), row["type"], int(side[i]), float(sign[i])]
for i in last:
    assert cells[i][:2] == motors["cells"][str(i)][:2]
    cells[i] = motors["cells"][str(i)][:4]
print("Cell counts", {k: len(a) for k, a in groups.items()}, flush=True)
names = [
    "medulla>detectors",
    "detectors>visual",
    "detectors>dn",
    "visual>dn",
    "dn>vnc",
    "dn>steerMN",
    "vnc>steerMN",
]


def link(path):
    a, b = path.split(">")
    loc = np.full(n, -1, dtype=np.int32)
    loc[groups[b]] = np.arange(len(groups[b]))
    edges = []
    for j, k in enumerate(groups[a]):
        s = slice(ptr[k], ptr[k + 1])
        u = loc[to[s]]
        v = counts[s]
        for i in np.flatnonzero(u >= 0):
            edges.extend([int(u[i]), j, int(v[i])])
        if j % 500 == 499:
            drop()
    drop()
    print(path, len(edges) // 3, sum(edges[2::3]), flush=True)
    return edges


data = {"groups": groups, "cells": cells, "edges": {name: link(name) for name in names}}
s = json.dumps(data, separators=(",", ":")) + "\n"
file = Path(__file__).with_name("facets.json")
if "--check" in sys.argv:
    assert file.read_text() == s
else:
    file.write_text(s)
