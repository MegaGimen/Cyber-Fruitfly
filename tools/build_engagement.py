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


def abdominal_conductance():
    # Reference from the ex-vivo spike-count fit in McKellar et al. 2019.
    # This is a calibration of one presynaptic current scale, not the
    # fitted behavioural response function. No trajectory is used.
    graph = read("reproduction/male.json")

    def matrix(a, b):
        u = np.zeros((len(graph["groups"][b]), len(graph["groups"][a])))
        edges = np.array(graph["edges"][a + ">" + b]).reshape(-1, 3)
        for j, k, n in edges:
            ix = graph["groups"][a][k]
            u[j, k] = n * graph["cells"][str(ix)][2]
        return u

    axon = matrix("engage", "relay").sum(axis=1)
    direct = matrix("engage", "motor").sum(axis=1)
    vnc = matrix("relay", "motor")

    def recruitment(x):
        r = np.tanh(np.maximum(0, x * axon / 10))
        return np.tanh(np.maximum(0, (vnc @ r + x * direct) / 20)).mean()

    # Identify the smallest common presynaptic gain with half-maximal
    # motor recruitment at the published integrated midpoint.
    ratio = 22 / (160 * np.exp(-0.7))

    def fraction(gain):
        return recruitment(gain * ratio) / recruitment(gain)

    lo, hi = 0.0001, 1.0
    assert fraction(lo) < 0.5 < fraction(hi)
    for _ in range(60):
        mid = (lo + hi) / 2
        if fraction(mid) > 0.5:
            hi = mid
        else:
            lo = mid
    return {
        "abdGain": round(float(mid), 9),
        "referenceHz": 160,
        "integratedPulses": 22,
        "before": round(float(fraction(1)), 6),
        "after": round(float(fraction(mid)), 6),
    }


def foreleg_conductance():
    # Use the steady-state response of the measured bilateral T1 pathways
    # and the pre-existing unit transfer to estimate a common terminal gain.
    def weights(a, b):
        v = np.zeros((len(g[b]), len(g[a])))
        for j, k, n in np.array(edges[a + ">" + b]).reshape(-1, 3):
            v[j, k] = n * float(sign[g[a][k]])
        return v

    arms = ["arm", "jaw", "joint"]
    aff = {k: weights("asp", k).sum(axis=1) for k in arms}
    out = {k: weights(k, "fore") for k in arms}
    direct = weights("asp", "fore").sum(axis=1)
    ratio = 42 / (160 * np.exp(-0.8))
    sizes = np.array([max(0.1, proj["cells"][str(i)][4]) for i in m["legMN"]])
    med = sorted(sizes)[len(sizes) // 2]
    comp = np.clip(np.sqrt(med / sizes[maps["fore"]]), 0.5, 2)
    left = np.array([side[i] == 1 for i in front])

    def force(scale):
        v = direct * ratio * scale
        for k in arms:
            x = aff[k] * ratio * (scale if k == "arm" else 1)
            v += out[k] @ np.tanh(np.maximum(x, 0) / 130)
        rate = 60 * np.tanh(np.maximum(0, 35 * v * comp / 110 - 1) / 60)
        return np.mean([np.tanh(rate[sel].mean() / 15) for sel in [left, ~left]])

    lo, hi = 0.001, 10
    assert force(lo) < 0.5 < force(hi)
    for _ in range(60):
        mid = (lo + hi) / 2
        if force(mid) > 0.5:
            hi = mid
        else:
            lo = mid
    return {
        "foreGain": round(float(mid), 9),
        "integratedFore": 42,
        "foreBefore": round(float(force(1)), 6),
        "foreAfter": round(float(force(mid)), 6),
    }


result = {
    "reference": {**abdominal_conductance(), **foreleg_conductance()},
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
