"""Trace additional grooming and postural connections in MaleCNS v1.0.

BRK is a six-cell literature synonym subset of AN19A018. Never substitute
all AN19A018s. Upstream BRK inputs and intervening GNG neurons are candidate
homologies, not established functional assignments in this individual.
"""
import argparse
import csv
import json
from pathlib import Path
from collections import defaultdict

import numpy as np
import pyarrow.feather as feather

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "thirst_circuit/maintenance.json"
parser = argparse.ArgumentParser()
parser.add_argument("--check", action="store_true")
args = parser.parse_args()
graph = ROOT / "native_fly/graph"
ptr, post, counts = (
    np.load(graph / (key + ".npy"), mmap_mode="r") for key in ("ptr", "post", "counts")
)
sign = np.fromfile(ROOT / "fly-brain/public/data/ntsign.bin", dtype="<f4")
types = defaultdict(list)
ids = []
roles = []
with (graph / "nodes.csv").open() as f:
    for i, r in enumerate(csv.DictReader(f)):
        ids.append(int(r["bodyId"]))
        roles.append(r["superclass"])
        types[r["type"]].append(i)
ann = feather.read_table(
    ROOT / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns=[
        "bodyId",
        "synonyms",
        "type",
        "somaNeuromere",
        "somaSide",
        "rootSide",
        "instance",
    ],
    memory_map=True,
    use_threads=False,
)
by_idx = {i: t for t, ix in types.items() for i in ix}


def ftype(i):
    return by_idx[i]


def read(name):
    return json.loads((ROOT / name).read_text())


front, rear = read("motor/grooming.json"), read("motor/thoracic-groom.json")
core = read("thirst_circuit/circuit.json")["unified"]
bid_idx = {b: i for i, b in enumerate(ids)}
subset = []
for key in (
    "BM_InOm",
    "DNg35",
    "DNg62",
    "DNge078",
    "AN19A018",
    "GNG555",
    "AN05B007",
    "DNge129",
    "GNG114",
    "DNg98",
    "DNge142",
):
    subset.extend(types[key])
for name, ix in types.items():
    if name.startswith("DNg12_"):
        subset.extend(ix)


# Apply the same one-hop premotor and indirect hemilineage criterion as
# motor/grooming.py to the UNION of antennal and head-sweep DNs. A pool
# selected only from DNg07/08 would lose even direct aDN contacts to leg MNs.
def targets(indices):
    return {int(t) for i in indices for t in post[ptr[i] : ptr[i + 1]]}


def projects_to(candidates, dest):
    destinations = set(dest)
    return sorted(
        i
        for i in candidates
        if any(j in destinations for j in post[ptr[i] : ptr[i + 1]])
    )


dn_all = front["groups"]["dn"] + [
    i
    for i in subset
    if ftype(i).startswith("DNg12_") or ftype(i) in ["DNg62", "DNge078"]
]
leg_mn = front["groups"]["motor"]
vpre = projects_to([i for i in targets(dn_all) if roles[i] == "vnc_intrinsic"], leg_mn)
vint = projects_to(
    [
        i
        for i in targets(vpre).difference(vpre)
        if ftype(i).startswith(("IN13A", "IN13B"))
    ],
    leg_mn,
)
subset += vpre + vint
bids = {ids[j] for j in subset}
notes = {int(k["bodyId"]): k for k in ann.to_pylist() if k["bodyId"] in bids}


def synonym(name):
    return sorted(
        bid_idx[i] for i, nd in notes.items() if name in (nd["synonyms"] or "")
    )


brk = synonym("Sapkal 2024: BRK")
adn1, adn2 = synonym("Hampel 2015: aDN1"), synonym("Hampel 2015: aDN2")
assert len(brk) == 6 and len(adn1) == len(adn2) == 2


def family(*names):
    return sorted(i for t in names for i in types[t])


new = {
    "vpre": vpre,
    "vint": vint,
    "eye": types["BM_InOm"],
    "relay": types["DNg35"],
    "adn": adn1 + adn2,
    "sweep": family(*(t for t in types if t.startswith("DNg12_"))),
    "brk": brk,
    # candidate two-hop inhibitory paths with both legs in this specimen
    "off": family("GNG555", "AN05B007", "DNge129", "GNG114"),
    "compete": family("DNg98", "DNge142"),
}
core_map = {n["idx"]: n for n in core["nodes"]}
new_flat = sum(new.values(), [])
assert not (set(new_flat) & set(core_map))
assert len(new_flat) == len(set(new_flat))
front_keys = ["sensory", "central", "dn"]
back_keys = ["inh", "mgt", "one", "two", "three"]
sources = {k: front["groups"][k] for k in front_keys}
sources.update({k: rear["groups"][k] for k in back_keys})
sources["frontMN"] = leg_mn
sources["walk"] = [n["idx"] for n in core["nodes"] if n["type"] == "DNg100"]
groups = {**sources, **new}
assert len(set(sum(groups.values(), []))) == sum(map(len, groups.values()))
cells = {}
for i in new_flat:
    nd = notes[ids[i]]
    side = nd["rootSide"] or nd["somaSide"] or (nd["instance"] or "?")[-1]
    cells[i] = [
        ids[i],
        nd["type"],
        {"L": 1, "R": 2}.get(side, 0),
        float(sign[i]),
        nd["somaNeuromere"],
        nd["synonyms"],
    ]
for name, src in sources.items():
    for i in src:
        if name != "walk":
            assert (
                int(
                    (front if name in front_keys or name == "frontMN" else rear)[
                        "cells"
                    ][str(i)][0]
                )
                == ids[i]
            )
# Existing groups stay in their source JSON. Store sparse triples in their original order.
edges = {}


def links(src, dst):
    to = {idx: k for k, idx in enumerate(groups[dst])}
    out = []
    for j, i in enumerate(groups[src]):
        for p in range(int(ptr[i]), int(ptr[i + 1])):
            target = int(post[p])
            if target in to and target != i:
                out.extend([to[target], j, int(counts[p])])
    if out:
        edges[src + ">" + dst] = out


for dst, pre in {
    "relay": ["eye"],
    "adn": ["sensory", "central", "eye"],
    "sweep": ["eye", "relay", "sensory", "central", "adn"],
    "vpre": ["adn", "sweep", "dn"],
    "vint": ["vpre", "vint"],
    "frontMN": ["adn", "sweep", "dn", "vpre", "vint"],
    "compete": ["adn", "sweep", "dn", "brk"],
    "mgt": ["compete"],
    "brk": ["adn", "sweep", "vpre", "vint", "inh", "mgt", "one", "two", "three"],
    "off": ["brk"],
    "walk": ["off", "brk"],
}.items():
    for src in pre:
        links(src, dst)
assert sum(edges["adn>brk"][2::3]) == 149
assert sum(edges["sweep>brk"][2::3]) == 15
assert all(sign[i] < 0 for i in new["off"] + new["compete"])
out = {
    "specimen": "MaleCNS v1.0",
    "groups": {**new, "walk": sources["walk"]},
    "cells": cells,
    "edges": edges,
}
text = (
    json.dumps(out, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n"
)
if args.check:
    assert OUT.read_text() == text
else:
    OUT.write_text(text)
print("cells", len(cells), "edges", sum(len(t) // 3 for t in edges.values()))
for k, t in edges.items():
    print(k, len(t) // 3, sum(t[2::3]))
