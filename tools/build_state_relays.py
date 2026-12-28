"""Missing connections between two identified state populations and SEZ taste relays.

Only measured contacts of this specimen enter this table, both polarities.
No simulation or direction of a behavioural effect enters the extraction.
"""

import csv
import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.feather as pf

root = Path(__file__).resolve().parents[1]
stem = root / "thirst_circuit"
graph = root / "native_fly/graph"


def load(key):
    return json.loads((root / (key + ".json")).read_bytes())


def get(key):
    return load("thirst_circuit/" + key)


u = get("circuit")["unified"]
for subset in [
    get("afferents"),
    get("segmental_taste"),
    get("dendrite")["convergence"],
]:
    assert len(u["nodes"]) == subset["base"]
    u["nodes"] += subset["nodes"]
    u["edges"] += subset["edges"]
present = {c["idx"]: j for j, c in enumerate(u["nodes"])}
assert len(present) == len(u["nodes"])
owners = set(present)
for name in (
    "social",
    "wing_power",
    "display",
    "maintenance",
    "engagement",
    "direction",
    "axillary",
    "court_inputs",
    "landing_inputs",
):
    owners.update(*get(name)["groups"].values())
owners.update(get("recruitment")["local"])
for name in (
    "motor/projections",
    "motor/periphery",
    "motor/initiation",
    "motor/compass",
    "motor/oral",
    "reproduction/male",
):
    for group, indices in load(name)["groups"].items():
        if name == "motor/projections" and group in ("tasteIN", "fdgIN"):
            continue
        owners.update(indices)
ptr, post, count = [
    np.load(graph / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
]
sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f4")
body, types, cls = [], [], []
with open(graph / "nodes.csv") as f:
    for r in csv.DictReader(f):
        body.append(int(r["bodyId"]))
        types.append(r["type"])
        cls.append(r["superclass"])
for i, slot in present.items():
    assert body[i] == u["nodes"][slot]["bodyId"]


def project(i):
    s = slice(ptr[i], ptr[i + 1])
    return zip(post[s].tolist(), count[s].tolist(), strict=True)


def component(i):
    return set(u["nodes"][present[i]]["mods"])


state = {i for i in present if types[i] in ("PRW004", "PRW075")}
assert len(state) == 5 and all(
    u["nodes"][present[i]]["fw"] in ("CB4203", "CB0991") for i in state
)
# Oral chemical receptors are transduced separately. They do not integrate
# the SEZ currents here. Include motor recipients when a physical edge exists.
output = {
    i
    for i in present
    if "oral" in component(i)
    and "endocrine" not in component(i)
    and not types[i].startswith(("LB", "Lg"))
}
recurrent = {
    i
    for i in present
    if component(i)
    & {"oral", "hygro", "visual_proj", "visual_relay", "visual_steer", "endocrine"}
}
minimum = 20
frontier = Counter()
for i in state:
    for j, w in project(i):
        if (
            cls[j]
            in {
                "cb_intrinsic",
                "descending_neuron",
                "ascending_neuron",
                "vnc_intrinsic",
            }
            and j not in owners
        ):
            frontier[j] = max(frontier[j], w)
back = {i: max((n for j, n in project(i) if j in output), default=0) for i in frontier}
# Same minimum at both ends of a single cell. Retain weaker homologues
# only where that actual cell has measured synapses at both ends.
hits = {i for i, n in frontier.items() if min(n, back[i]) >= minimum}
types_hit = {types[i] for i in hits if types[i]}
added = sorted(hits | {i for i in frontier if back[i] and types[i] in types_hit})
assert set(added).isdisjoint(owners)
local = present | {i: len(present) + j for j, i in enumerate(added)}
annotations = pf.read_table(
    root / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns=["bodyId", "somaSide", "rootSide", "flywireType"],
    use_threads=False,
)
meta = {
    m["bodyId"]: m
    for m in annotations.filter(
        pc.is_in(annotations["bodyId"], value_set=pa.array([body[i] for i in added]))
    ).to_pylist()
}
nodes = []
for i in added:
    m = meta[body[i]]
    nodes.append(
        {
            "idx": i,
            "bodyId": body[i],
            "type": types[i],
            "side": m["rootSide"] or m["somaSide"] or "U",
            "fw": m["flywireType"],
            "sign": float(sign[i]),
            "mods": ["oral", "stateRelay"],
        }
    )
taken = {(i, j) for i, j, n in u["edges"]}
extra = set(added)
edges = []
source_counts = Counter()
for i in sorted(recurrent | extra):
    for j, n in project(i):
        if i == j or j not in local:
            continue
        if j not in extra and not ((i in state or i in extra) and j in output):
            continue
        pair = local[i], local[j]
        if pair in taken:
            continue
        taken.add(pair)
        edges.append([*pair, n])
        key = (
            "recurrent"
            if i in extra and j in extra
            else "input"
            if j in extra
            else "output"
            if i in extra
            else "direct"
        )
        source_counts[key] += n
total = np.zeros(len(body), dtype=np.int64)
for start in range(0, len(post), 180000):
    s = slice(start, start + 180000)
    total += np.bincount(post[s], weights=count[s], minlength=len(body)).astype(
        np.int64
    )
loads = [[local[i], int(total[i])] for i in added]
coverage = [
    [body[i], types[i], int(total[i]), sum(n for a, j, n in edges if j == local[i])]
    for i in added
]
print(
    "base",
    len(present),
    "new",
    len(added),
    "pairs",
    len(edges),
    "counts",
    sum(source_counts.values()),
    source_counts,
)
for row in coverage:
    print(*row)
obj = {
    "base": len(present),
    "minimum": minimum,
    "nodes": nodes,
    "edges": edges,
    "loads": loads,
    "contacts": source_counts,
}
target = stem / "state_relays.json"
txt = json.dumps(obj, separators=(",", ":"), allow_nan=False) + "\n"
if "--check" in sys.argv:
    assert target.read_text() == txt
else:
    target.write_text(txt)
