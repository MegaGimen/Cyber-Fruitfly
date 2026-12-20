"""Preserve all chemical contacts over anatomically bounded, short paths.

Inputs are ocellar projection cells plus the identified descending pair.
Find all direct postsynaptic DNs with a direct or a one-relay chemical
path to any existing wing steering motoneuron. A path is not an assignment
of physiological function.
"""
from pathlib import Path
import sys, csv, json
import numpy as np
from collections import Counter

here = Path(__file__).resolve().parent
root = here.parent
graph = root / "native_fly/graph"
p, q, w = [
    np.load(graph / (s + ".npy"), mmap_mode="r") for s in ("ptr", "post", "counts")
]
d = root / "fly-brain/public/data"
sign = np.memmap(d / "ntsign.bin", mode="r", dtype="<f4")
side = np.memmap(
    d / "neurons.bin",
    mode="r",
    dtype="u1",
    offset=8 + 32 * len(sign),
    shape=(len(sign),),
)
old = json.loads((root / "motor/projections.json").read_bytes())
mn = old["groups"]["steerMN"]
nodes = {}
kinds = {}
oc = []
pair = []
with (graph / "nodes.csv").open() as f:
    for i, c in enumerate(csv.DictReader(f)):
        name = c["type"]
        if name.startswith("OCG01"):
            oc.append(i)
        if name == "DNp28":
            pair.append(i)
        if (
            i in mn
            or c["superclass"] in ("vnc_intrinsic", "descending_neuron")
            or name.startswith("OCG01")
        ):
            nodes[i] = [int(c["bodyId"]), name, int(side[i]), float(sign[i])]
            kinds[i] = c["superclass"]
assert len(oc) == 12 and len(pair) == 2
for i in mn:
    assert nodes[i][:2] == old["cells"][str(i)][:2]
    nodes[i] = old["cells"][str(i)][:4]


def outgoing(src):
    return {int(z) for i in src for z in q[p[i] : p[i + 1]]}


first = sorted(
    i for i in (outgoing(oc) | set(pair)) if kinds.get(i) == "descending_neuron"
)


def relay(src):
    targets = set(mn)
    return sorted(
        i
        for i in outgoing(src)
        if kinds.get(i) == "vnc_intrinsic"
        and not targets.isdisjoint(q[p[i] : p[i + 1]])
    )


middle = relay(first)
ends = set(middle + mn)
desc = [i for i in first if i in pair or not ends.isdisjoint(q[p[i] : p[i + 1]])]
assert middle == relay(desc)
groups = {"ocellar": oc, "descending": desc, "relay": middle, "steerMN": mn}


def build(name):
    a, b = name.split(">")
    ranks = {j: i for i, j in enumerate(groups[b])}
    t = []
    for i, body in enumerate(groups[a]):
        for k in range(p[body], p[body + 1]):
            post = q[k].item()
            if post in ranks:
                t.extend((ranks[post], i, int(w[k])))
    return t


paths = [
    "ocellar>descending",
    "descending>relay",
    "descending>steerMN",
    "relay>steerMN",
]
cells = {i: nodes[i] for area in groups.values() for i in area}
edges = {s: build(s) for s in paths}
obj = dict(groups=groups, cells=cells, edges=edges, allDirectDNs=len(first))
out = here / "projection.json"
payload = json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n"
if "--check" in sys.argv:
    assert payload == out.read_text()
else:
    out.write_text(payload)
print(
    "input",
    len(oc),
    "DN with OCG input plus pair",
    len(first),
    "with terminal route plus pair",
    len(desc),
    "relay",
    len(middle),
)
print(Counter(nodes[i][1] for i in desc).most_common(15))
for k, values in edges.items():
    print(k, len(values) // 3, sum(values[2::3]))
