"""Bidirectional partners of DNge173/174 in the male SEZ.

The anchors were chosen from the observed sustained taste response. Admit
all unregistered types with at least 20 contacts in EACH direction, not
only the predicted inhibitory transmitters. Keep other already represented
inputs to these cells and all mutual contacts. Their only new projections
into the previous model return to the two anchor types.
"""

import argparse
import csv
import json
from collections import Counter
from hashlib import sha256
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parents[1]
raw = root / "native_fly/graph"
stem = root / "thirst_circuit"
parser = argparse.ArgumentParser()
parser.add_argument(
    "--instances", type=Path, required=True, help="stdout of tools/frontal_instances.py"
)
parser.add_argument("--check", action="store_true")
args = parser.parse_args()
assert (
    sha256(args.instances.read_bytes()).hexdigest()
    == "c6c2cc1123d538a9dd859c0ecd2f13c6ce1826a264f24627dbbd5fd1a7843d5b"
)
instances = args.instances.read_text().splitlines()


def read(k):
    return json.loads((root / (k + ".json")).read_bytes())


def db(k):
    return read("thirst_circuit/" + k)


nodes = []
for key in [
    "circuit",
    "afferents",
    "segmental_taste",
    "dendrite",
    "state_relays",
    "taste_feedback",
]:
    d = db(key)
    block = d.get("unified", d.get("convergence", d))
    if nodes:
        assert len(nodes) == block["base"]
    nodes += block["nodes"]
loc = {v["idx"]: j for j, v in enumerate(nodes)}
other = set(loc)
for k in [
    "court_inputs",
    "social",
    "wing_power",
    "landing_inputs",
    "engagement",
    "display",
    "direction",
    "axillary",
    "maintenance",
]:
    for key, rows in db(k)["groups"].items():
        # touchIN in these two tables is a sampled source, not another membrane.
        if key == "touchIN" and k in ("court_inputs", "engagement"):
            continue
        other.update(rows)
other.update(db("recruitment")["local"])
other.update(r[0] for r in db("frontal_network")["newCells"])
other.update(r[0] for r in db("peer_inputs")["cells"])
for name in [
    "motor/projections",
    "motor/compass",
    "motor/initiation",
    "motor/periphery",
    "motor/oral",
    "reproduction/male",
]:
    for key, rows in read(name)["groups"].items():
        # Legacy fdgIN/tasteIN are no longer advanced in CandidateRoom.
        # The four mechanically shared cells will be sampled in Legs
        # using the same correction already used for Bluebell.
        if name == "motor/projections" and key in ("fdgIN", "tasteIN", "touchIN"):
            continue
        other.update(rows)
main = {
    i
    for i, x in loc.items()
    if set(nodes[x]["mods"])
    & {"oral", "hygro", "endocrine", "visual_proj", "visual_relay", "visual_steer"}
}
keycells = {i for i, x in loc.items() if nodes[x]["type"] in ("DNge173", "DNge174")}
assert len(keycells) == 4 and keycells <= main
ptr, post, count = [
    np.load(raw / (t + ".npy"), mmap_mode="r") for t in ["ptr", "post", "counts"]
]
sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f")
with (root / "fly-brain/public/data/neurons.bin").open("rb") as file:
    n = int.from_bytes(file.read(4), "little")
    assert n == len(ptr) - 1 == len(instances)
    file.seek(8 + 30 * n)
    nt = file.read(n)


def links(i):
    sl = slice(ptr[i], ptr[i + 1])
    return zip(post[sl].tolist(), count[sl].tolist(), strict=True)


forward = Counter()
for i in keycells:
    for j, v in links(i):
        if j not in loc:
            forward[j] += v
reversed_total = {
    i: sum(k for j, k in links(i) if j in keycells)
    for i, d in forward.items()
    if d >= 20
}
paired = {i for i, d in reversed_total.items() if d >= 20}
fresh = sorted(paired - other)
assert len(paired) == 24
legs = read("motor/projections")["groups"]
mechanical = set(legs["touchIN"]) & set(fresh)
assert len(mechanical) == 4
jaw = db("engagement")["groups"]["jaw"]
launch = db("recruitment")
existing = paired & other
assert len(existing) == 2
assert not (set(launch["local"]) & keycells)
assert not (set(legs["tla"] + legs["mdn"]) & main)
for i in existing:
    assert (i in jaw) != (i in launch["local"])

