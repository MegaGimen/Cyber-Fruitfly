"""Same-specimen P1/pC1x, song descending neurons and aSP22.

Projection tables retain raw synapse counts and the original pre-/post-
synaptic indices. Sensory populations and the VNC readouts are shared with
the preexisting circuits. Cell type alone is not a functional identification.
"""
import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
graph = ROOT / "native_fly/graph"
ptr, dest, count = (
    np.load(graph / (key + ".npy"), mmap_mode="r") for key in ["ptr", "post", "counts"]
)
sign = np.fromfile(ROOT / "fly-brain/public/data/ntsign.bin", dtype="<f4")
out = ROOT / "thirst_circuit/social.json"
parser = argparse.ArgumentParser()
parser.add_argument("--check", action="store_true")
opt = parser.parse_args()


def read(rel):
    return json.loads((ROOT / rel).read_text())


by_type = defaultdict(list)
rows = list(csv.DictReader((graph / "nodes.csv").open()))
for i, row in enumerate(rows):
    by_type[row["type"]].append(i)


def group(*names):
    return sorted(i for key in names for i in by_type[key])


def prefix(name):
    return group(*(t for t in by_type if t.startswith(name)))


peri = read("motor/periphery.json")["groups"]
repro = read("reproduction/male.json")["groups"]
sensory = read("unified/foreleg_ids.json")["indices"]
leg = read("unified/leg_ids.json")["indices"]
ext = read("endocrine/extra.json")["male"]
motor = read("motor/projections.json")["groups"]
# No presumed sex or social-state label enters the set of stimuli.
sources = {
    "lc": peri["lc"],
    "va": ext["pheromone"]["src"],
    "da": group("DA1_lPN"),
    "tarsal": sensory["LgLG5"]
    + sensory["LgLG8"]
    + sensory["LgLG6"]
    + sensory["LgLG7"]
    + sum(
        [leg[g + "_" + side] for g in ["LgLG1a", "LgLG1b"] for side in ["1L", "1R"]], []
    ),
    "an": repro["an"],
    "engage": repro["engage"],
    "pip": peri["pip"],
    "pmp": peri["pmp"],
}
assert sources["lc"] == motor["lc"]
assert sources["pip"] == repro["pip"] and sources["pmp"] == repro["pmp"]
pc = prefix("pC1_") + prefix("pC1x_")
assert len(pc) == 156
reserved = set(pc + sum(sources.values(), []))
core = {n["idx"] for n in read("thirst_circuit/circuit.json")["unified"]["nodes"]}
# Avoid a second copy of LC10a target cells already tracked by the main graph.
local = {
    "pc": pc,
    "relay": ext["social"][0]["dst"],
    "mal": prefix("mAL_m"),
    "vab": group("AN09B017e", "AN09B017f", "AN09B017g"),
    "ppn": leg["AN05B102a"],
}
local["vis"] = [
    i
    for i in peri["songIN"]
    if i not in reserved and i not in core and i not in sum(local.values(), [])
]


# Use prior, morphology-registered fru sets without filtering by effects on
# song or the strength of their input. The homolog assignments are hypotheses.
atlas = read("results/unified/central/identities.json")
olf = ["dc1", "lc1", "aspK"]
for key, alias in zip(olf, ["DC1", "LC1", "aspK"]):
    local[key] = atlas["indices"][alias]
    for i in local[key]:
        assert int(rows[i]["bodyId"]) == atlas["cells"][str(i)][0]
        assert rows[i]["type"] == atlas["cells"][str(i)][1]
        assert sign[i] == atlas["cells"][str(i)][5]

# Mesothoracic wing network. Include both signs and all connections at
# those interfaces, including between opposing populations of interneurons.
# No left/right averaging or mirroring. IN06B047 intersects the previously
# extracted grooming set. b3 and DNa04 are the existing flight cells.
wing = {
    "dms": group("dMS2"),
    "vms": group("vMS11"),
    "v12": prefix("vMS12_"),
    "foldIN": group("IN06A003"),
    "hgIN": group("IN06B047"),
    "mutual": group("IN05B008", "IN11B004", "IN06A040", "IN06A036", "IN06A097"),
}
motors = {k: peri[k] for k in ["dpr", "tn", "vpr", "hg"]}
for pool in ("b3", "i1", "ps1"):
    motors[pool] = [i for i in motor["steerMN"] if rows[i]["type"] == pool + " MN"]
# Soma side of the two motor neurons, L and R, from annotations.feather.
motors["hg2"] = sorted(
    group("hg2 MN"), key=lambda i: [804131, 803891].index(int(rows[i]["bodyId"]))
)
assert [int(rows[i]["bodyId"]) for i in motors["hg2"]] == [804131, 803891]
motors["bank"] = motor["bank"]
assert len(motors["b3"]) == 2
shared_wing = read("thirst_circuit/maintenance.json")["groups"]["vpre"]
merge = [
    (j, shared_wing.index(i)) for j, i in enumerate(wing["hgIN"]) if i in shared_wing
]
assert len(merge) == 1
all_groups = {**local, **sources, **wing, **motors}
idx = sum(all_groups.values(), [])
dupes = [(i, rows[i]["type"]) for i in set(idx) if idx.count(i) > 1]
assert not dupes, dupes
assert not (core & set(idx)), [(j, rows[j]["type"]) for j in core & set(idx)]
cells = {i: [int(rows[i]["bodyId"]), rows[i]["type"], 0, float(sign[i])] for i in idx}


