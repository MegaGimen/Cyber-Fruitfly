"""MaleCNS v1.0 threat display projections and shared locomotor outputs.

Cao & Anderson (2026) identify CL062, DNpe050, DNp60, AVLP491 and
AVLP710m. IN19B007 and the additional afferent/motor relays are anatomical
hypotheses. No fitting to velocities, trajectories or scene results.
"""
import argparse
import csv
import json
from collections import Counter
from pathlib import Path
import numpy as np

p = argparse.ArgumentParser()
p.add_argument("--check", action="store_true")
args = p.parse_args()
root = Path(__file__).resolve().parents[1]
raw = root / "native_fly/graph"


def read(name):
    return json.loads((root / name).read_text())


ptr, post, count = [
    np.load(raw / (k + ".npy"), mmap_mode="r") for k in ["ptr", "post", "counts"]
]
sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f4")
ids = []
label = []
for row in csv.DictReader((raw / "nodes.csv").open()):
    ids.append(int(row["bodyId"]))
    label.append(row["type"])


def group(t):
    return [i for i, u in enumerate(label) if u == t]


def outgoing(a):
    totals = Counter()
    for i in a:
        lo, hi = int(ptr[i]), int(ptr[i + 1])
        for j, n in zip(post[lo:hi].tolist(), count[lo:hi].tolist()):
            if j != i:
                totals[j] += n
    return totals


def two(a, b, floor):
    y = set(b)
    result = set()
    for j, n in outgoing(a).items():
        if n < floor or j in y:
            continue
        if sum(k for i, k in outgoing([j]).items() if i in y) >= floor:
            result.add(j)
    return result


old = read("unified/native_ids.json")
leg = read("unified/leg_ids.json")["indices"]
social = read("thirst_circuit/social.json")["groups"]
flight = read("thirst_circuit/recruitment.json")
motion = read("motor/projections.json")["groups"]
core = read("thirst_circuit/circuit.json")["unified"]["nodes"]
main = [v["idx"] for v in core]
launch = flight["local"]
memory = read("learning/mushroom.json")["ids"]


def membrane(ts):
    return [i for i in main if label[i] in ts]


groups = {
    k: old["indices"][k]
    for k in ["Tk", "AIP", "AVLP491", "AVLP710m", "DNpe050", "DNp60", "tactile"]
}
for name, indices in groups.items():
    assert old["ids"][name] == [ids[i] for i in indices]
groups.update(CRE021=group("CRE021"), IN19B007=group("IN19B007"))
actors = list(groups)
actors.remove("tactile")
groups.update(MBON11=[ids.index(i) for i in memory["mbon"][:2]])
assert sorted(groups["MBON11"]) == sorted(group("MBON11"))
groups["seven"] = sum(
    [leg["LgAG1_" + s] for s in ["1L", "1R", "2L", "2R", "3L", "3R"]], []
)
shared = [
    "lc",
    "pc",
    "mal",
    "vab",
    "ppn",
    "vis",
    "tarsal",
    "dc1",
    "lc1",
    "aspK",
    "da",
    "va",
    "an",
    "relay",
]
for k in shared + ["pip", "pmp", "engage"]:
    groups[k] = social[k]
# Include the existing wing premotor and motor pools as observations of
# their current state. The new incoming current is integrated by their owner.
wkeys = [
    "hg",
    "hg2",
    "vms",
    "v12",
    "dms",
    "mutual",
    "foldIN",
    "hgIN",
    "b3",
    "i1",
    "ps1",
]
for k in wkeys:
    groups[k] = social[k]
groups["tp2"] = [i for i in motion["steerMN"] if label[i] == "tp2 MN"]
sides = {i: j for j, k in enumerate(["left", "right"]) for i in old["indices"][k]}
groups["outer"] = [i for i in sides if label[i] in ("tpn MN", "tp1 MN", "ps2 MN")]
assert len(groups["outer"]) == 6
assert set(sides) <= set(
    groups["outer"] + groups["tp2"] + sum([groups[k] for k in ["hg", "hg2", "ps1"]], [])
)
loco = ["DNg100", "GNG458", "DNa01", "DNa02", "DNa03", "DNg13"]
for k in loco:
    groups[k] = membrane([k])
# Other active pools are not re-instantiated.
occupied = set(main + launch + sum(groups.values(), []))
for name in [
    "motor/projections",
    "thirst_circuit/maintenance",
    "thirst_circuit/engagement",
    "reproduction/male",
    "motor/grooming",
    "motor/thoracic-groom",
    "thirst_circuit/social",
]:
    occupied.update(sum(read(name + ".json")["groups"].values(), []))
