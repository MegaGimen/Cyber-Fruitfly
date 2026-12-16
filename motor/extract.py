"""Small reproducible projections of the traced male CNS. No learned weights.
Run after native_fly/build.py. The IDs here are indices in that exact CSR.
Every retained edge carries its unmodified chemical contact count.
"""

from pathlib import Path
import json, sys
import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT / "ecology"))
from map import nodes, ptr, q, counts, side, sign, typ, group, outflow, incoming, PUB, project

ann = pd.read_feather(
    ROOT / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns=["bodyId", "mancGroup", "subclass", "superclass", "entryNerve", "rootSide", "somaNeuromere"],
)
ann = ann.set_index("bodyId").loc[[int(n["bodyId"]) for n in nodes]].reset_index()
size = np.fromfile(PUB / "data/neuron_size.bin", "<f4") / 998603428.5
groups = {}
edges = {}


def add(name, idx, sort=True):
    assert name not in groups and len(idx) > 0
    a = np.array(idx, dtype=int)
    assert len(set(a)) == len(a)
    if sort:
        a = a[np.lexsort((a, sd[a], typ[a]))]
    groups[name] = a
    return a


def select(name, *types):
    for t in types:
        assert len(group(t)), t
    return add(name, group(*types))


def starts(name, prefix):
    return add(name, np.flatnonzero(np.char.startswith(typ, prefix)))


def block(source, dest):
    # Only cells with actual connections contribute. Keep every edge, even 1.
    a, b = groups[source], groups[dest]
    loc = np.full(len(nodes), -1, dtype=np.int32)
    loc[b] = np.arange(len(b))
    trip = []
    for i, s in enumerate(a):
        part = slice(ptr[s], ptr[s + 1])
        dst = loc[q[part]]
        for k in np.flatnonzero(dst >= 0):
            trip.extend([int(dst[k]), i, int(counts[part][k])])
    if trip:
        edges[source + ">" + dest] = trip


def link(sources, dests):
    for s in sources.split():
        for d in dests.split():
            block(s, d)


