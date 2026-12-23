"""Anterior boundary of the actual visual mesh. The 40 station centres
are span samples, not assignments of individual EM cells to bristles."""
from pathlib import Path
import sys, json, hashlib
import numpy as np
import mujoco as mj

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "native_fly"))
from sim import world

source = root / "fly-brain/public/body"
index = json.loads((source / "fly_visual.json").read_text())
rig, _ = world()
render = json.loads(
    (root / "docs/index.html")
    .read_text()
    .split("<script>window.assets=")[1]
    .split("</script>")[0]
)["body"]
cycle = (
    np.load(root / "fly-brain/body/flysuite/wing_pattern_fmech.npy")[::5]
    .round(5)
    .tolist()
)
assert cycle == render["stroke"] and len(cycle) == 100
N = 40


def boundary(name, rot):
    parts = [z for z in index["parts"] if z["body"] == name]
    assert len(parts) == 2
    edges = []
    for p in parts:

        def buf(field, kind, n):
            return np.fromfile(
                source / "fly_visual.bin",
                kind,
                count=int(n),
                offset=int(p[field + "Off"]),
            )

        v = buf("v", "<f4", 3 * p["vCount"]).astype(float).reshape(-1, 3) * 10
        t = buf("i", "<u4", p["iCount"]).reshape(-1, 3)
        x = v @ rot.T
        for j in range(3):
            edges.append(x[t[:, [j, (j + 1) % 3]]])
    a = np.concatenate(edges)
    sign = 1 if name.endswith("left") else -1
    y = sign * a[:, :, 1]
    assert y.min() > 0
    # Intersect all triangles with a plane of constant distance along
    # the neutral wing's span. +X is anterior in the thorax frame.
    loc = np.linspace(y.min(), y.max(), 2 * N + 1)[1::2]
    pts = []
    for value in loc:
        sel = (y.min(1) <= value) & (y.max(1) >= value) & (y[:, 0] != y[:, 1])
        b = a[sel]
        u = y[sel]
        ratio = (value - u[:, 0]) / (u[:, 1] - u[:, 0])
        sample = b[:, 0] + (b[:, 1] - b[:, 0]) * ratio[:, None]
        leading = sample[sample[:, 0].argmax()]
        trailing = sample[sample[:, 0].argmin()]
        assert leading[0] > trailing[0]
        pts.append(np.array([leading, 0.5 * (leading + trailing), trailing]) @ rot)
    print(name, len(pts), np.round(loc[[0, -1]], 5))
    return np.array(pts).round(9).tolist()


out = []
for side in ("left", "right"):
    name = "wing_" + side
    b = rig.body(name)
    assert rig.body(b.parentid[0]).name == "thorax"
    parent, p, q, joints = render["local"][name]
    assert (
        parent == "thorax"
        and np.allclose(p, b.pos, atol=1e-10, rtol=0)
        and np.allclose(q, b.quat, atol=1e-10, rtol=0)
    )
    for label, axis, limit, adr, spring in joints:
        j = rig.joint(label)
        assert (
            int(j.qposadr[0]) == adr
            and np.allclose(j.axis, axis)
            and np.allclose(j.range, limit)
        )
        assert float(rig.qpos_spring[adr]) == spring
    rot = np.empty(9, float)
    mj.mju_quat2Mat(rot, b.quat)
    shapes = []
    for v in ("brown", "membrane"):
        g = rig.geom(name + "_" + v + "_collision")
        assert g.bodyid[0] == b.id and int(g.type[0]) == 4
        shapes.append(
            [g.name, (10 * g.pos).tolist(), g.quat.tolist(), (10 * g.size).tolist()]
        )
    out.append(
        dict(
            side=side,
            pos=(10 * b.pos).tolist(),
            rot=q,
            joints=joints,
            surfaces=shapes,
            sites=boundary(name, rot.reshape(3, 3)),
        )
    )
files = ["fly_physics.xml", "fly_visual.json", "fly_visual.bin"]
result = dict(
    sha256={f: hashlib.sha256((source / f).read_bytes()).hexdigest() for f in files},
    cycle=cycle,
    wings=out,
)
p = root / "unified/ir52_shapes.json"
data = json.dumps(result, separators=(",", ":")) + "\n"
if "--check" in sys.argv:
    assert data == p.read_text()
else:
    p.write_text(data)
