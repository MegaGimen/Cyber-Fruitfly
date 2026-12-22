"""MaleCNS ORN sides, synaptic targets, and FlyBody antenna positions."""
import sys, json, gzip, hashlib
from pathlib import Path
import pyarrow.feather as ft
import numpy as np
import mujoco as mj

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "native_fly"))
from sim import world

out = root / "results/unified/antenna"


def save(p, data):
    if "--check" in sys.argv:
        assert json.loads(p.read_text()) == data, p
    else:
        p.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")


raw = root / "doomfly/connectome_data/malecns_v1"
t = ft.read_table(
    raw / "annotations.feather",
    columns=[
        "bodyId",
        "type",
        "synonyms",
        "status",
        "somaSide",
        "rootSide",
        "entryNerve",
        "hemibrainType",
        "flywireType",
    ],
).to_pandas()
t = t[t.status == "Traced"].fillna("").reset_index(drop=True)
n = len(t)


def data(name):
    return np.load(root / ("native_fly/graph/" + name + ".npy"), mmap_mode="r")


ptr, post, w = map(data, ["ptr", "post", "counts"])
cns = root / "docs/cns"
nodes = json.loads((cns / "index.json").read_text())["nodes"]
buf = gzip.decompress((cns / nodes["file"]).read_bytes())
assert hashlib.sha256(buf).hexdigest() == nodes["contentHash"]
assert np.array_equal(t.bodyId, np.frombuffer(buf, "<u4", count=n, offset=16 + 4 * n))
sign = np.frombuffer(buf, "<f4", count=n, offset=16 + 8 * n)
ids = {}
types = [
    "ORN_DA1",
    "DA1_lPN",
    "DA1_vPN",
    "il3LN6",
    "M_lvPNm45",
    "M_lvPNm43",
    "AL-AST1",
    "ORN_DL3",
    "DL3_lPN",
]
side = {}
groups = {}
for name in types:
    idx = t.index[t.type == name].tolist()
    assert idx
    if name.startswith("ORN_"):
        assert (t.entryNerve[idx] == "AN").all()
    for i in idx:
        side[i] = t.rootSide[i] if name.startswith("ORN_") else t.somaSide[i]
        assert side[i] in ["L", "R", "unknown"], (side[i], name)
    for s in ["L", "R", "unknown"]:
        which = [i for i in idx if side[i] == s]
        if which:
            groups[name + "_" + s] = which
    groups[name] = idx
    ids[name] = t.bodyId[idx].tolist()
print([(k, len(v)) for k, v in groups.items()])
for name in ("M_lvPNm43", "M_lvPNm45"):
    assert set(t.synonyms[groups[name]]) == {"Taisz 2023: DA1 lvPN"}
base = json.loads((root / "unified/native_ids.json").read_text())
for name in set(groups) & base["indices"].keys():
    assert groups[name] == base["indices"][name]
export = {name: v for name, v in groups.items() if name not in base["indices"]}
save(
    root / "unified/antenna_ids.json",
    dict(indices=export, ids={k: t.bodyId[v].tolist() for k, v in export.items()}),
)
labels = {i: t.type[i] + "_" + s for i, s in side.items()}
rows = {}
cells = {}
for i, key in labels.items():
    r = rows.setdefault(key, {})
    targets = {}
    for j in range(int(ptr[i]), int(ptr[i + 1])):
        dest = int(post[j])
        if dest in labels:
            target = labels[dest]
            targets[str(t.bodyId[dest])] = int(w[j])
            r[target] = r.get(target, 0) + int(w[j])
    cells[str(t.bodyId[i])] = dict(
        type=t.type[i], side=side[i], sign=float(sign[i]), targets=targets
    )
save(out / "anatomy.json", dict(ids=ids, cells=cells, bySide=rows))
m, d = world()
d.qpos[:] = m.qpos0
mj.mj_forward(m, d)
head = d.body("head")
positions = {}
for side in ("left", "right"):
    name = "antenna_" + side
    assert all(
        m.jnt_range[j, 0] <= 0 <= m.jnt_range[j, 1]
        for j in np.where(m.jnt_bodyid == m.body(name).id)[0]
    )
    pos = d.geom(name + "_collision").xpos
    positions[side] = (
        (head.xmat.reshape(3, 3).T @ (pos - head.xpos) * 10).round(12).tolist()
    )
assert m.geom("abdomen_7_collision").type[0] == mj.mjtGeom.mjGEOM_SPHERE
save(root / "unified/antenna_pose.json", positions)