sd = np.where(ann.rootSide == "L", 1, np.where(ann.rootSide == "R", 2, side))
net = json.loads((ROOT / "ecology/circuits.json").read_text())
ext = json.loads((ROOT / "endocrine/extra.json").read_text())
add("taste", net["taste"][0]["src"], False)
select("proboscis", "MN4a", "MN4b", "MN6", "MN7", "MN8", "MN9")
add("tasteIN", np.flatnonzero((outflow(groups["taste"]) > 0) & (incoming(groups["proboscis"]) > 0)))
link("taste", "tasteIN")
link("tasteIN", "proboscis")
select("fdg", "GNG588")
add("fdgIN", np.flatnonzero((outflow(groups["fdg"]) > 0) & (incoming(groups["proboscis"]) > 0)))
link("taste", "fdg")
link("fdg", "fdgIN")
link("fdgIN", "proboscis")
add("lc", net["optic"]["src"], False)
add("aotu", net["optic"]["dst"] + net["down"]["dst"], False)
add("lh", sum((m["dst"] for k in ["odorA", "odorB"] for m in ext["male"][k][:2]), []), False)
# Two-hop candidates in this specimen. Anatomical hypotheses, not published functions.
select("bridge", "AOTU023", "AOTU016_b", "AOTU017", "PS042", "PS274", "PS080", "CL053")
select("tutu", "TuTuA_2")
select("smp", "SMP054")
# Candidate male pC1 cells with a direct edge to SMP054. This does not
# identify every pC1 neuron as a P1 cell.
add("pc1vis", np.flatnonzero(np.char.startswith(typ, "pC1_") & (incoming(groups["smp"]) > 0)))
select("saccade", "DNa15")
select("flow", "LPT27", "LPT49")
select("vertical", "DNa10")
# Plausible parallel motion-dependent pathways. Their role in elevation
# control is not established; do not label these a second DNa10.
select("glide", "DNp26")
select("flowIN", "IB008", "PLP020", "PS117_a", "vCal2")
select("loom", "LC4", "LPLC2", "LPLC1", "LPLC4")
add("gf", net["giant"]["dst"], False)
select("long", "DNp02", "DNp04", "DNp06", "DNp11")
select("swerve", "DNp03")
select("axo", "AN08B098")
select("gfDrive", "DNp70")
select("suppress", "PS100")
select("bank", "DNa04")
select("chin", "w-cHIN")
select("land", "DNp07", "DNp10")
select("moon", "AN06B002")
select("tla", "AN17A026")
select("mdn", "MDN")
select("lbl", "LBL40")
select("reverseIN", "IN07B010")
select("contactIN", "IN21A018")
# Exclude non-leg bristles. Use the entry nerve and root side, not soma side.
nerves = ["ProLN", "MesoLN", "MetaLN"]
leg_sensory = ann.entryNerve.isin(nerves) & ann.superclass.isin(["vnc_sensory", "sensory_ascending"])
leg_contact = leg_sensory & ann.subclass.isin(["mechanosensory bristle", "campaniform sensilla", "leg"])
targets = incoming(np.r_[groups["moon"], groups["contactIN"]])
add("contact", np.flatnonzero(leg_contact & (targets > 0) & (sd != 0)))
# DNg02 and DNa08 in the same order as the previous projection.
add("drive", ext["male"]["wing"]["src"], False)
select("boost", "DNp31")
add("ifm", ext["male"]["wing"]["dst"], False)
select("raise", "AN19B001", "IN18B032", "AN18B004", "IN18B034")
select("psi", "PSI")
select("posture", "IN18B038", "IN18B044", "IN01A053", "IN06B012", "IN23B001", "IN06B028")
select("wingsIN", "IN19B008", "IN11B013")
select("gfc", "GFC2")
add("jump", net["jump"]["dst"], False)
# Homologous MANC groups in Cheong et al. Fig.12. Not an ID merge between flies.
tect = [15113, 13060, 14502, 18519, 21307, 15337, 22521, 21381, 22289, 15788, 14625]
add("tect", np.flatnonzero(ann.mancGroup.isin(tect)))
add("restrict", np.flatnonzero(ann.mancGroup.isin([16779, 22716])))
select("dvmIN", "IN13A013")
starts("steerIN", "IN12A059_")
select("steerMN", "b1 MN", "b2 MN", "b3 MN", "i1 MN", "i2 MN", "ps1 MN", "tp2 MN")
# Use only sensory axons with mapped laterality and a downstream target.
wing_in = incoming(np.r_[groups["tect"], groups["restrict"], groups["steerMN"]])
sens = ann.superclass.isin(["vnc_sensory", "sensory_ascending"]) & (sd != 0) & (wing_in > 0)
add("wingCS", np.flatnonzero(sens & (ann.entryNerve == "ADMN") & (ann.subclass == "campaniform sensilla")))
add(
    "haltere",
    np.flatnonzero(
        sens & (ann.entryNerve == "DMetaN") & ann.subclass.isin(["haltere", "campaniform sensilla"])
    ),
)
link("aotu lc lh", "bridge")
link("bridge", "drive boost")
link("aotu", "bank saccade")
link("lc smp", "tutu")
link("pc1vis", "smp")
link("tutu", "lc")
link("swerve", "saccade")
link("saccade", "steerMN ifm tect chin")
link("loom", "gf long swerve land vertical")
link("flow land", "vertical")
link("flow", "glide flowIN")
link("glide", "steerMN bank")
link("flowIN", "drive boost")
link("loom", "gfDrive")
link("gfDrive long gf", "axo")
link("axo gfDrive", "gf")
link("contact", "contactIN moon")
link("contactIN", "moon")
link("moon", "land")
link("swerve", "bank land suppress")
link("suppress", "land")
link("gf", "jump psi gfc raise")
link("psi", "ifm")
link("long", "jump gfc raise ifm")
link("gfc", "ifm jump")
link("raise", "ifm steerMN wingsIN")
link("wingsIN", "ifm steerMN")
link("vertical", "steerIN dvmIN steerMN")
link("steerIN land", "steerMN")
link("dvmIN", "ifm")
link("wingCS", "tect restrict steerMN")
link("haltere", "steerMN")
link("drive boost swerve", "tect restrict ifm steerMN")
link("bank", "steerMN chin")
link("swerve wingCS haltere", "chin")
link("chin", "steerMN")
link("tect restrict", "tect ifm")
# Leg network. Keep a thin premotor layer selected by two-hop contact product.
cpg = add("cpg", net["cpg"]["src"], False)
select("walkDN", "DNa02", "DNg13")
select("rhythmDN", "DNb08")
# Joint recurrent model across all six neuropils including the alternate
# DNb08 and I2/E3/E4/E5 branches (Pugliese et al., figures 3 and 5).
aux = select("rhythmIN", "IN03A006", "INXXX464", "IN19A007", "IN19B012")
rhythm = np.r_[cpg, groups["rhythmDN"], aux]
extended = dict(
    src=rhythm.tolist(), w=project(rhythm, rhythm).round(5).tolist(), size=size[rhythm].tolist()
)
assert len(rhythm) == 48 and np.array_equal(np.array(extended["w"])[:20, :20], np.array(net["cpg"]["w"]))
leg = add("legMN", np.flatnonzero((ann.superclass == "vnc_motor") & ann.subclass.isin(["fl", "ml", "hl"])))
r = incoming(leg)
prem = []
for driving in [cpg[2:], groups["walkDN"][:2], groups["walkDN"][2:], groups["rhythmDN"]]:
    # Independent ranking for each neuron to avoid favouring one hemisegment.
    for i in driving:
        scores = outflow([i]) * r
        scores[ann.superclass.values != "vnc_intrinsic"] = 0
        scores[cpg] = 0
        top = np.argsort(-scores, kind="stable")[:18]
        prem.extend(top[scores[top] > 0])
