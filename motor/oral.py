"""Subset of direct male labellar and pharyngeal sensory-to-motor contacts.

Uses the same Traced CSR ordering as the published whole graph. The
anterior pharyngeal sensory set is defined by annotation only. We do not
equate it with an individual md-C cell or with the female StN set.
"""

import csv
import json
from pathlib import Path

import numpy as np
from pyarrow import feather

root = Path(__file__).resolve().parents[1]
raw = root / "native_fly/graph"
pub = root / "fly-brain/public/data"
with (raw / "nodes.csv").open() as source:
    rows = [(int(r["bodyId"]), r["type"]) for r in csv.DictReader(source)]
meta = feather.read_table(
    root / "doomfly/connectome_data/malecns_v1/annotations.feather", columns=["bodyId", "rootSide"]
)
sides = dict(zip(meta.column("bodyId").to_pylist(), meta.column("rootSide").to_pylist()))
side = np.fromfile(pub / "neurons.bin", "u1", offset=8 + len(rows) * 32, count=len(rows))
sign = np.fromfile(pub / "ntsign.bin", "<f4")
ptr, posts, counts = [np.load(raw / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")]


def group(*names):
    return [i for i, (_, t) in enumerate(rows) if t in names]


groups = {
    "bristle": group("BM_Taste"),
    "pharynx": [i for i, (_, t) in enumerate(rows) if t.startswith("aPhM")],
    "spread": group("MN7", "MN8"),
    "valve": group("MN10"),
    "empty": group("MN11V", "MN11D"),
    "fill": group("MN12D"),
}
cells = {}
for members in groups.values():
    for i in members:
        bid, annotation = rows[i]
        lr = {"L": 1, "R": 2}.get(sides[bid], int(side[i]))
        assert lr in (1, 2)
        cells[i] = [bid, annotation, lr, round(float(sign[i]), 6)]
edges = {}
for src in ("bristle", "pharynx"):
    for dst in ("spread", "valve", "empty", "fill"):
        post = {i: j for j, i in enumerate(groups[dst])}
        e = []
        for j, i in enumerate(groups[src]):
            for k in range(ptr[i], ptr[i + 1]):
                if posts[k] in post:
                    e.extend((post[posts[k]], j, int(counts[k])))
        if e:
            edges[src + ">" + dst] = e
            print(src, dst, len(e) // 3, sum(e[2::3]))
db = {"groups": groups, "cells": cells, "edges": edges}
(root / "motor/oral.json").write_text(json.dumps(db, separators=(",", ":")) + "\n")
