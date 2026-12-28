"""Anatomical closure from AN06B002 to wing premotor and motor populations.

Both signs and all four target groups are selected before dynamical tests.
Existing motor and grooming projections have priority over new contacts.
"""

import argparse
import csv
import json
from collections import Counter
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parents[1]
raw = root / "native_fly/graph"
parser = argparse.ArgumentParser()
parser.add_argument("--check", action="store_true")
parser.add_argument(
    "--out", type=Path, default=root / "thirst_circuit/landing_inputs.json"
)
args = parser.parse_args()


def read(name):
    return json.loads((root / (name + ".json")).read_bytes())


def lab(name):
    return read("thirst_circuit/" + name)


ptr, post, num = [
    np.load(raw / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
]
sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f4")


def forward(i):
    a, b = int(ptr[i]), int(ptr[i + 1])
    return zip(post[a:b].tolist(), num[a:b].tolist())


def inputs(dest):
    v = Counter()
    marker = np.zeros(len(ptr) - 1, bool)
    marker[list(dest)] = True
    for k in range(0, len(post), 250000):
        hits = np.flatnonzero(marker[post[k : k + 250000]]) + k
        for i, w in zip(
            (np.searchsorted(ptr, hits, side="right") - 1).tolist(), num[hits].tolist()
        ):
            v[i] += w
    return v


motor = read("motor/projections")
m = motor["groups"]
power = lab("wing_power")
core = lab("circuit")["unified"]
flight = read("motor/initiation")
prep = lab("maintenance")
owned = {
    r["idx"]
    for r in core["nodes"]
    + lab("afferents")["nodes"]
    + lab("segmental_taste")["nodes"]
    + lab("dendrite")["convergence"]["nodes"]
}
tables = [
    motor,
    power,
    flight,
    prep,
    lab("display"),
    lab("social"),
    lab("engagement"),
    lab("court_inputs"),
    lab("direction"),
    read("motor/periphery"),
    read("motor/grooming"),
    read("motor/thoracic-groom"),
    read("reproduction/male"),
]
for sheet in tables:
    owned.update(*sheet["groups"].values())
owned.update(lab("recruitment")["local"])
threshold = 20
# Contact with one of these populations establishes an anatomical path,
# not a criterion on the magnitude of a simulated behaviour.
targets = set(m["ifm"] + m["tect"] + m["restrict"] + flight["groups"]["upper"])
moon = set(m["moon"])
after = Counter()
for i in moon:
    for j, n in forward(i):
        after[j] += n
before = inputs(targets)
one = {i for i, v in after.items() if v >= threshold} - moon - targets
two = {i for i, v in before.items() if v >= threshold} - moon - targets
shared = {
    (i, j) for i in one for j, n in forward(i) if j in two and n >= threshold and i != j
}
via = (one & two) | {j for pair in shared for j in pair}

# The current model represents these cell pools with the actual MaleCNS
# index. A measured axon can reach cells in more than one functional group.
groups = {
    k: power["groups"][k]
    for k in (
        "moon",
        "contact",
        "wingCS",
        "land",
        "raise",
        "gf",
        "long",
        "ifm",
        "tect",
        "restrict",
        "drive",
        "boost",
        "relay",
        "swerve",
        "saccade",
        "start",
    )
}
for key in ["wingsIN", "dvmIN", "gfc", "psi", "contactIN"]:
    groups[key] = m[key]
groups["inhibit"] = flight["groups"]["inhibit"]
# A subset of vpre receives both head-grooming and wing currents. The
# membrane stays in its original vector and is updated just once.
groups["vpre"] = prep["groups"]["vpre"]
needed = via | set().union(*groups.values())
rows = {}
with open(raw / "nodes.csv") as source:
    for i, r in enumerate(csv.DictReader(source)):
        if i in needed:
            rows[i] = (int(r["bodyId"]), r["type"], r["superclass"])
new = sorted(
    i
    for i in via - owned
    if rows[i][1] and rows[i][2] in ("vnc_intrinsic", "ascending_neuron")
)
groups["local"] = new
roles = {i: (k, j) for k, g in groups.items() for j, i in enumerate(g)}
assert len(roles) == sum(map(len, groups.values())), "Duplicate owners"
active = via & roles.keys()
vpre = sorted(i for i in active if roles[i][0] == "vpre")
mid = sorted(i for i in active if roles[i][0] == "relay")
print("nominated", len(via), "new", len(new), "vpre", len(vpre), "power", len(mid))
print("local", Counter(rows[i][1] for i in new).most_common(10))
print("shared", Counter(rows[i][1] for i in vpre))
print("reserved", len(via - roles.keys()))
print(
    "effective paths",
    len(one & two & active),
    len([(i, j) for i, j in shared if i in active and j in active]),
)
# Explicit pair-by-pair ownership: projected contacts and *all* existing
# motor maps are excluded even when a source is also a terminal in another map.
prior = set()
for table in [motor, flight, power, prep, read("motor/jump-map")]:
    reg = table["groups"]
    for k, e in table["edges"].items():
        src, dst = k.split(">")
        if src not in reg or dst not in reg:
            continue
        if src not in groups and not set(reg[src]) & roles.keys():
            continue
        if dst not in groups and not set(reg[dst]) & roles.keys():
            continue
        for a, b in zip(e[::3], e[1::3], strict=True):
            i, j = reg[src][b], reg[dst][a]
            if i in roles and j in roles:
                prior.add((i, j))
selected = set(new) | set(vpre)
connected = selected | set(mid)
efferent = set().union(
    *(set(groups[k]) for k in ["wingsIN", "tect", "restrict", "inhibit", "ifm"])
) | set(flight["groups"]["upper"])
edges = {}
seen = set()
coverage = Counter()
for i, (source, pre) in roles.items():
    if source == "vpre" and i not in selected:
        continue
    for j, n in forward(i):
        if i == j or j not in roles or (i, j) in prior:
            continue
        dest, pos = roles[j]
        # Keep the local recurrent network and its connections to each live
        # segment of the flight motor. Other direct efferent projections are
        # already represented. The reciprocal Tect->IN06B066 arm was missing.
        local = j in selected
        relay = j in connected and i in connected
        terminal = j in efferent and i in connected
        reciprocal = dest in ("tect", "restrict", "wingsIN") and source in (
            "tect",
            "restrict",
            "wingsIN",
            "wingCS",
        )
        if not (local or relay or terminal or reciprocal):
            continue
        if dest == "raise" and j not in flight["groups"]["upper"]:
            continue
        assert (i, j) not in seen
        seen.add((i, j))
        coverage[rows[i][1], rows[j][1]] += n
        edges.setdefault(source + ">" + dest, []).extend((pos, pre, n))
counts = Counter()
for key, e in edges.items():
    counts[key.split(">")[1]] += sum(e[2::3])
print("contacts", len(seen), sum(counts.values()), counts)
print(
    "IN12B002",
    [
        (rows[i][0], roles[i], after[i])
        for i in sorted(selected)
        if rows[i][1] == "IN12B002"
    ],
)
print("top", coverage.most_common(14))
cells = {str(i): [rows[i][0], rows[i][1], 0, float(sign[i])] for i in roles}
obj = {
    "specimen": "MaleCNS v1.0",
    "minimum": threshold,
    "cells": cells,
    "groups": groups,
    "edges": edges,
    "fore": [roles[i][1] for i in vpre],
    "active": sorted(active),
}
s = json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n"
if args.check:
    assert args.out.read_text() == s
else:
    args.out.write_text(s)