sources = ["seven", "tactile", "tarsal", "lc", "da", "va", "vab", "dc1", "lc1", "mal"]
sp = sources + ["vis", "pc", "aspK", "ppn", "an", "relay"]
first = two(sum([groups[k] for k in sources], []), groups["Tk"] + groups["AIP"], 15)
groups["convergence"] = sorted(first - occupied)
occupied.update(groups["convergence"])
projecting = groups["DNpe050"] + groups["DNp60"]
down = two(
    projecting,
    sum([groups[k] for k in ["outer", "tp2", "hg", "hg2", "ps1", "b3", "i1"]], []),
    12,
)
groups["wingRelay"] = sorted(down - occupied)
occupied.update(groups["wingRelay"])
step = groups["AVLP491"] + groups["AVLP710m"]
out = two(step, sum([groups[k] for k in loco], []), 25)
groups["legRelay"] = sorted(out - occupied)
active = actors + ["convergence", "wingRelay", "legRelay", "outer"]
arcs = {}


def project(a, b):
    key = a + ">" + b
    slots = {j: k for k, j in enumerate(groups[b])}
    e = []
    for k, i in enumerate(groups[a]):
        for j, n in outgoing([i]).items():
            if j in slots:
                e.extend([slots[j], k, n])
    if e:
        arcs[key] = e


for k in sources:
    project(k, "convergence")
for k in sp + ["convergence", "MBON11", "Tk", "AIP", "AVLP491", "AVLP710m", "CRE021"]:
    for j in ["Tk", "AIP", "CRE021"]:
        project(k, j)
for k in ["AIP", "Tk", "AVLP491", "AVLP710m", "pc", "vis", "an"]:
    for j in ["AVLP491", "AVLP710m", "DNpe050", "DNp60"]:
        project(k, j)
for k in ["AVLP491", "AVLP710m"]:
    project(k, "legRelay")
for k in ["AVLP491", "AVLP710m", "legRelay"]:
    for j in loco:
        project(k, j)
for k in ["DNpe050", "DNp60", "IN19B007", "wingRelay"]:
    for j in ["IN19B007", "wingRelay", *wkeys, "tp2", "outer"]:
        project(k, j)
for k in ["Tk", "AIP", "AVLP491", "AVLP710m", "DNpe050", "DNp60"]:
    for j in ["pip", "pmp", "engage", "pc"]:
        project(k, j)
flat = sum(groups.values(), [])
assert len(flat) == len(set(flat)), [
    (i, label[i]) for i in set(flat) if flat.count(i) > 1
]
for k, n in {
    "AIP>DNpe050": 962,
    "AIP>DNp60": 93,
    "AIP>AVLP491": 466,
    "AIP>AVLP710m": 1038,
    "DNpe050>IN19B007": 198,
    "DNp60>IN19B007": 514,
    "AVLP491>DNg100": 125,
    "AVLP710m>DNg100": 366,
    "MBON11>CRE021": 34,
    "CRE021>Tk": 71,
}.items():
    assert sum(arcs[k][2::3]) == n, k
owners = [
    [key, j, launch.index(i)]
    for key in active
    for j, i in enumerate(groups[key])
    if i in launch
]
assert not (set(x[2] for x in owners) & set(row[0] for row in flight["owners"]))
assert not (set(sum([groups[k] for k in active], [])) & set(main))
maps = {k: [main.index(i) for i in groups[k]] for k in loco}
maps["tp2"] = [motion["steerMN"].index(i) for i in groups["tp2"]]
obj = {
    "specimen": "MaleCNS v1.0",
    "groups": groups,
    "cells": {i: [ids[i], label[i], sides.get(i, -1), float(sign[i])] for i in flat},
    "edges": arcs,
    "maps": maps,
    "sharedLaunch": owners,
    "central": loco,
    "local": active,
    "wing": wkeys,
    "source": sp,
}
text = (
    json.dumps(obj, separators=(",", ":"), ensure_ascii=False, allow_nan=False) + "\n"
)
file = root / "thirst_circuit/display.json"
if args.check:
    assert file.read_text() == text
else:
    file.write_text(text)
print(
    "local",
    sum(len(groups[k]) for k in active),
    "references",
    len(flat),
    "edges",
    sum(len(e) // 3 for e in arcs.values()),
)
print("additional cells", [(k, len(groups[k])) for k in active])
print("shared", owners)
print(
    "relays retained vs initial",
    [
        (len(groups[k]), len(r))
        for k, r in [("convergence", first), ("wingRelay", down), ("legRelay", out)]
    ],
)
for k in active + loco + ["hg", "hg2"]:
    print(
        k,
        [
            (name.split(">")[0], sum(v[2::3]))
            for name, v in arcs.items()
            if name.endswith(">" + k)
        ],
    )
