"""MaleCNS: preserve chemical contacts via one additional intermediate onto
pC1, aSP22, pIP10, and pMP2. Select both signs before running any trials.
Existing integration sites keep their own state; only missing pairs are added.
"""

import argparse
import csv
import json
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--check", action="store_true")
cfg = parser.parse_args()


def read(name):
    return json.loads((root / (name + ".json")).read_text())


folder = root / "native_fly/graph"
ptr, post, count = [
    np.load(folder / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
]
sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f4")
types = []
ids = []
classes = []
for row in csv.DictReader((folder / "nodes.csv").open()):
    types.append(row["type"])
    ids.append(int(row["bodyId"]))
    classes.append(row["superclass"])


def forward(i):
    start, stop = int(ptr[i]), int(ptr[i + 1])
    return zip(post[start:stop].tolist(), count[start:stop].tolist())


def lab(k):
    return read("thirst_circuit/" + k)


social = lab("social")
st = lab("recruitment")
wing = lab("wing_power")
display = lab("display")
motor = read("motor/projections")
m = lab("maintenance")
base = lab("circuit")["unified"]
occupied = {n["idx"] for n in base["nodes"]} | set(st["local"])
for d in (
    social,
    wing,
    display,
    m,
    motor,
    lab("engagement"),
    lab("direction"),
    lab("axillary"),
    read("motor/initiation"),
    read("reproduction/male"),
    read("motor/periphery"),
):
    occupied.update(*d["groups"].values())
sources = {}


def use(name, seq):
    sources[name] = list(seq)


for k in (
    "pc",
    "engage",
    "pip",
    "pmp",
    "vab",
    "mal",
    "lc",
    "vis",
    "va",
    "da",
    "dc1",
    "lc1",
    "aspK",
    "ppn",
    "an",
    "relay",
    "tarsal",
    "dpr",
    "tn",
    "vpr",
):
    use(k, social["groups"][k])
for k in (
    "touchIN",
    "mdn",
    "aotu",
    "lh",
    "bridge",
    "gf",
    "long",
    "moon",
    "swerve",
    "land",
    "drive",
    "loom",
):
    use(k, motor["groups"][k])
use("power", wing["groups"]["relay"])
use("launch", st["local"])
use("head", [n["idx"] for n in base["nodes"]])
groups = {}
maps = {}
roles = {}
for key, source in sources.items():
    selected = []
    pos = []
    for j, i in enumerate(source):
        if i in roles:
            continue
        roles[i] = (key, len(selected))
        selected.append(i)
        pos.append(j)
    if selected:
        groups[key] = selected
        if len(selected) != len(source):
            maps[key] = pos
targets = {"pc", "engage", "pip", "pmp"}
outcomes = set().union(*(groups[k] for k in targets))
assert len(outcomes) == 162
# Group stimuli by the cell population that releases transmitter, preserving
# individual affinity patterns within and between sensory modalities.
maxIn = Counter()
for name, g in groups.items():
    if name in ["power", "launch", "head", "touchIN", "drive"]:
        continue
    net = Counter()
    for i in g:
        for j, n in forward(i):
            if i != j:
                net[j] += n
    for i, total in net.items():
        maxIn[i] = max(maxIn[i], total)
new = []
for i, v in maxIn.items():
    if v < 20 or i in occupied or not types[i]:
        continue
    if classes[i] in ("sensory", "vnc_motor", "motor", "optic_receptors"):
        continue
    if sum(n for j, n in forward(i) if j in outcomes) >= 20:
        new.append(i)
groups["middle"] = sorted(new)
print("relays", len(new), "classes", Counter(classes[i] for i in new))
print("types", Counter(types[i] for i in new).most_common(20))
for j, i in enumerate(groups["middle"]):
    roles[i] = ("middle", j)
assert len(roles) == sum(map(len, groups.values()))
edges = defaultdict(list)
taken = set()
for i, (src, pre) in roles.items():
    for j, n in forward(i):
        if j not in roles or i == j:
            continue
        dst, target = roles[j]
        if not (
            dst == "middle" and src != "middle" or src == "middle" and dst in targets
        ):
            continue
        assert (i, j) not in taken
        edges[src + ">" + dst].extend((target, pre, n))
        taken.add((i, j))
# No copies of cells that do not project into this preparation are needed.
needed = set().union(*(k.split(">") for k in edges))
for key in list(groups):
    if key not in needed:
        del groups[key]
        maps.pop(key, None)
cells = {
    i: [ids[i], types[i], 0, float(sign[i])] for i in roles if roles[i][0] in needed
}
summary = Counter()
for key, row in edges.items():
    summary[key] = sum(row[2::3])
print("edges", len(taken), "contacts", sum(summary.values()), "scale", dict(summary))
for k in ["pc", "engage", "pip", "pmp"]:
    c = Counter()
    for j, i, n in zip(*(edges["middle>" + k][a::3] for a in range(3))):
        c[types[groups["middle"][i]]] += n
    print(k, c.most_common(10))
info = {
    "specimen": "MaleCNS v1.0",
    "threshold": 20,
    "groups": groups,
    "maps": maps,
    "cells": cells,
    "edges": dict(edges),
}
text = json.dumps(info, allow_nan=False, separators=(",", ":")) + "\n"
path = root / "thirst_circuit/court_inputs.json"
if cfg.check:
    assert path.read_text() == text
else:
    path.write_text(text)
