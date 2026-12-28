"""Register the frontal visual afferents with existing male neurons by ID.

Only new axons and the previously absent central targets in the selected
pathways are added. A cell already addressed in another model is not recreated.
"""

import csv
import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parents[1]
stem = root / "thirst_circuit"
graph = root / "native_fly/graph"


def read(k):
    return json.loads((root / (k + ".json")).read_bytes())


def db(k):
    return read("thirst_circuit/" + k)


ptr, post, weight = [
    np.load(graph / (k + ".npy"), mmap_mode="r") for k in ["ptr", "post", "counts"]
]
sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f4")
total = np.zeros(len(ptr) - 1, dtype=np.int64)
for j in range(0, len(post), 200000):
    s = slice(j, j + 200000)
    total += np.bincount(post[s], weights=weight[s], minlength=len(total)).astype(
        np.int64
    )
assert total.sum() == 124025046
fields = read("audit/frontal_registry")
vp = {x["index"] for x in fields}
corridor = {"PLP060", "AOTU008", "PVLP207m", "PVLP214m", "VES202m", "VES200m"}
body = []
typ = []
with (graph / "nodes.csv").open() as f:
    for d in csv.DictReader(f):
        body.append(int(d["bodyId"]))
        typ.append(d["type"])
relay = {i for i, t in enumerate(typ) if t in corridor}
social = db("social")
recruit = db("recruitment")
court = db("court_inputs")
used = {}


def register(key, indices):
    for slot, i in enumerate(indices):
        used.setdefault(i, (key, slot))


register("middle", court["groups"]["middle"])
for k in ["vis", "pc", "lc", "pip", "pmp", "engage"]:
    register(k, social["groups"][k])
register("launch", recruit["local"])
for name in [
    "social",
    "engagement",
    "display",
    "wing_power",
    "maintenance",
    "direction",
    "axillary",
    "landing_inputs",
    "court_inputs",
]:
    for group, indices in db(name)["groups"].items():
        register(name + "." + group, indices)
for name in [
    "motor/projections",
    "motor/compass",
    "motor/periphery",
    "motor/initiation",
    "motor/oral",
    "reproduction/male",
]:
    for group, indices in read(name)["groups"].items():
        register(name + "." + group, indices)
for k in ["circuit", "afferents", "segmental_taste", "dendrite", "state_relays"]:
    d = db(k)
    d = d.get("unified", d.get("convergence", d))
    register(k, [v["idx"] for v in d["nodes"]])
assert all(used[i][0] == "middle" and typ[i] == "LoVP18" for i in vp & used.keys())
prior = set(used)
fresh = sorted((vp | relay) - prior)
register("local", fresh)
targets = {
    i
    for i in vp | relay
    if i in used and used[i][0] in ("launch", "middle", "vis", "local")
}
unrouted = sorted((vp | relay) - targets)
core = {
    i
    for i in used
    if used[i][0] in ("pc", "pip", "pmp", "engage", "middle", "vis", "lc")
}
active = core | targets
# The two relay cells with a pre-existing tactile or thermosensory
# owner are recorded separately until that owner's integration is tested.
omitted = []
routes = {}
counts = Counter()
types = Counter()
for i in sorted(active):
    kin, j = used[i]
    s = slice(ptr[i], ptr[i + 1])
    for dest, n in zip(post[s].tolist(), weight[s].tolist(), strict=True):
        if i == dest or (dest in prior and i in prior):
            continue
        if dest in unrouted and i in fresh:
            omitted.append([body[i], body[dest], n])
        if dest not in active or dest in vp:
            continue
        kout, k = used[dest]
        if kout == "lc":
            continue
        # No new shortcut into an effector. Retain real cell pairs with
        # one endpoint newly integrated. Other edges keep their owner.
        assert i in fresh or dest in fresh
        w = n * float(sign[i])
        if kout == "launch":
            assert total[dest] > 0
            w /= int(total[dest])
        routes.setdefault(kin + ">" + kout, []).append([j, k, w, n, i, dest])
        counts[(kin, kout)] += n
        types[(typ[i], typ[dest])] += n


def cell(i):
    return [i, body[i], typ[i], int(total[i]), float(sign[i])]


groups = {
    k: (
        len(court["groups"]["middle"])
        if k == "middle"
        else len(recruit["local"])
        if k == "launch"
        else len(fresh)
        if k == "local"
        else len(social["groups"][k])
    )
    for k in ["middle", "launch", "local", "vis", "pc", "lc", "pip", "pmp", "engage"]
}
sources = [[*used[r["index"]], *cell(r["index"])] for r in fields]
assert all(
    a["id"] == s[3] and a["type"] == s[4] for a, s in zip(fields, sources, strict=True)
)
pairs = {(i, dest) for group in routes.values() for a, b, w, n, i, dest in group}
assert len(pairs) == sum(map(len, routes.values()))
result = {
    "newCells": [cell(i) for i in fresh],
    "sizes": groups,
    "inputs": sources,
    "edges": routes,
    "priorOwners": [[*cell(i), *used[i]] for i in unrouted],
    "pending": omitted,
}
print(
    "added",
    Counter(typ[i] for i in fresh),
    "overlap",
    len(vp & prior),
    "held",
    [(typ[i], used[i][0]) for i in unrouted],
)
print("pairs", len(pairs), "contacts", sum(counts.values()), counts)
print("top", types.most_common(12))
print("new to aSP22", [(k, n) for (k, post), n in types.items() if post == "aSP22"])
path = stem / "frontal_network.json"
payload = json.dumps(result, allow_nan=False, separators=(",", ":")) + "\n"
if "--check" in sys.argv:
    assert path.read_text() == payload
else:
    path.write_text(payload)
