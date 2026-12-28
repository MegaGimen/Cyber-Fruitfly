"""A compact, optional spiking input layer for the existing local male model.

Legacy sensor and relay identities are the starting set. Discover a single
intervening cell only if both its incoming and outgoing contact counts
meet the pre-existing 20-contact criterion. No behavioural trial is read.
Keep recurrent edges inside that set and the original incoming load of
every receiver. The two compartmentalised DA1 cells are split once.
"""

import csv
import gzip
import json
import sys
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parents[1]
data = root / "thirst_circuit"
raw = root / "native_fly/graph"


def read(k):
    return json.loads((root / (k + ".json")).read_bytes())


def lab(k):
    return read("thirst_circuit/" + k)


def body(k):
    return read("unified/" + k)


def union(arrays):
    return set().union(*arrays)


ant = body("antenna_ids")["indices"]
leg = body("leg_ids")["indices"]
fore = body("foreleg_ids")["indices"]
va = body("va_ids")["indices"]
region = body("da1_sites")
dsp = lab("display")["groups"]
social = lab("social")["groups"]
afferent = union([ant[k] for k in ant if k.startswith("ORN_DA1_")])
afferent.update(
    *(leg[k] for k in leg if k.startswith(("LgAG1_", "LgLG1a_", "LgLG1b_")))
)
afferent.update(*(fore[k] for k in ("LgLG5", "LgLG6", "LgLG7", "LgLG8", "ORN_VA1v")))
afferent.update(dsp["tactile"])
# CandidateRoom also transduces the registered Ir52 fields. These
# receptors may receive feedback even when all emitted currents vanish.
ir52 = body("ir52_ids")
organs = union(ir52["indices"])
assert len(organs) == 226
if "--initial-assay" not in sys.argv:
    afferent.update(organs)

ports = union(
    [dsp["tactile"], dsp["seven"], social["va"], social["da"], social["tarsal"]]
)
assert set(dsp["seven"] + social["tarsal"]).issubset(afferent)
required = afferent | ports | union(va.values()) | union(ant.values())
panel = read("perception/panel")
watch = {idx: bid for rows in panel.values() for idx, bid in rows}
if "--initial-assay" not in sys.argv and "--before-panel" not in sys.argv:
    required.update(watch)

assert set(region["parents"]).issubset(required)
owners = set()
for k in [
    "circuit",
    "afferents",
    "segmental_taste",
    "dendrite",
    "state_relays",
    "taste_feedback",
]:
    q = lab(k)
    q = q.get("unified", q.get("convergence", q))
    owners.update(row["idx"] for row in q["nodes"])
for k in [
    "court_inputs",
    "social",
    "engagement",
    "display",
    "wing_power",
    "maintenance",
    "direction",
    "axillary",
    "landing_inputs",
]:
    owners.update(*lab(k)["groups"].values())
owners.update(lab("recruitment")["local"])
owners.update(c[0] for c in lab("frontal_network")["newCells"])
for k in [
    "motor/projections",
    "motor/compass",
    "motor/periphery",
    "motor/initiation",
    "motor/oral",
    "reproduction/male",
]:
    owners.update(*read(k)["groups"].values())

