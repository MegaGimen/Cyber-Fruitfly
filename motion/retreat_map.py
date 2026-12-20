"""All one-relay ipsilateral and crossed MDN projections to leg motor neurons.

This explicitly does not identify an unnamed interneuron as LUL130.
The source is the local male chemical connectome, not the outcome of a trial.
"""
from pathlib import Path
import sys, csv, json
from collections import Counter
import numpy as np

here = Path(__file__).resolve().parent
repo = here.parent
graph = repo / "native_fly/graph"
data = repo / "fly-brain/public/data"
ptr, dst, w = [
    np.load(graph / (key + ".npy"), mmap_mode="r") for key in ("ptr", "post", "counts")
]
nt = np.memmap(data / "ntsign.bin", mode="r", dtype="<f4")
side = np.memmap(
    data / "neurons.bin",
    mode="r",
    offset=8 + len(nt) * 32,
    dtype="u1",
    shape=(len(nt),),
)
assert len(ptr) == len(nt) + 1 and ptr[-1] == len(dst) == len(w)
raw = json.loads((repo / "motor/projections.json").read_text())
groups = {name: raw["groups"][name] for name in ["mdn", "legMN"]}


def out(i):
    q = slice(ptr[i], ptr[i + 1])
    return zip(map(int, dst[q]), map(int, w[q]), strict=True)


def link(source, target):
    rank = {i: j for j, i in enumerate(groups[target])}
    a = []
    for col, i in enumerate(groups[source]):
        for j, n in out(i):
            if j in rank:
                a.extend((rank[j], col, n))
    return a


targets = {j for i in groups["mdn"] for j, n in out(i)}
keep = targets | set(groups["mdn"]) | set(groups["legMN"])
with (graph / "nodes.csv").open() as stream:
    cells = {i: r for i, r in enumerate(csv.DictReader(stream)) if i in keep}
ends = set(groups["legMN"])
relay = [
    i
    for i in sorted(targets)
    if cells[i]["superclass"] == "vnc_intrinsic" and any(j in ends for j, n in out(i))
]
groups["relay"] = relay
assert set(raw["groups"]["lbl"] + raw["groups"]["reverseIN"]) <= set(relay)
meta = {}
for name, idx in groups.items():
    for i in idx:
        row = cells[i]
        if name != "relay":
            old = raw["cells"][str(i)]
            assert old[:2] == [int(row["bodyId"]), row["type"]]
            meta[i] = old[:6]
        else:
            meta[i] = [int(row["bodyId"]), row["type"], int(side[i]), float(nt[i])]
paths = ["mdn>legMN", "mdn>relay", "relay>legMN"]
edges = {k: link(*k.split(">")) for k in paths}
assert edges["mdn>legMN"] == raw["edges"]["mdn>legMN"]


def edge_map(table, k):
    a, b = k.split(">")
    g = table["groups"]
    z = table["edges"][k]
    return {
        (g[a][i], g[b][j]): n for j, i, n in zip(z[::3], z[1::3], z[2::3], strict=True)
    }


obj = {"groups": groups, "cells": meta, "edges": edges}
for familiar in ("lbl", "reverseIN"):
    for old, new in [
        ("mdn>" + familiar, "mdn>relay"),
        (familiar + ">legMN", "relay>legMN"),
    ]:
        assert edge_map(raw, old).items() <= edge_map(obj, new).items()
path = here / "retreat.json"
payload = json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n"
if "--check" in sys.argv:
    assert path.read_text() == payload
else:
    path.write_text(payload)
print("Relay cells", len(relay), Counter(meta[i][3] for i in relay))
for k, d in edges.items():
    print(k, len(d) // 3, sum(d[2::3]))