add("pre", np.setdiff1d(np.unique(prem), aux))
link("long", "posture")
link("posture", "legMN")
link("walkDN cpg rhythmDN rhythmIN land", "pre legMN")

link("pre", "legMN")
# Per-leg proprioception from segment-specific afferents with observed output.
outgoing = incoming(np.r_[leg, groups["pre"], cpg])
add(
    "legCS",
    np.flatnonzero(
        leg_sensory
        & ann.subclass.isin(["chordotonal organ", "campaniform sensilla", "hair plate"])
        & (sd != 0)
        & (outgoing > 0)
    ),
)
link("legCS", "pre legMN cpg rhythmIN")
tla_in = incoming(groups["tla"])
anterior = ann.superclass.isin(["vnc_sensory", "sensory_ascending"]) & ann.subclass.isin(
    ["mechanosensory bristle", "notum"]
)
add("bristles", np.flatnonzero(anterior & (sd > 0) & (tla_in > 0)))
link("bristles", "tla")
link("tla", "mdn")
# All brain interneurons and other descending cells bridging touch and
# steering (excluding endpoints, no sign selection).
touch = np.r_[groups["tla"], groups["mdn"]]
possible = (outflow(touch) > 0) & (incoming(groups["walkDN"]) > 0)
inside = np.flatnonzero(possible & ann.superclass.isin(["cb_intrinsic", "descending_neuron"]))
add("touchIN", np.setdiff1d(inside, np.r_[touch, groups["walkDN"]]))
link("tla mdn", "touchIN walkDN")
link("touchIN", "walkDN")
link("mdn", "lbl reverseIN legMN")
link("lbl", "reverseIN legMN")
link("reverseIN", "legMN")


def segment(i):
    n = ann.entryNerve.iat[i]
    if n in nerves:
        return nerves.index(n)
    s = ann.somaNeuromere.iat[i]
    return ["T1", "T2", "T3"].index(s) if s in ("T1", "T2", "T3") else -1


ids = sorted(set(np.concatenate(list(groups.values()))))
assert all(
    sd[i] in [1, 2]
    for k in [
        "flow",
        "vertical",
        "legMN",
        "loom",
        "ifm",
        "drive",
        "bank",
        "walkDN",
        "land",
        "contact",
        "legCS",
        "haltere",
        "wingCS",
    ]
    for i in groups[k]
)
assert np.all(sign[groups["drive"]] == 1)
assert np.array_equal(project(groups["drive"], groups["ifm"]), ext["male"]["wing"]["w"])
assert sum(edges["flow>vertical"][2::3]) == 455
# Pack cell labels with no individual anatomy or signals fabricated.
cells = {
    int(i): [
        int(nodes[i]["bodyId"]),
        str(typ[i]),
        int(sd[i]),
        round(float(sign[i]), 6),
        round(float(size[i]), 6),
        segment(i),
        ann.subclass.iat[i],
    ]
    for i in ids
}
assert not any(pd.isna(c[4]) for c in cells.values())
out = {
    "columns": ["bodyId", "type", "side", "sign", "relativeSize", "segment", "subclass"],
    "cells": cells,
    "rhythm": extended,
    "groups": {k: v.tolist() for k, v in groups.items()},
    "edges": edges,
}
(HERE / "projections.json").write_text(json.dumps(out, allow_nan=False, separators=(",", ":")) + "\n")
print(
    "cells",
    len(ids),
    "projections",
    len(edges),
    "edges",
    sum(len(a) // 3 for a in edges.values()),
    "chemical contacts",
    sum(sum(a[2::3]) for a in edges.values()),
)
for k, v in groups.items():
    print(k, len(v), end="  ")
print()
for k, t in edges.items():
    print(k, len(t) // 3, sum(t[2::3]), "peak", int(np.bincount(t[::3], t[2::3]).max()))