# Use the registered original cell indices throughout annotation matching.
# No optical cell population is injected here. Optics already has its own
# phototransduction, motion and frontal pathways.
info = read("docs/cns/index")
nodeinfo = info["nodes"]
nodes = gzip.decompress((root / "docs/cns" / nodeinfo["file"]).read_bytes())
assert sha256(nodes).hexdigest() == nodeinfo["contentHash"]
N = region["original"]
assert N == info["n"] == 165122
labels = np.frombuffer(nodes, offset=16 + 4 * N, dtype="<u4", count=N)
polarity = np.frombuffer(nodes, offset=16 + 8 * N, dtype="<f4", count=N)
motor = np.frombuffer(nodes, dtype="u1", offset=16 + 12 * N, count=N)
sensory = np.frombuffer(nodes, dtype="u1", offset=16 + 13 * N, count=N)
ptr, post, counts = [
    np.load(raw / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
]
assert np.array_equal(ptr, np.frombuffer(nodes, offset=12, dtype="<u4", count=N + 1))
assert not any(motor[i] for i in required)
assert all(int(labels[i]) == bid for i, bid in watch.items())
full = np.zeros(N, dtype=np.int64)
for b in range(0, len(post), 120000):
    h = slice(b, b + 120000)
    full += np.bincount(post[h], weights=counts[h], minlength=N).astype(np.int64)
assert int(full.sum()) == 124025046


for receptive_field, group in zip(ir52["regions"], ir52["indices"], strict=True):
    assert [int(labels[i]) for i in group] == receptive_field["ids"]
    assert all(sensory[i] and not motor[i] for i in group)


def forward(i):
    x = slice(ptr[i], ptr[i + 1])
    return zip(post[x].tolist(), counts[x].tolist(), strict=True)


frontier = Counter()
addressed = afferent | ports
for i in sorted(addressed):
    for j, n in forward(i):
        if j in owners or j in required or sensory[j] or motor[j]:
            continue
        frontier[j] += n
neighbors = {
    i
    for i, n in frontier.items()
    if n >= 20 and sum(w for j, w in forward(i) if j in addressed) >= 20
}
assert not neighbors & owners
chosen = required | neighbors
extra = set(range(N, N + len(region["counts"])))
order = sorted(chosen | extra)
local = {i: j for j, i in enumerate(order)}


def base(i):
    return i if i < N else region["parents"][(i - N) // 2]


names = {}
with (raw / "nodes.csv").open() as table:
    for i, row in enumerate(csv.DictReader(table)):
        if i in chosen:
            assert int(row["bodyId"]) == labels[i]
            names[i] = row["type"]
move = defaultdict(list)
fan = [int(full[i]) if i < N else 0 for i in order]
for a, b, n in region["entries"]:
    i, j = base(a), base(b)
    move[i, j].append((a, b, n))
    if b != j:
        fan[local[j]] -= n
        fan[local[b]] += n
for j, n in enumerate(region["counts"]):
    assert fan[local[N + j]] == n[0]
rows = [[] for i in order]


def put(i, j, n):
    if i in local and j in local and n:
        assert 0 < n <= 4095
        rows[local[i]].append((local[j], n))


# Match the observation worker's stable target order *before* the
# four arbor projections are distributed (tools/pack_cns.py).
for i in sorted(chosen):
    for j, n in sorted(forward(i), key=lambda pair: pair[0]):
        for a, b, w in move.get((i, j), ()):
            put(a, b, w)
            n -= w
            assert n >= 0
        put(i, j, n)
cells = []
offset = [0]
edge = []
for k, i in enumerate(order):
    b = base(i)
    assert fan[k] >= 0
    cells.append(
        [
            i,
            int(labels[b]),
            names[b],
            float(polarity[b]),
            int(sensory[b]),
            int(motor[b]),
            fan[k],
        ]
    )
    for j, n in rows[k]:
        edge.append(j | (n << 18))
    offset.append(len(edge))
assert len(order) < 1 << 18
total = sum(v >> 18 for v in edge)
obj = {
    "cells": cells,
    "ptr": offset,
    "links": edge,
    "contacts": total,
    "extraCompartments": len(extra),
    "starting": len(required),
    "ports": len(ports),
    "afferents": len(afferent),
    "additional": len(neighbors),
    "sourceIndex": nodeinfo["contentHash"],
    "originalN": N,
}
print(
    "required",
    len(required),
    "in",
    len(afferent),
    "out",
    len(ports),
    "extra relay",
    len(neighbors),
    "cells",
    len(cells),
    "pairs",
    len(edge),
    "contacts",
    total,
)
print("additional", Counter(names[i] for i in neighbors).most_common(20))
print("origins", Counter(names[i] for i in required).most_common(18))
print("reused labels", Counter(names[i] for i in required & owners).most_common(18))
path = data / "peer_inputs.json"
text = json.dumps(obj, allow_nan=False, separators=(",", ":")) + "\n"
if "--initial-assay" in sys.argv:
    # Reproduce the negative preparation without replacing the live dataset.
    assert (
        sha256(text.encode()).hexdigest()
        == "1361d0e5bb9dce93dd85c5fd9404d9557dabe1ec231dc6d2e3f49b00dc03966f"
    )
elif "--before-panel" in sys.argv:
    assert (
        sha256(text.encode()).hexdigest()
        == "1dcf84af26aa6066768c21a89b083d6c36c404ecc6c8e7da92a584817d18e9b7"
    )
elif "--check" in sys.argv:
    assert path.read_text() == text
else:
    dest = Path(sys.argv[sys.argv.index("--out") + 1]) if "--out" in sys.argv else path
    dest.write_text(text)
