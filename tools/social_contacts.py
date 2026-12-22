"""MaleCNS v1.0 traced ORN to projection-neuron counts pooled across sides."""
import csv, json, sys
from pathlib import Path
import numpy as np

repo = Path(__file__).resolve().parents[1]
root = repo / "native_fly/graph"
with open(root / "nodes.csv") as file:
    cells = list(csv.DictReader(file))
ptr, post, counts = (
    np.load(root / (p + ".npy"), mmap_mode="r") for p in ["ptr", "post", "counts"]
)
out = {}
for name in ["DA1", "DL3"]:
    pre = [k for k, c in enumerate(cells) if c["type"] == "ORN_" + name]
    pn = {
        k: i
        for i, k in enumerate(
            k for k, c in enumerate(cells) if c["type"] == name + "_lPN"
        )
    }
    totals = np.zeros(len(pn), dtype=int)
    edges = 0
    for i in pre:
        for j in range(ptr[i], ptr[i + 1]):
            if post[j] in pn:
                totals[pn[post[j]]] += counts[j]
                edges += 1
    assert len(pre) and totals.min() > 0
    out[name] = dict(
        sources=len(pre),
        edges=edges,
        bodyIds=[int(cells[k]["bodyId"]) for k in pn],
        contacts=totals.tolist(),
    )
    print(name, len(pre), len(pn), edges, totals.sum(), totals.tolist())
p = repo / "unified/antennal.json"
if "--check" in sys.argv:
    assert out == json.loads(p.read_text())
else:
    p.write_text(json.dumps(out, indent=2) + "\n")
