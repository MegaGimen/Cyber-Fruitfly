"""All resolved, already integrated inputs to male ascending feedback cells.

These neurons have 8,837 contacts in this specimen. Their earlier input
table contained only pIP10, pMP2, dPR1, TN1a and vPR6. Index by physical
axon first so the same presynaptic cell cannot enter from two subcircuits.
"""

import csv
import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parents[1]
src = root / "native_fly/graph"


def db(name):
    return json.loads((root / (name + ".json")).read_bytes())


def lab(name):
    return db("thirst_circuit/" + name)


court = lab("court_inputs")
mot = db("reproduction/male")
head = (
    lab("circuit")["unified"]["nodes"]
    + lab("afferents")["nodes"]
    + lab("segmental_taste")["nodes"]
    + lab("dendrite")["convergence"]["nodes"]
)
power = lab("wing_power")
land = lab("landing_inputs")
groom = lab("maintenance")
social = lab("social")
motor = db("motor/projections")
roles = {}


def register(k, group, slots=None):
    for j, i in enumerate(group):
        roles.setdefault(i, (k, j if slots is None else slots[j]))


for k in ["an", "pmp", "pip", "dpr", "tn", "vpr"]:
    assert court["groups"][k] == social["groups"][k] == mot["groups"][k]
    register(k, mot["groups"][k])
register("head", [n["idx"] for n in head])
for k in social["songVNC"]["interneurons"]:
    register("song." + k, social["groups"][k])
for k in ("vpre", "vint", "brk", "off"):
    register("care." + k, groom["groups"][k])
for k in ("arm", "joint", "jaw"):
    register("terminal." + k, lab("engagement")["groups"][k])
for k in ("wingCS", "contact", "relay"):
    register("wing." + k, power["groups"][k])
register("landing", land["groups"]["local"])
for k in (
    "tect",
    "restrict",
    "wingsIN",
    "chirp",
    "gfDrive",
    "dvmIN",
    "steerMN",
    "chin",
    "psi",
):
    if k in motor["groups"]:
        register("flight." + k, motor["groups"][k])
for k, g in court["groups"].items():
    register(k, g, court["maps"].get(k))
ptr, posts, counts = [
    np.load(src / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
]
sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f4")
target = mot["groups"]["an"]
loc = {i: j for j, i in enumerate(target)}
mask = np.zeros(len(ptr) - 1, bool)
mask[target] = True
by = Counter()
den = [0] * len(target)
covered = [0] * len(target)
keep = set()
edges = {}
seen = set()
prior = set()
for k in ("pmp", "pip", "dpr", "tn", "vpr"):
    row = mot["edges"][k + ">an"]
    for dest, pre, n in zip(row[::3], row[1::3], row[2::3], strict=True):
        prior.add((mot["groups"][k][pre], target[dest], n))
for start in range(0, len(posts), 180000):
    part = slice(start, start + 180000)
    ix = np.flatnonzero(mask[posts[part]]) + start
    for i, j, n in zip(
        (np.searchsorted(ptr, ix, side="right") - 1).tolist(),
        posts[ix].tolist(),
        counts[ix].tolist(),
        strict=True,
    ):
        to = loc[j]
        den[to] += n
        if i == j or i not in roles:
            continue
        assert (i, j, n) not in seen
        seen.add((i, j, n))
        covered[to] += n
        k, slot = roles[i]
        by[k] += n
        keep.add(i)
        edges.setdefault(k, []).append([slot, to, n, i])
assert len(target) == 10 and sum(den) == 8837 and prior.issubset(seen)
assert sum(t[2] for t in prior) == 506
cells = {}
with open(src / "nodes.csv") as stream:
    for i, a in enumerate(csv.DictReader(stream)):
        if i in keep or i in loc:
            cells[str(i)] = [int(a["bodyId"]), a["type"], float(sign[i])]
for i in target:
    assert cells[str(i)][:2] == mot["cells"][str(i)][:2]
print(
    "covered", sum(covered), "of", sum(den), "pairs", len(seen), "known", len(prior), by
)
print("cells", [(cells[str(i)][0], n, l) for i, n, l in zip(target, covered, den)])
print("types", Counter(cells[str(i)][1] for i in keep).most_common(14))
obj = {
    "target": target,
    "full": den,
    "covered": covered,
    "cells": cells,
    "edges": edges,
}
txt = json.dumps(obj, allow_nan=False, separators=(",", ":")) + "\n"
f = root / "thirst_circuit/song_feedback.json"
if "--check" in sys.argv:
    assert txt == f.read_text()
else:
    f.write_text(txt)
