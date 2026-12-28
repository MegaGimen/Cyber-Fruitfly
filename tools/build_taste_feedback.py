"""Direct inhibitory contacts to the same adult's attractive GRN terminals.

DNg103, AN01B004 and GNG250 follow figure 7E of the taste circuit work.
AN27X021 is a separate anatomical candidate for the same tarsal inputs.
No desired action or endpoint is used to select connections.
"""

import csv
import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np
import pyarrow as pa
from pyarrow import ipc

root = Path(__file__).resolve().parents[1]
data = root / "thirst_circuit"
graph = root / "native_fly/graph"


def get(k):
    return json.loads((root / (k + ".json")).read_bytes())


def lab(k):
    return get("thirst_circuit/" + k)


old = lab("circuit")["unified"]["nodes"]
for k in ["afferents", "segmental_taste", "dendrite", "state_relays"]:
    t = lab(k)
    subset = t.get("convergence", t)
    assert subset["base"] == len(old)
    old.extend(subset["nodes"])
loc = {d["idx"]: j for j, d in enumerate(old)}
seen = set(loc)
for k in (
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
    seen.update(*lab(k)["groups"].values())
seen.update(lab("recruitment")["local"])
seen.update(c[0] for c in lab("frontal_network")["newCells"])
for k in (
    "motor/projections",
    "motor/periphery",
    "motor/initiation",
    "motor/oral",
    "motor/compass",
    "reproduction/male",
):
    seen.update(*get(k)["groups"].values())
path = root / "fly-brain/public/data"
with (path / "neurons.bin").open("rb") as f:
    n = int.from_bytes(f.read(4), "little")
    f.seek(8 + 30 * n)
    nt = f.read(n)
sign = np.fromfile(path / "ntsign.bin", dtype="<f4")
names = []
body = []
with (graph / "nodes.csv").open() as f:
    for row in csv.DictReader(f):
        names.append(row["type"])
        body.append(int(row["bodyId"]))
assert n == len(names) == len(sign)
for i, s in loc.items():
    assert body[i] == old[s]["bodyId"]
classes = {"DNg103", "AN27X021", "GNG250"}
taste = {"LgAG2", "LgLG4", "LB3a", "LB3b", "LB3c"}
new = [i for i, k in enumerate(names) if k in classes]
assert len(new) == 6 and not set(new) & seen
info = {}
with pa.memory_map(
    str(root / "doomfly/connectome_data/malecns_v1/annotations.feather"), "r"
) as file:
    fields = ["bodyId", "instance", "flywireType"]
    schema = ipc.open_file(file).schema
    opts = ipc.IpcReadOptions(
        use_threads=False, included_fields=[schema.get_field_index(k) for k in fields]
    )
    table = ipc.open_file(file, options=opts)
    keys = {body[i] for i in new}
    for j in range(table.num_record_batches):
        batch = table.get_batch(j)
        for i, bid in enumerate(batch.column("bodyId").to_pylist()):
            if bid in keys:
                info[bid] = [batch.column(k)[i].as_py() for k in fields[1:]]
ptr, post, counts = [
    np.load(graph / (k + ".npy"), mmap_mode="r") for k in ["ptr", "post", "counts"]
]
all_in = np.zeros(n, dtype=np.int64)
for j in range(0, len(post), 200000):
    s = slice(j, j + 200000)
    all_in += np.bincount(post[s], weights=counts[s], minlength=n).astype(np.int64)
assert sum(all_in) == 124025046
nodes = []
for i in new:
    assert nt[i] == 2 and sign[i] == -1
    inst, fw = info[body[i]]
    assert inst[:-2] == names[i] and inst[-1] in ["L", "R"]
    loc[i] = len(old) + len(nodes)
    nodes.append(
        {
            "idx": i,
            "bodyId": body[i],
            "type": names[i],
            "side": inst[-1],
            "sign": float(sign[i]),
            "fw": fw,
            "mods": ["oral", "gustatoryFeedback"],
        }
    )
edges = []
by = Counter()
loads = []
terminals = set()
active = {
    i
    for i, slot in loc.items()
    if slot >= len(old)
    or set(old[slot]["mods"])
    & {
        "oral",
        "endocrine",
        "hygro",
        "visual_proj",
        "visual_relay",
        "visual_steer",
        "loco",
        "bluebell",
    }
}
for i in sorted(active):
    s = slice(ptr[i], ptr[i + 1])
    for j, w in zip(post[s].tolist(), counts[s].tolist(), strict=True):
        if j not in active or i == j or not (i in new or j in new):
            continue
        if (
            i not in new
            and "loco" in old[loc[i]]["mods"]
            and "oral" not in old[loc[i]]["mods"]
        ):
            continue
        edges.append([loc[i], loc[j], w])
        by[names[i] + ">" + names[j]] += w
        if names[j] in taste:
            terminals.add(j)
for i in sorted(set(new) | terminals):
    loads.append([loc[i], int(all_in[i])])
print(
    "cells",
    [
        (body[i], names[i], int(all_in[i]), sum(n for a, j, n in edges if j == loc[i]))
        for i in new
    ],
)
print("pairs", len(edges), "contacts", sum(by.values()), "terminals", len(terminals))
for k in sorted(classes):
    print(
        k, "in", [(key, n) for key, n in by.most_common() if key.endswith(">" + k)][:10]
    )
    print(
        k,
        "out",
        [(key, n) for key, n in by.most_common() if key.startswith(k + ">")][:12],
    )
assert len({(i, j) for i, j, w in edges}) == len(edges)
for k in ["LgAG2", "LgLG4"]:
    assert by[k + ">DNg103"] > 0 and by["DNg103>" + k] > 0
obj = {
    "base": len(old),
    "nodes": nodes,
    "edges": edges,
    "loads": loads,
    "terminals": [loc[i] for i in sorted(terminals)],
    "contacts": dict(sorted(by.items())),
}
dest = data / "taste_feedback.json"
payload = json.dumps(obj, allow_nan=False, separators=(",", ":")) + "\n"
if "--check" in sys.argv:
    assert dest.read_text() == payload
else:
    dest.write_text(payload)
