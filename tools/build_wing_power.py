"""Trace feedforward convergence onto identified wing motor and drive cells.

Preserves the existing DNg02, DNa08, DNa10, Moonlander, AN19B001 and
DLM/DVM cell identities. Find relay candidates regardless of NT sign.
Do not duplicate cells already integrated by another local preparation.
"""

import argparse
import csv
import json
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

p = argparse.ArgumentParser()
p.add_argument("--check", action="store_true")
args = p.parse_args()
root = Path(__file__).resolve().parents[1]
raw = root / "native_fly/graph"


def read(name):
    return json.loads((root / name).read_text())


ptr, post, counts = [
    np.load(raw / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
]
sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f4")
ids = []
types = []
by = defaultdict(list)
for i, r in enumerate(csv.DictReader((raw / "nodes.csv").open())):
    ids.append(int(r["bodyId"]))
    types.append(r["type"])
    by[r["type"]].append(i)


def out(i):
    s, e = int(ptr[i]), int(ptr[i + 1])
    return zip(post[s:e].tolist(), counts[s:e].tolist())


def forward(indices):
    c = Counter()
    for i in indices:
        for j, w in out(i):
            if i != j:
                c[j] += w
    return c


flight = read("motor/projections.json")
motor = flight["groups"]
old = read("thirst_circuit/recruitment.json")
core = read("thirst_circuit/circuit.json")["unified"]
social = read("thirst_circuit/social.json")
pattern = read("thirst_circuit/engagement.json")
groups = {
    k: motor[k]
    for k in [
        "moon",
        "land",
        "raise",
        "contact",
        "wingCS",
        "gf",
        "long",
        "swerve",
        "ifm",
        "drive",
        "boost",
        "vertical",
        "bank",
        "flowIN",
        "bridge",
        "saccade",
        "glide",
        "restrict",
        "tect",
    ]
}
groups["start"] = [old["local"][k] for k in old["maps"]["drive"]]
groups["pc"] = social["groups"]["pc"]
groups["BB"] = by["DNg60"]
groups["FG"] = by["GNG458"]
assert set(groups["moon"]) == set(by["AN06B002"])
assert len(groups["start"]) == 22
owned = {n["idx"] for n in core["nodes"]} | set(old["local"])
for rec in [
    flight,
    social,
    pattern,
    *(
        read("thirst_circuit/" + k + ".json")
        for k in ["maintenance", "direction", "display"]
    ),
]:
    for indices in rec["groups"].values():
        owned.update(indices)
role = {i: key for key, v in groups.items() for i in v}
assert len(role) == sum(map(len, groups.values())), "Duplicate source"
receivers = set(groups["drive"] + groups["boost"] + groups["ifm"])
upper = set(by["AN19B001"])
assert upper.issubset(groups["raise"])

classes = defaultdict(set)
for src in ("moon", "start", "raise", "land", "wingCS", "gf"):
    for i, n in forward(groups[src]).items():
        if n < 20 or i in receivers or i in groups[src] or not types[i]:
            continue
        if sum(w for j, w in out(i) if j in receivers) >= 20:
            classes[types[i]].add(src)
chosen = {
    k
    for k, roles in classes.items()
    if len(roles) >= 2 or roles.intersection({"moon", "start"})
}
# Leg pressure and transient bristle signals have routes distinct
# from Moonlander. Keep both signs under the same inclusion criterion.
for src in ("contact", "moon", "wingCS", "land"):
    for i, n in forward(groups[src]).items():
        if n < 20 or not types[i].startswith(("IN", "AN", "DN")):
            continue
        if sum(w for j, w in out(i) if j in upper) >= 20:
            chosen.add(types[i])
nominated = {i for k in chosen for i in by[k]}
reserved = nominated & owned
# Inputs already handled by the thoracic model do not receive extra copies.
# Keep newly identified intermediates and read known motor/descending states.
groups["relay"] = sorted(nominated - owned)
role.update({i: "relay" for i in groups["relay"]})
assert groups["relay"]
print(
    "selected",
    len(groups["relay"]),
    "in",
    len({types[i] for i in groups["relay"]}),
    "types",
)
print("other owners", Counter(types[i] for i in reserved))
print("relay", Counter(types[i] for i in groups["relay"]))
# Direct and all selected second-order edges; keep source-side raw counts.
# The published AN19B001 onset projection and the existing drive -> IFM
# and wing feedback projections are not added again.
existing = {k for k in flight["edges"]}
edges = {}
count = Counter()
index = {i: s for v in groups.values() for s, i in enumerate(v)}
for i, src in role.items():
    for j, n in out(i):
        if j not in role or i == j:
            continue
        dst = role[j]
        name = src + ">" + dst
        if name in existing:
            continue
        if dst == "relay" and src != "relay" or dst in ("drive", "boost", "ifm") and src in (
            "contact",
            "moon",
            "start",
            "raise",
            "gf",
            "land",
            "relay",
            "FG",
            "BB",
            "pc",
            "wingCS",
            "long",
            "swerve",
            "vertical",
            "glide",
        ) or dst in ("saccade", "bank") and src in (
            "moon",
            "start",
            "raise",
            "land",
            "relay",
            "pc",
            "vertical",
            "drive",
            "boost",
        ) or dst == "start" and src in ("BB", "land", "moon") or j in upper and src in ("relay", "contact", "moon", "land"):
            pass
        else:
            continue
        edges.setdefault(name, []).extend([index[j], index[i], n])
        count[name] += n
groups_meta = {str(i): [ids[i], types[i], 0, float(sign[i])] for i in role}
print(
    "new contacts",
    sum(count.values()),
    "pairs",
    sum(len(v) // 3 for v in edges.values()),
)
for k in [
    "contact",
    "moon",
    "start",
    "BB",
    "relay",
    "raise",
    "wingCS",
    "drive",
    "land",
]:
    print(k, {t: n for t, n in count.items() if t.startswith(k + ">")})
assert not set(edges) & existing
assert not set(groups["relay"]) & owned
assert set(groups["start"]) == {old["local"][k] for k in old["maps"]["drive"]}
lookup = {n["idx"]: i for i, n in enumerate(core["nodes"])}
maps = {k: [lookup[i] for i in groups[k]] for k in ("FG", "BB")}
data = {
    "specimen": "MaleCNS v1.0",
    "groups": groups,
    "cells": groups_meta,
    "edges": edges,
    "maps": maps,
    "threshold": 20,
    "reserved": sorted(ids[i] for i in reserved),
}
outpath = root / "thirst_circuit/wing_power.json"
text = json.dumps(data, separators=(",", ":"), allow_nan=False) + "\n"
if args.check:
    assert text == outpath.read_text()
else:
    outpath.write_text(text)
