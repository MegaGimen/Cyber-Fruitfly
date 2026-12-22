"""Trace MaleCNS taste pathways by segment and extract FlyBody collision geometry."""
import hashlib, json, sys, re
from pathlib import Path
import numpy as np
import pyarrow.feather as ft

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "native_fly"))
from sim import world

out = root / "results/unified/identity"


def save(p, v):
    if "--check" in sys.argv:
        assert json.loads(p.read_text()) == v
    else:
        p.write_text(json.dumps(v, indent=2, ensure_ascii=False) + "\n")


source = root / "doomfly/connectome_data/malecns_v1"
a = ft.read_table(
    source / "annotations.feather",
    columns=[
        "bodyId",
        "type",
        "entryNerve",
        "rootSide",
        "superclass",
        "status",
        "synonyms",
    ],
).to_pandas()
a = a[a.status == "Traced"].reset_index(drop=True)
assert np.array_equal(
    a.bodyId,
    np.fromfile(root / "fly-brain/public/data/neurons.bin", "<i8", len(a), offset=8),
)
sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", "<f4")
groups = {}
for k in ["LgAG1", "LgLG1a", "LgLG1b"]:
    rows = a[a.type == k]
    assert all("sensory" in s for s in rows.superclass)
    for j, nerve in enumerate(["ProLN", "MesoLN", "MetaLN"]):
        for side in "LR":
            groups[f"{k}_{j+1}{side}"] = rows.index[
                (rows.entryNerve == nerve) & (rows.rootSide == side)
            ].tolist()
    assert sum(len(v) for n, v in groups.items() if n.startswith(k + "_")) == len(rows)
for k in ["AN05B023a", "AN05B102a"]:
    groups[k] = a.index[a.type == k].tolist()
    assert len(groups[k]) == 2
assert all("PPN1" in v for v in a.loc[groups["AN05B102a"]].synonyms)
assert all(sign[groups["AN05B023a"]] < 0) and all(sign[groups["AN05B102a"]] > 0)
ids = {k: a.bodyId[v].tolist() for k, v in groups.items()}
ptr, post, w = [
    np.load(root / "native_fly/graph" / (n + ".npy"), mmap_mode="r")
    for n in ["ptr", "post", "counts"]
]
edges = {}
for k, v in groups.items():
    for label in ["AN05B023a", "AN05B102a"]:
        nodes = groups[label]
        pairs = []
        for i in v:
            for j in range(ptr[i], ptr[i + 1]):
                if post[j] in nodes:
                    pairs.append([int(a.bodyId[i]), int(a.bodyId[post[j]]), int(w[j])])
        edges[k + ">" + label] = pairs
for k in ["LgAG1", "LgLG1a", "LgLG1b"]:
    print(
        k,
        [
            (
                target,
                sum(
                    p[-1]
                    for key, value in edges.items()
                    if key.startswith(k + "_") and key.endswith(target)
                    for p in value
                ),
            )
            for target in ["AN05B023a", "AN05B102a"]
        ],
    )
save(out / "leg_chemistry.json", {"ids": ids, "edges": edges})
save(root / "unified/leg_ids.json", {"indices": groups, "ids": ids})
# The model viewer positions the thorax in mm. Convert all local positions from cm to mm.
m, _ = world()
assert not m.jnt_pos.any() and not m.qpos0[7:].any()
nodes = []
byname = {}
for i in range(1, m.nbody):
    b = m.body(i)
    if not (
        b.name in ["thorax", "head"]
        or b.name.startswith("abdomen")
        or re.fullmatch(
            r"(?:coxa|femur|tibia|tarsus[234]?|claw)_T[123]_(?:left|right)", b.name
        )
    ):
        continue
    parent = m.body(b.parentid[0]).name
    joints = [
        [
            m.joint(k).name,
            m.jnt_axis[k].tolist(),
            m.jnt_range[k].tolist(),
            float(m.qpos_spring[m.jnt_qposadr[k]]),
        ]
        for k in range(1, m.njnt)
        if m.jnt_bodyid[k] == i
    ]
    geoms = []
    for j in range(m.ngeom):
        g = m.geom(j)
        if g.bodyid[0] != i:
            continue
        assert g.type[0] in [2, 3, 4, 5]
        geoms.append(
            [
                g.name,
                int(g.type[0]),
                (10 * g.size).tolist(),
                (10 * g.pos).tolist(),
                g.quat.tolist(),
            ]
        )
    byname[b.name] = len(nodes)
    leg = None
    match = re.match(r"(?:tarsus4|claw)_T(\d)_(left|right)", b.name)
    if match:
        leg = 2 * (int(match.group(1)) - 1) + int(match.group(2) == "right")
    nodes.append(
        dict(
            name=b.name,
            parent=-1 if parent == "world" else byname[parent],
            pos=(10 * b.pos).tolist(),
            quat=b.quat.tolist(),
            joints=joints,
            shapes=geoms,
            leg=leg,
        )
    )
assert sum(n["leg"] != None for n in nodes) == 12
geom = {
    "sha256": hashlib.sha256(
        (root / "fly-brain/public/body/fly_physics.xml").read_bytes()
    ).hexdigest(),
    "nodes": nodes,
}
save(root / "unified/contact_geometry.json", geom)
print(len(nodes), "bodies")
