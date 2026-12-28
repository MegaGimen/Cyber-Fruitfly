"""Extract one ordered set of synapses converging on voluntary flight candidates.

Use the previous anatomical selection, include measured local inputs to each
OA neuron, and represent a pre/post pair only once even when its two endpoints
also occur in the vision, compass, contact or olfactory extractions.
"""
import argparse
import csv
import json
from collections import Counter
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parents[1]
src = root / "native_fly/graph"


def read(path):
    return json.loads((root / path).read_text())


args = argparse.ArgumentParser()
args.add_argument("--check", action="store_true")
options = args.parse_args()
db = read("motor/initiation.json")
g = db["groups"]
m = read("motor/projections.json")["groups"]
u = read("thirst_circuit/circuit.json")["unified"]
soc = read("thirst_circuit/social.json")
pro = read("reproduction/male.json")["groups"]
f = read("motor/grooming.json")["groups"]
core = [x["idx"] for x in u["nodes"]]
mask = set(core)
local = sorted(
    set(sum((g[k] for k in ("lcIN", "lhIN", "steerIN", "oct", "drive")), []))
)
slot = {j: i for i, j in enumerate(local)}
ids = [None] * len(local)
for i, r in enumerate(csv.DictReader((src / "nodes.csv").open())):
    if i in slot:
        ids[slot[i]] = (int(r["bodyId"]), r["type"])
        assert int(r["bodyId"]) == db["cells"][str(i)][0]
sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f4")
ptr, post, count = [
    np.load(src / (k + ".npy"), mmap_mode="r") for k in ["ptr", "post", "counts"]
]


def contacts(a, b):
    take = set(b)
    for i in a:
        lo, hi = int(ptr[i]), int(ptr[i + 1])
        for j, n in zip(post[lo:hi].tolist(), count[lo:hi].tolist()):
            if j in take and i != j:
                yield (i, j), n


names = ["lc", "lh", "steer"]
oi = set(g["oct"])
di = set(g["drive"])
labels = {k: set(g[k + "IN"]) for k in names}
# External sources are the actual state arrays used on a fly. For an
# overlap, the central state owns the cell. No resampling by nearest type.
anchors = {
    "core": core,
    "steer": g["steer"],
    "aotu": m["aotu"],
    "lh": g["lh"],
    "bridge": m["bridge"],
}
owner = {}


def assign(name, a):
    for j, i in enumerate(a):
        if i in slot and i not in owner:
            owner[i] = [name, j]


for k, a in anchors.items():
    assign(k, a)
for k, a in soc["groups"].items():
    assign("court." + k, a)
assign("filter.ppm", pro["ppm"])
source = {k: g[k] for k in [*names, "upper", "lower", "inhibit"]}
source["core"] = core
source["local"] = local
# Include the original direct projections. Priority here resolves aliases of
# the same synapse, not selection between behaviours.
index = {}
for k in ["local", "core", *names, "upper", "lower", "inhibit"]:
    for j, i in enumerate(source[k]):
        index[i] = [k, j]
edges = {}


def add(pair, n, scale, kind):
    i, j = pair
    if pair in edges:
        assert edges[pair][3] == n
        return
    a, b = index[i]
    assert source[a][b] == i and j in slot
    edges[pair] = [a, b, slot[j], n, scale, kind]


for k, unit in zip(names, [125, 42, 75]):
    for pair, n in contacts(g[k], labels[k]):
        add(pair, n, unit, "relay")
for k, unit in [
    ("oct", 17),
    ("drive", 1300),
    ("steer", 200),
    ("lal", 230),
    ("halt", 110),
    ("inhibit", 330),
    ("upper", 330),
    ("lower", 330),
]:
    for pair, n in contacts(g[k], g["drive"]):
        add(pair, n, unit, k)
for pair, n in contacts(set.union(*labels.values()), g["drive"]):
    # The same outgoing synapse may have been reached from multiple
    # modalities. Use a single mean conductance, also during lesions.
    gains = [1 / x for k, x in zip(names, [350, 600, 185]) if pair[0] in labels[k]]
    add(pair, n, len(gains) / sum(gains), "convergent")
# Postsynaptic conductance estimate from the total *intact* incoming load.
# Include both signs, also ipsilateral/contralateral and recurrent contacts.
incoming = dict(contacts(sorted(index), g["oct"]))
burden = Counter()
for (i, j), n in incoming.items():
    burden[j] += n
for pair, n in incoming.items():
    add(pair, n, max(1, burden[pair[1]]), "oaInput")


# A raw LC10a synapse already in the male sensory set belongs to courtship
# there. Also exclude edges already integrated by the core's local updates.
def seen(db):
    result = set()
    for key, e in db["edges"].items():
        a, b = key.split(">")
        for k in range(0, len(e), 3):
            result.add((db["groups"][a][e[k + 1]], db["groups"][b][e[k]]))
    return result


court = seen(soc)
existing = {(core[i], core[j]) for i, j, n in u["edges"]}
bins = {}
stats = Counter()
for pair, (k, i, j, n, scale, kind) in sorted(edges.items()):
    if pair in existing:
        stats["inCore"] += 1
        continue
    field = "local" if pair[0] in slot and k == "local" else k
    key = field + ">" + kind + (".female" if pair in court else "")
    if pair in court:
        stats["inCourt"] += 1
    bins.setdefault(key, []).extend([i, j, n, scale])
    stats[kind] += 1


def shares(indices):
    return [[j, slot[i]] for j, i in enumerate(indices) if i in slot]


result = {
    "specimen": "MaleCNS v1.0",
    "local": local,
    "ids": ids,
    "inputs": {k: [float(sign[i]) for i in a] for k, a in source.items()},
    "maps": {
        k: [slot[i] for i in g[k]] for k in ["oct", "drive", "lcIN", "lhIN", "steerIN"]
    },
    "owners": [[slot[i], *owner[i]] for i in local if i in owner],
    "touch": shares(m["touchIN"]),
    "groom": shares(f["central"]),
    "edges": bins,
    "counts": dict(stats),
}
assert len(set(tuple(ids[k]) for k in range(len(local)))) == len(local)
assert stats["inCore"] + sum(len(t) // 4 for t in bins.values()) == len(edges)
print(
    "cells",
    len(local),
    "central owners",
    len(owner),
    Counter(name for name, j in owner.values()),
)
print("unique contacts", len(edges), "classes", stats)
out = root / "thirst_circuit/recruitment.json"
text = (
    json.dumps(result, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    + "\n"
)
if options.check:
    assert out.read_text() == text
else:
    out.write_text(text)