selected = paired | loc.keys()
with (raw / "nodes.csv").open() as file:
    lookup = {
        i: (int(r["bodyId"]), r["type"], r["superclass"])
        for i, r in enumerate(csv.DictReader(file))
        if i in selected
    }
assert all(lookup[i][0] == nodes[s]["bodyId"] for i, s in loc.items())
assert not set(fresh) & other
den = np.zeros(n, dtype=np.int64)
for j in range(0, len(post), 200000):
    sl = slice(j, j + 200000)
    den += np.bincount(post[sl], weights=count[sl], minlength=n).astype(np.int64)
assert int(den.sum()) == 124025046
cells = []
for i in fresh:
    bid, typ, kind = lookup[i]
    side = instances[i][-1:] if instances[i].endswith(("_L", "_R")) else "U"
    assert "motor" not in kind and "sensory" not in kind
    loc[i] = len(nodes) + len(cells)
    cells.append(
        {
            "idx": i,
            "bodyId": bid,
            "type": typ,
            "side": side,
            "sign": float(sign[i]),
            "mods": ["oral", "recurrentTaste"],
            "nt": nt[i],
        }
    )
counts = Counter()
edges = []
for i in sorted(main | set(fresh)):
    for j, k in links(i):
        if i == j:
            continue
        if j in fresh or i in fresh and j in keycells:
            edges.append([loc[i], loc[j], k])
            counts[lookup[i][1] + ">" + lookup[j][1]] += k
assert len({(a, b) for a, b, k in edges}) == len(edges)
loads = [[loc[i], int(den[i])] for i in fresh]
sharedTouch = [
    [legs["touchIN"].index(i), loc[i], lookup[i][0]] for i in sorted(mechanical)
]
sharedOwners = []
for idx in sorted(existing):
    route = "jaw" if idx in jaw else "launch"
    slot = jaw.index(idx) if idx in jaw else launch["local"].index(idx)
    to = []
    arrivals = []
    for anchor in sorted(keycells):
        src = loc[anchor]
        for j, k in links(anchor):
            if j == idx:
                arrivals.append([src, k])
                if route == "launch":
                    # Reject overlapping anchor-to-VES contacts.
                    for key, row in launch["edges"].items():
                        if key.startswith("core>"):
                            assert not any(
                                i == src and dest == slot
                                for i, dest in zip(row[0::4], row[1::4], strict=True)
                            )
    for j, k in links(idx):
        if j in keycells:
            to.append([loc[j], k])
    assert (
        sum(x[1] for x in to) == reversed_total[idx]
        and sum(x[1] for x in arrivals) == forward[idx]
    )
    sharedOwners.append(
        {
            "idx": idx,
            "bodyId": lookup[idx][0],
            "type": lookup[idx][1],
            "owner": route,
            "slot": slot,
            "inputCount": int(den[idx]),
            "sign": float(sign[idx]),
            "incoming": arrivals,
            "outgoing": to,
        }
    )
result = {
    "base": len(nodes),
    "threshold": 20,
    "nodes": cells,
    "edges": edges,
    "loads": loads,
    "targets": sorted(loc[i] for i in keycells),
    "registeredElsewhere": sharedOwners,
    "touch": sharedTouch,
    "typeCounts": dict(sorted(counts.items())),
}
for i in fresh:
    print(
        lookup[i][1],
        lookup[i][0],
        nt[i],
        round(float(sign[i]), 2),
        int(den[i]),
        forward[i],
        reversed_total[i],
    )
print("basis", len(nodes), "new", len(fresh), "already allocated", sharedOwners)
print(
    "edges",
    len(edges),
    "contacts",
    sum(counts.values()),
    "types",
    Counter(x["nt"] for x in cells),
)
text = json.dumps(result, allow_nan=False, separators=(",", ":")) + "\n"
path = stem / "oral_returns.json"
if args.check:
    assert path.read_text() == text
else:
    path.write_text(text)
