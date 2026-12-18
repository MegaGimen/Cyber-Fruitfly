"""Find a candidate fast thermal input to descending neurons in MaleCNS.
Hemibrain identifiers and synonyms are not used as MaleCNS row indices.
The assignment to LHPV2g is based on supplementary table 1 in
doi:10.1038/s41467-023-42864-5 and is a type-level cross-animal match.
"""

import csv
import json
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parent.parent
raw = root / "native_fly/graph"
with (raw / "nodes.csv").open() as source:
    rows = [(int(r["bodyId"]), r["type"]) for r in csv.DictReader(source)]
peripheral = json.loads((root / "motor/periphery.json").read_text())
side = np.fromfile(root / "fly-brain/public/data/neurons.bin", "u1", offset=8 + 32 * len(rows), count=len(rows))
sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", "<f4")
ptr, posts, counts = [np.load(raw / (n + ".npy"), mmap_mode="r") for n in ["ptr", "post", "counts"]]


def select(*names):
    return [i for i, (_, t) in enumerate(rows) if t in names]


groups = {
    "trn": [i for i in peripheral["groups"]["receptors"] if rows[i][1].startswith("TRN_VP")],
    "pn": peripheral["groups"]["pn"],
    "lateral": [i for i, (_, t) in enumerate(rows) if t.startswith("LHPV2a")],
    "output": select("LHPV2g1"),
    "relay": select("LHAD1g1", "PVLP076", "AVLP053"),
    "dn": select(
        "DNp01", "DNp02", "DNp03", "DNp04", "DNp05", "DNp06", "DNp09", "DNp11", "DNp13", "DNp32", "DNb05"
    ),
}
cells = {}
for key, seq in groups.items():
    for i in seq:
        bid, t = rows[i]
        s = int(side[i])
        if key == "trn":
            s = peripheral["cells"][str(i)][2]
        cells[i] = [bid, t, s, round(float(sign[i]), 6)]
edges = {}
for source, targets in [
    ("trn", ["pn"]),
    ("pn", ["lateral", "output"]),
    ("lateral", ["output"]),
    ("output", ["relay", "dn"]),
    ("relay", ["dn"]),
]:
    for target in targets:
        post = {idx: i for i, idx in enumerate(groups[target])}
        e = []
        for j, i in enumerate(groups[source]):
            for k in range(ptr[i], ptr[i + 1]):
                if posts[k] in post:
                    e.extend([post[posts[k]], j, int(counts[k])])
        if e:
            edges[source + ">" + target] = e
            print(source, target, len(e) // 3, sum(e[2::3]))
db = {"groups": groups, "cells": cells, "edges": edges}
print({k: len(v) for k, v in groups.items()})
(root / "motor/thermal.json").write_text(json.dumps(db, separators=(",", ":")) + "\n")