def edges(a, b):
    targets = {j: k for k, j in enumerate(all_groups[b])}
    result = []
    for k, i in enumerate(all_groups[a]):
        for h in range(ptr[i], ptr[i + 1]):
            j = int(dest[h])
            if j in targets and j != i:
                result.extend([targets[j], k, int(count[h])])
    return result


table = {}
for b, pre in {
    **{k: ["da", "vab", "mal", "pc", *olf] for k in olf},
    "ppn": ["tarsal"],
    "vab": ["tarsal"],
    "mal": ["vab", "ppn", *olf],
    "vis": ["lc"],
    "pc": ["lc", "va", "da", *olf, "vab", "mal", "ppn", "an", "pc", "relay"],
    "relay": ["pc", "an", "mal", *olf],
    "pip": ["pc", "relay", "an", *olf, "mal", "pmp", "vis"],
    "pmp": ["pc", "relay", "an", *olf, "mal", "pip", "vis"],
    "engage": ["pc", "relay", "an", *olf, "mal", "engage"],
}.items():
    for a in pre:
        e = edges(a, b)
        if e:
            table[a + ">" + b] = e
wingInputs = ["pip", "pmp", "dpr", "tn", "vpr", "vis", "bank", *wing]
wingOutputs = [*wing, "hg", "hg2", "b3", "i1", "ps1"]
for b in wingOutputs:
    for a in wingInputs:
        # These edges are already present in the original preparations.
        if (b in ("b3", "i1", "ps1") and a == "bank") or (
            b == "hg" and a in ["tn", "vpr", "dpr"]
        ):
            continue
        e = edges(a, b)
        if e:
            table[a + ">" + b] = e
views = {
    "pc16": repro["pc"],
    "pcSong": peri["pcSong"],
    "pcAll": repro["pcAll"],
    "pcVisual": motor["pc1vis"],
}
maps = {k: [pc.index(i) for i in v] for k, v in views.items()}
for dst in ["pip", "pmp", "engage"]:
    e = table["pc>" + dst]
    for t in ["pC1_14a", "pC1_16a", "pC1_16b"]:
        print(
            t,
            dst,
            sum(
                e[i + 2] for i in range(0, len(e), 3) if rows[pc[e[i + 1]]]["type"] == t
            ),
        )


def calibrate_dc1():
    # Independent of courtship tests. Freeze the same geometry matches used
    # in §9.144; fit a single synaptic scale to cVA-evoked spike increments.
    pairs = read("results/unified/central/matched_smooth.json")
    contacts = np.zeros(len(local["dc1"]))
    for target, _, num in np.array(table["da>dc1"]).reshape(-1, 3):
        contacts[target] += num
    burden = {cells[i][0]: contacts[k] for k, i in enumerate(local["dc1"])}
    assert len(pairs) == 31
    ids = np.array([r["model"] for r in pairs])
    x = np.array([burden[i] for i in ids])
    y = np.array([r["recordedHz"] for r in pairs])
    hz = 74.15  # independent 50-Hz stimulation, 10-ms peripheral sampling
    grid = np.arange(1, 3001)
    residual = hz * np.tanh(x[None, :] / grid[:, None]) - y[None, :]
    loss = np.square(residual)

    def fit(train):
        return int(grid[np.argmin(loss[:, train].mean(axis=1))])

    best = fit(np.ones(len(pairs), dtype=bool))
    error = np.empty(len(pairs))
    # Keep all matches to the same connectome neuron together.
    for body in set(ids):
        hold = ids == body
        error[hold] = residual[fit(~hold) - 1, hold]
    return {
        "referenceHz": hz,
        "dc1": best,
        "records": len(pairs),
        "cells": len(set(ids)),
        "fitRMSE": round(float(np.sqrt(loss[best - 1].mean())), 6),
        "leaveBodyOutRMSE": round(float(np.sqrt(np.square(error).mean())), 6),
        "unfittedRMSE": round(float(np.sqrt(loss[85 - 1].mean())), 6),
    }


d = {
    "pnScale": calibrate_dc1(),
    "songVNC": {
        "interneurons": list(wing),
        "sources": wingInputs,
        "steering": {
            k: [motor["steerMN"].index(j) for j in motors[k]]
            for k in ("b3", "i1", "ps1")
        },
        "sharedVpre": merge,
    },
    "specimen": "MaleCNS v1.0",
    "groups": all_groups,
    "cells": cells,
    "edges": table,
    "views": maps,
}
text = json.dumps(d, separators=(",", ":"), ensure_ascii=False, allow_nan=False) + "\n"
if opt.check:
    assert out.read_text() == text
else:
    out.write_text(text)
print(len(cells), "cells", sum(len(v) // 3 for v in table.values()), "edges")
for key, e in table.items():
    print(key, len(e) // 3, sum(e[2::3]))
