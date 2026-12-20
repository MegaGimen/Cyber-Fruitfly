"""All direct and two-step somatosensory routes to two wing power groups.
The intermediary pool is determined by anatomy before any behavioral assay.
"""
from pathlib import Path
from collections import Counter, defaultdict
import numpy as np
import csv, json, hashlib, sys

here = Path(__file__).resolve().parent
repo = here.parent
graph = repo / "native_fly/graph"
meta = repo / "fly-brain/public/data"
ref = lambda k: json.loads((repo / "motor" / (k + ".json")).read_bytes())
motor = ref("projections")
sensory = ref("periphery")
groups = {
    "jo": sensory["groups"]["jo"],
    "campaniform": motor["groups"]["wingCS"],
    "drive": motor["groups"]["drive"],
    "boost": motor["groups"]["boost"],
}
src = ["jo", "campaniform"]
dst = ["drive", "boost"]
ptr, to, w = [
    np.load(graph / (s + ".npy"), mmap_mode="r") for s in ("ptr", "post", "counts")
]
nt = np.memmap(meta / "ntsign.bin", mode="r", dtype="<f4")
side = np.memmap(
    meta / "neurons.bin",
    mode="r",
    dtype="u1",
    offset=8 + len(nt) * 32,
    shape=(len(nt),),
)


def outgoing(a):
    for i in range(ptr[a], ptr[a + 1]):
        yield int(to[i]), int(w[i])


ins = set(groups["jo"] + groups["campaniform"])
ends = set(groups["drive"] + groups["boost"])
possible = {j for i in ins for j, _ in outgoing(i)} - ins - ends
keep = set(ins | ends)
attr = {}
with (graph / "nodes.csv").open() as f:
    for i, row in enumerate(csv.DictReader(f)):
        if i in keep or i in possible:
            attr[i] = row
candidates = sorted(
    i
    for i in possible
    if attr[i]["superclass"] in ["cb_intrinsic", "vnc_intrinsic", "ascending_neuron"]
    and any(j in ends for j, _ in outgoing(i))
)
groups["relay"] = candidates
keep.update(candidates)
cells = {
    i: [
        int(attr[i]["bodyId"]),
        attr[i]["type"],
        int(side[i]),
        float(nt[i]),
        attr[i]["superclass"],
    ]
    for i in sorted(keep)
}
for k in ["drive", "boost", "jo", "campaniform"]:
    h = motor if k != "jo" else sensory
    assert all(h["cells"][str(i)][0] == cells[i][0] for i in groups[k])
    # Root-side assignments override missing soma labels in periphery.
    for i in groups[k]:
        cells[i][2] = h["cells"][str(i)][2]
        assert cells[i][2] in (1, 2)
print("relays", len(candidates), Counter(cells[x][4] for x in candidates))
edges = {}
for a, b in [(x, y) for x in src for y in dst + ["relay"]] + [
    ("relay", y) for y in dst
]:
    m = {x: i for i, x in enumerate(groups[b])}
    e = []
    for i, p in enumerate(groups[a]):
        for j, t in outgoing(p):
            if j in m:
                e.extend((m[j], i, t))
    edges[a + ">" + b] = e
    print(a, b, len(e) // 3, sum(e[2::3]))
for name in src:
    for mode in ("JO-C", "JO-E") if name == "jo" else ("",):
        pre = Counter()
        for cell in groups[name]:
            if cells[cell][1].startswith(mode):
                for j, t in outgoing(cell):
                    pre[j] += t
        for k in dst:
            direct = sum(pre[j] for j in groups[k])
            incoming = [
                (x, sum(t for j, t in outgoing(x) if j in groups[k]))
                for x in candidates
                if pre[x]
            ]
            incoming = [(x, z) for x, z in incoming if z]
            print(
                name,
                mode,
                k,
                "direct",
                direct,
                "routes",
                len(incoming),
                [
                    (cells[x][1], round(cells[x][3], 2), pre[x], z)
                    for x, z in sorted(incoming, key=lambda a: -pre[a[0]] * a[1])[:5]
                ],
            )
out = {
    "source": "MaleCNS v1 traced",
    "nodesSHA": hashlib.sha256((graph / "nodes.csv").read_bytes()).hexdigest(),
    "groups": groups,
    "cells": cells,
    "edges": edges,
}
file = here / "power.json"
if "--check" in sys.argv:
    assert json.loads(file.read_text()) == json.loads(json.dumps(out))
else:
    file.write_text(json.dumps(out, separators=(",", ":")) + "\n")
