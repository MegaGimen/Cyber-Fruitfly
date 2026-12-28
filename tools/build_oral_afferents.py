"""Register omitted MaleCNS inputs onto oral cells that also receive ISN.

No behavioural trial is read. Retain contacts of either sign, with the same
20-contact inclusion rule on both sides as for the other local projections.
"""

from __future__ import annotations

import argparse
import csv
import json
from collections import Counter
from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.feather as pf

root = Path(__file__).resolve().parents[1]
out = root / "thirst_circuit/afferents.json"
folder = root / "native_fly/graph"
minimum = 20
p = argparse.ArgumentParser()
p.add_argument("--check", action="store_true")
p.add_argument(
    "--broad",
    type=Path,
    metavar="FILE",
    help="reproduce the diagnostic including every directly innervated type, even with fewer than 20 contacts",
)
args = p.parse_args()
if args.broad is not None:
    if args.broad.resolve() == out.resolve():
        p.error("the broad comparison must be a separate file")
    out = args.broad


def load(name):
    return json.loads((root / (name + ".json")).read_bytes())


ptr, post, weight = [
    np.load(folder / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
]
nt = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f4")
ids = []
types = []
kinds = []
with open(folder / "nodes.csv") as stream:
    for r in csv.DictReader(stream):
        ids.append(int(r["bodyId"]))
        types.append(r["type"])
        kinds.append(r["superclass"])


def forward(i):
    a, b = int(ptr[i]), int(ptr[i + 1])
    return zip(post[a:b].tolist(), weight[a:b].tolist())


base = load("thirst_circuit/circuit")["unified"]
old = {n["idx"]: j for j, n in enumerate(base["nodes"])}
assert len(old) == len(base["nodes"])
for i, j in old.items():
    assert ids[i] == base["nodes"][j]["bodyId"]
# There is no second state for a motor unit, even if it also releases
# transmitter within the SEZ. Keep the separate thermo and compass owners.
source = {
    i
    for i, j in old.items()
    if "oral" in base["nodes"][j]["mods"] and not types[i].startswith(("MN", "DNa"))
}
isn = {i for i in source if types[i] == "ISN"}
assert len(isn) == 4
# Apply the same minimum to each anatomical leg of the convergence,
# including the direct ISN projection. Requiring it from either homolog
# keeps both sides without mirroring a single contact.
direct = Counter()
for i in isn:
    for j, w in forward(i):
        if j in source and "endocrine" not in base["nodes"][old[j]]["mods"]:
            direct[j] += w
targets = {
    types[j] for j, n in direct.items() if n >= minimum or args.broad is not None
}
dest = {i for i in source if types[i] in targets}
assert dest and not dest & isn
occupied = set(old)
for key in (
    "social",
    "wing_power",
    "display",
    "maintenance",
    "engagement",
    "direction",
    "axillary",
    "court_inputs",
):
    occupied.update(*load("thirst_circuit/" + key)["groups"].values())
occupied.update(load("thirst_circuit/recruitment")["local"])
for key in (
    "motor/projections",
    "motor/periphery",
    "motor/initiation",
    "reproduction/male",
):
    for name, units in load(key)["groups"].items():
        # CandidateRoom replaces the legacy Proboscis.update function. Its two
        # scratch arrays are never integrated or projected by CandidateRoom.
        if key == "motor/projections" and name in ("tasteIN", "fdgIN"):
            continue
        occupied.update(units)
frontier = Counter()
for i in source:
    for j, w in forward(i):
        if j not in occupied:
            frontier[j] += w
eligible = {"cb_intrinsic", "descending_neuron", "ascending_neuron", "vnc_intrinsic"}
hits = {
    i
    for i, val in frontier.items()
    if val >= minimum
    and kinds[i] in eligible
    and sum(w for j, w in forward(i) if j in dest) >= minimum
}
assert hits.isdisjoint(occupied)
# Include both homologues even when one has fewer observed contacts.
classes = {types[i] for i in hits if types[i]}
added = sorted(
    hits
    | {
        i
        for i in frontier
        if types[i] in classes
        and kinds[i] in eligible
        and any(j in dest for j, w in forward(i))
    }
)
assert set(added).isdisjoint(occupied)
loc = old | {i: len(old) + j for j, i in enumerate(added)}
panel = pf.read_table(
    root / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns=["bodyId", "rootSide", "somaSide", "flywireType"],
    memory_map=True,
    use_threads=False,
)
subset = panel.filter(
    pc.is_in(panel["bodyId"], value_set=pa.array([ids[i] for i in added]))
)
info = {r["bodyId"]: r for r in subset.to_pylist()}
nodes = []
for i in added:
    a = info[ids[i]]
    nodes.append(
        {
            "idx": i,
            "bodyId": ids[i],
            "type": types[i],
            "side": a["rootSide"] or a["somaSide"] or "U",
            "sign": float(nt[i]),
            "fw": a["flywireType"] or None,
            "mods": ["oral", "afferent"],
        }
    )
more = set(added)
edges = []
for i in sorted(source | more):
    for j, w in forward(i):
        if j != i and (j in more or (i in more and j in dest)):
            edges.append([loc[i], loc[j], w])
assert len({(i, j) for i, j, w in edges}) == len(edges)
all_in = np.zeros(len(ids), dtype=np.int64)
for i in range(0, len(post), 1000000):
    all_in += np.bincount(
        post[i : i + 1000000], weights=weight[i : i + 1000000], minlength=len(ids)
    ).astype(np.int64)


def describe(i):
    # Some projections in the asset enter separate steering/thermal pools.
    # Count the exact rows that enter this recipient in buildUnifiedGraph.
    integrated = {
        "oral",
        "hygro",
        "visual_proj",
        "visual_relay",
        "visual_steer",
        "endocrine",
    }
    cur = Counter(
        {
            a: n
            for a, b, n in base["edges"]
            if b == loc[i] and integrated.intersection(base["nodes"][a]["mods"])
        }
    )
    return {
        "node": loc[i],
        "id": ids[i],
        "anatomical": int(all_in[i]),
        "local": sum(cur.values()),
        "isn": sum(cur[old[j]] for j in isn),
        "added": sum(w for a, b, w in edges if b == loc[i]),
    }


stats = [describe(i) for i in sorted(dest)]
data = {
    "base": len(old),
    "minimum": minimum,
    "targets": stats,
    "nodes": nodes,
    "edges": edges,
}
text = (
    json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n"
)
print(
    "targets",
    sorted(targets),
    "added",
    len(added),
    "synaptic pairs",
    len(edges),
    "contacts",
    sum(w for i, j, w in edges),
)
print("relay classes", Counter(kinds[i] for i in added))
for d in stats:
    print(base["nodes"][d["node"]]["type"], d)
if args.check:
    assert text == out.read_text()
else:
    out.write_text(text)
