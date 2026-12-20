"""Candidate MaleCNS counterparts of posterior bristle and premotor paths.
Reference DOI 10.1016/j.cub.2024.04.003, Table S3 (MANC IDs).
"""
from pathlib import Path
import sys, json
import numpy as np
import pyarrow.feather as pf

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "ecology"))
from map import group, nodes, counts, ptr, q, incoming, outflow, typ, side, sign

table = pf.read_table(
    root / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns=[
        "bodyId",
        "rootSide",
        "somaSide",
        "subclass",
        "mancBodyid",
        "somaNeuromere",
        "trumanHl",
        "superclass",
    ],
)
meta = {row["bodyId"]: row for row in table.to_pylist()}
ann = [meta[int(x["bodyId"])] for x in nodes]
g = json.loads((root / "motor/projections.json").read_text())
motor = [i for i in g["groups"]["legMN"] if g["cells"][str(i)][5] == 2]
notum = [i for i, r in enumerate(ann) if r["subclass"] == "notum"]
# Published DMGT1 and PMF followed by second/third order partners.
# Include both sides of each T3 type, not just the reported unilateral cell.
layers = [
    [12772, 14362, 15902, 18047, 16547, 18225, 17927, 16126, 16773, 17323],
    [10153, 10677, 15916, 16947, 15281, 20421, 19236],
    [10198, 10346, 10883, 11819, 12089, 10377],
]


def homologs(ids):
    t = {typ[i] for i, row in enumerate(ann) if row["mancBodyid"] in ids}
    return [int(i) for i in group(*t) if ann[i]["somaNeuromere"] == "T3"]


one, two, three = map(homologs, layers)
# Inferred pair: notum input, strongest joint projection to DMGT1
# and first-order family, plus inhibitory input from the 12B lineage.
nt = outflow(notum)
dm = incoming(group("IN04B007"))
fam = incoming([i for i in one if typ[i] != "IN04B007"])
candidates = np.array(
    [
        i
        for i, r in enumerate(ann)
        if nt[i] > 0 and sign[i] > 0 and r["superclass"] == "vnc_intrinsic"
    ]
)
mgt = candidates[np.argsort(-(dm * fam)[candidates])[:2]].tolist()
assert {typ[i] for i in mgt} == {"INXXX216"}
up = incoming(mgt)
inh = [
    i
    for i, r in enumerate(ann)
    if r["trumanHl"] == "12B" and up[i] > 20 and sign[i] < 0
]
assert len(inh) == 2
nt = [i for i in notum if up[i] > 0]
feedback = incoming(inh)
wing = [
    i
    for i, r in enumerate(ann)
    if feedback[i] > 0
    and r["subclass"] in ("wing", "haltere", "campaniform sensilla")
    and r["superclass"] == "vnc_sensory"
]
groups = dict(
    notum=nt, wing=wing, inh=inh, mgt=mgt, one=one, two=two, three=three, motor=motor
)
cells = {}
for groupIDs in groups.values():
    for i in groupIDs:
        m = ann[i]
        sd = (
            g["cells"][str(i)][2]
            if i in motor
            else {"L": 1, "R": 2}.get(m["rootSide"] or m["somaSide"], int(side[i]))
        )
        cells[i] = [int(nodes[i]["bodyId"]), str(typ[i]), sd, round(float(sign[i]), 6)]


def connect(source, target):
    index = {p: i for i, p in enumerate(groups[target])}
    out = []
    for j, node in enumerate(groups[source]):
        for k in range(ptr[node], ptr[node + 1]):
            if q[k] in index:
                out.extend((index[q[k]], j, int(counts[k])))
    return out


edges = {}
for key in [
    "notum>mgt",
    "wing>inh",
    "inh>mgt",
    "inh>one",
    "mgt>one",
    "one>two",
    "one>three",
    "two>three",
    "three>one",
    "two>one",
    "one>motor",
    "two>motor",
    "three>motor",
]:
    t = connect(*key.split(">"))
    if t:
        edges[key] = t
print(
    {k: len(v) for k, v in groups.items()},
    [(k, sum(v[2::3])) for k, v in edges.items()],
)
print("lateral", [(k, sorted({cells[i][2] for i in v})) for k, v in groups.items()])
assert all(cells[i][2] in (1, 2) for i in nt + motor)
(root / "motor/thoracic-groom.json").write_text(
    json.dumps(dict(groups=groups, cells=cells, edges=edges), separators=(",", ":"))
    + "\n"
)
