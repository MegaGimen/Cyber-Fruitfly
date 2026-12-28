"""MaleCNS paths from aSP22 to the foreleg and oral motor pools.

Include inhibitory and excitatory contacts, and retain a list of every
strong two-hop candidate omitted because a different active network owns it.
Only additional inputs missing from the pC1/song network are selected here.
"""
import argparse, csv, json
from collections import Counter
from pathlib import Path
import numpy as np

root = Path(__file__).resolve().parents[1]
src = root / "native_fly/graph"
parser = argparse.ArgumentParser()
parser.add_argument("--check", action="store_true")
opt = parser.parse_args()


def read(path):
    return json.loads((root / path).read_text())


ids = []
types = []
for cell in csv.DictReader((src / "nodes.csv").open()):
    ids.append(int(cell["bodyId"]))
    types.append(cell["type"])
ptr, post, count = [
    np.load(src / (k + ".npy"), mmap_mode="r") for k in ["ptr", "post", "counts"]
]
sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f4")
proj = read("motor/projections.json")
m = proj["groups"]
social = read("thirst_circuit/social.json")["groups"]
c = read("thirst_circuit/circuit.json")["unified"]
male = read("reproduction/male.json")["groups"]
core = [x["idx"] for x in c["nodes"]]
launch = read("thirst_circuit/recruitment.json")["local"]


def targets(cells):
    z = Counter()
    for i in cells:
        h, t = int(ptr[i]), int(ptr[i + 1])
        for j, w in zip(post[h:t].tolist(), count[h:t].tolist()):
            if i != j:
                z[j] += w
    return z


def paths(src, dest):
    slots = {j: k for k, j in enumerate(dest)}
    edges = []
    for k, i in enumerate(src):
        for j, n in targets([i]).items():
            if j in slots:
                edges.extend([slots[j], k, n])
    return edges


pair = male["engage"]
assert len(pair) == 2 and all(types[i] == "aSP22" for i in pair)
front = [
    i
    for i in m["legMN"]
    if proj["cells"][str(i)][5] == 0
    and types[i]
    in ("Ti extensor MN", "Fe reductor MN", "Tergopleural/Pleural promotor MN")
]
oral = [i for i in core if types[i] in ("MN4a", "MN4b", "MN6", "MN7", "MN9")]
initial = targets(pair)


def bridge(dst):
    return {
        i for i, n in initial.items() if n >= 10 and sum(paths([i], dst)[2::3]) >= 10
    } - set(dst + pair)


arm = bridge(front)
jaw = bridge(oral)
# Do not create a second copy of an interneuron already in use. The
# legs/pre set is handled separately in the motor current accumulator.
owned = set(core + launch + m["touchIN"] + m["rhythmIN"] + m["pre"])
for name in [
    "thirst_circuit/maintenance",
    "reproduction/male",
    "thirst_circuit/social",
    "motor/grooming",
    "motor/thoracic-groom",
]:
    owned.update(sum(read(name + ".json")["groups"].values(), []))
omitted = sorted((arm | jaw) & owned)
arm -= owned
jaw -= owned
g = {
    "asp": pair,
    "fore": front,
    "oral": oral,
    "arm": sorted(arm - jaw),
    "jaw": sorted(jaw - arm),
    "joint": sorted(arm & jaw),
}
reserved = set(sum(social.values(), [])) | set(pair)
# Use the single shared copy for intersections. The actual body produces
# the tactile, lateral horn, mechanosensory and optic responses.
for k in ["lh", "bridge", "touchIN", "aotu", "lc", "moon", "mdn"]:
    src = [i for i in m[k] if i not in reserved or k == "lc"]
    g[k] = [i for i in src if paths([i], pair)]
    reserved.update(g[k])
# Afferent identities shared with the courtship graph are read there instead.
assert len(set(sum(g.values(), []))) == sum(map(len, g.values()))
edges = {}
for a, b in (
    [("asp", d) for d in ("arm", "jaw", "joint", "oral", "fore")]
    + [(a, d) for a in ["arm", "joint", "jaw"] for d in ["oral", "fore"]]
    + [(a, "asp") for a in ["lh", "bridge", "touchIN", "aotu", "lc", "moon", "mdn"]]
):
    e = paths(g[a], g[b])
    if e:
        edges[a + ">" + b] = e
maps = {
    "fore": [m["legMN"].index(i) for i in front],
    "oral": [core.index(i) for i in oral],
}
for k in ["lh", "bridge", "touchIN", "aotu", "lc", "moon", "mdn"]:
    maps[k] = [m[k].index(i) for i in g[k]]
side = {i: proj["cells"][str(i)][2] for i in front}
cells = {
    i: [ids[i], types[i], side.get(i, 0), float(sign[i])] for i in sum(g.values(), [])
}
result = {
    "specimen": "MaleCNS v1.0",
    "groups": g,
    "cells": cells,
    "edges": edges,
    "maps": maps,
    "omitted": [
        [
            i,
            ids[i],
            types[i],
            initial[i],
            sum(paths([i], front)[2::3]),
            sum(paths([i], oral)[2::3]),
        ]
        for i in omitted
    ],
}
out = root / "thirst_circuit/engagement.json"
text = (
    json.dumps(result, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    + "\n"
)
if opt.check:
    assert text == out.read_text()
else:
    out.write_text(text)
print(
    "cells",
    len(cells),
    "edges",
    sum(len(e) // 3 for e in edges.values()),
    "omitted",
    len(omitted),
)
for k, e in edges.items():
    print(k, len(e) // 3, sum(e[2::3]))
print("forelegs", len(front), "oral", len(oral))
